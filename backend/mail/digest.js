const { randomUUID } = require('node:crypto');
const User = require('../models/User');
const Job = require('../models/Job');
const { jobFilter } = require('../controllers/jobController');
const mail = require('./delivery');

const day = 86400000;
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const origin = () => new URL(process.env.CLIENT_ORIGIN.split(',')[0]).origin;

async function matches(user, until, priority = false) {
  const filters = await Promise.all(
    user.alerts.map(async (a) => {
      const filter = await jobFilter(Object.fromEntries(new URLSearchParams(a.search)));
      filter.firstSeenAt = {
        $gt: new Date(Math.max(+user.digest.since, +a.followedAt || 0)),
        $lte: until,
      };
      if (priority)
        filter.$and.push({
          $or: [
            { 'eligibility.level': { $in: ['intern', 'fresher', 'one'] } },
            { 'external.deadline': { $gt: until, $lte: new Date(+until + 3 * day) } },
          ],
        });
      return filter;
    }),
  );
  if (!filters.length) return [];
  // One query means overlapping searches cannot duplicate the same role.
  return Job.find({ $or: filters })
    .select('title location external.company recruiterId')
    .populate('recruiterId', 'companyProfile.name name')
    .sort({ firstSeenAt: -1, _id: -1 })
    .limit(11)
    .lean();
}
function message(user, jobs, key) {
  const base = origin();
  const manage = base + '/alerts';
  const stop = base + '/unsubscribe#' + user.digest.stop;
  const intro = 'New openings matching your followed searches';
  const rows = jobs.slice(0, 10).map((job) => ({
    title: job.title,
    info: [
      job.external?.company || job.recruiterId?.companyProfile?.name || job.recruiterId?.name,
      job.location,
    ]
      .filter(Boolean)
      .join(' · '),
    url: base + '/jobs/' + job._id,
  }));
  const more = jobs.length > 10 ? 'Showing the latest ten matches. ' : '';
  return {
    to: user.email,
    key,
    subject: 'WorkFlow · Your new job matches',
    text: [
      intro,
      ...rows.map((j) => j.title + ' — ' + j.info + '\n' + j.url),
      more + 'Manage searches: ' + manage,
      'Unsubscribe: ' + stop,
    ].join('\n\n'),
    html:
      '<h2>' +
      intro +
      '</h2>' +
      rows
        .map(
          (j) =>
            '<p><a href="' + j.url + '">' + escape(j.title) + '</a><br>' + escape(j.info) + '</p>',
        )
        .join('') +
      '<p>' +
      more +
      '<a href="' +
      manage +
      '">Manage searches</a> · <a href="' +
      stop +
      '">Unsubscribe</a></p>',
  };
}

async function runDigests({
  send = mail.deliver,
  now = new Date(),
  limit = 30,
  deadline = Infinity,
} = {}) {
  const report = { sent: 0, empty: 0, failed: 0 };
  if (!mail.provider()) return { ...report, configured: false };
  for (let n = 0; n < limit && Date.now() < deadline; n++) {
    const lease = randomUUID();
    const user = await User.findOneAndUpdate(
      {
        role: 'candidate',
        'digest.enabled': true,
        'alerts.0': { $exists: true },
        'digest.nextAt': { $lte: now },
        $or: [{ 'digest.leaseUntil': null }, { 'digest.leaseUntil': { $lte: now } }],
      },
      { $set: { 'digest.lease': lease, 'digest.leaseUntil': new Date(+now + 180000) } },
      { sort: { 'digest.nextAt': 1 }, returnDocument: 'after' },
    )
      .select('digest alerts email')
      .lean();
    if (!user) break;
    const owned = { _id: user._id, 'digest.enabled': true, 'digest.lease': lease };
    const release = { 'digest.lease': 1, 'digest.leaseUntil': 1 };
    try {
      // Reuse a stable delivery ID and time window on retries.
      const key = user.digest.pendingKey || randomUUID();
      const until = user.digest.until || now;
      const jobs = await matches(user, until);
      if (jobs.length) {
        const claimed = await User.updateOne(
          { ...owned, 'alerts._id': { $in: user.alerts.map((a) => a._id) } },
          { $set: { 'digest.pendingKey': key, 'digest.until': until } },
        );
        if (!claimed.matchedCount) continue;
        await send(message(user, jobs, key));
        report.sent++;
      } else report.empty++;
      await User.updateOne(owned, {
        $set: {
          'digest.since': until,
          'digest.nextAt': new Date(+now + day),
          ...(jobs.length ? { 'digest.lastSentAt': now } : {}),
        },
        $unset: { ...release, 'digest.pendingKey': 1, 'digest.until': 1 },
      });
    } catch {
      report.failed++;
      await User.updateOne(owned, {
        $set: { 'digest.nextAt': new Date(+now + 3600000) },
        $unset: release,
      });
    }
  }
  return report;
}
function schedule() {
  if (!mail.provider()) return () => {};
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const r = await runDigests();
      if (r.failed) console.warn('Digest delivery failed', r.failed);
    } catch {
      console.error('Digest worker unavailable');
    } finally {
      running = false;
    }
  }
  tick();
  const timer = setInterval(tick, 15 * 60000);
  timer.unref();
  return () => clearInterval(timer);
}
module.exports = { runDigests, schedule, matches, message };
