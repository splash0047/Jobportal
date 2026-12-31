const webpush = require('web-push');
const { isIP } = require('node:net');
const { randomUUID } = require('node:crypto');
const { Router } = require('express');
const { limit } = require('../middleware/limits');
const handle = require('../middleware/asyncHandler');
const User = require('../models/User');
const { matches } = require('./digest');
const router = Router();
function keys() {
  try {
    const k = JSON.parse(process.env.WORKFLOW_WEB_PUSH);
    if (k.publicKey && k.privateKey)
      return { ...k, subject: new URL(process.env.CLIENT_ORIGIN.split(',')[0]).origin };
  } catch {
    /* No push delivery until configured. */
  }
}
function clean(value) {
  try {
    if (typeof value?.endpoint !== 'string' || value.endpoint.length > 1800) return;
    const url = new URL(value.endpoint);
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      isIP(url.hostname)
    )
      return;
    const allowed =
      (url.hostname === 'fcm.googleapis.com' && /^\/(fcm\/send|wp)\//.test(url.pathname)) ||
      (url.hostname === 'updates.push.services.mozilla.com' &&
        url.pathname.startsWith('/wpush/')) ||
      (url.hostname === 'web.push.apple.com' && url.pathname.startsWith('/'));
    if (
      !allowed ||
      !/^[-\w]{87}$/.test(value.keys?.p256dh) ||
      !/^[-\w]{22}$/.test(value.keys?.auth)
    )
      return;
    return { endpoint: url.href, keys: { auth: value.keys.auth, p256dh: value.keys.p256dh } };
  } catch {
    return;
  }
}
router.get('/', (req, res) =>
  res.json({
    publicKey: keys()?.publicKey || null,
    enabled: !!req.user.push?.subscription?.endpoint,
    priority: !!req.user.push?.priority,
  }),
);
router.delete(
  '/',
  handle(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $unset: { push: 1 } });
    res.sendStatus(204);
  }),
);
router.put(
  '/',
  limit('push', 10),
  handle(async (req, res) => {
    const subscription = clean(req.body?.subscription);
    if (!keys() || !subscription)
      return res.status(400).json({ message: 'Push service unavailable for this browser.' });
    const now = new Date();
    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          push: { subscription, since: now, nextAt: now, priority: req.body.priority === true },
        },
      },
    );
    res.json({ enabled: true });
  }),
);
async function runPush({
  send = webpush.sendNotification.bind(webpush),
  deadline = Infinity,
  now = new Date(),
  max = 10,
} = {}) {
  const vapidDetails = keys(),
    report = { sent: 0, failed: 0 };
  if (!vapidDetails) return report;
  for (let n = 0; n < max && Date.now() < deadline; n++) {
    const lease = randomUUID();
    const user = await User.findOneAndUpdate(
      { 'push.nextAt': { $lte: now }, 'alerts.0': { $exists: true }, role: 'candidate' },
      { $set: { 'push.lease': lease, 'push.nextAt': new Date(+now + 600000) } },
      { sort: { 'push.nextAt': 1 }, returnDocument: 'after' },
    )
      .select('alerts push')
      .lean();
    if (!user) break;
    const owned = { _id: user._id, 'push.lease': lease };
    try {
      const sub = clean(user.push.subscription);
      if (!sub) {
        await User.updateOne(owned, { $unset: { push: 1 } });
        continue;
      }
      const jobs = await matches(
        { ...user, digest: { since: user.push.since } },
        now,
        user.push.priority,
      );
      if (jobs.length && (await User.exists(owned))) {
        await send(
          sub,
          JSON.stringify({ count: Math.min(jobs.length, 10), more: jobs.length > 10 }),
          { vapidDetails, TTL: 1800, timeout: 4000, urgency: 'normal' },
        );
        report.sent++;
      }
      await User.updateOne(owned, { $set: { 'push.since': now }, $unset: { 'push.lease': 1 } });
    } catch (err) {
      report.failed++;
      if ([404, 410].includes(err.statusCode)) await User.updateOne(owned, { $unset: { push: 1 } });
    }
  }
  return report;
}
module.exports = { router, runPush, clean };
