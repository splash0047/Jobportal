const router = require('express').Router();
const { randomInt, randomBytes, randomUUID, createHmac } = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const { protect, authorize } = require('../middleware/authMiddleware');
const handle = require('../middleware/asyncHandler');
const User = require('../models/User');
const mail = require('../mail/delivery');
const hash = (id, code) =>
  createHmac('sha256', process.env.JWT_SECRET)
    .update(id + ':' + code)
    .digest('hex');
const stop = { $unset: { digest: 1 } };
router.post(
  '/unsubscribe',
  handle(async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
      return res.status(400).json({ message: 'Invalid link' });
    await User.updateOne({ 'digest.stop': token }, stop);
    res.json({ enabled: false });
  }),
);
router.use(protect, authorize('candidate'));
router.get('/', (req, res) =>
  res.json({
    available: !!mail.provider(),
    enabled: !!req.user.digest?.enabled,
    email: req.user.email,
    lastSentAt: req.user.digest?.lastSentAt,
    nextAt: req.user.digest?.nextAt,
  }),
);
router.delete(
  '/',
  handle(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, stop);
    res.json({ enabled: false });
  }),
);
router.post(
  '/request',
  rateLimit({ windowMs: 3600000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false }),
  handle(async (req, res) => {
    if (!mail.provider())
      return res.status(503).json({ message: 'Email delivery is not configured.' });
    const id = req.user._id;
    const code = String(randomInt(100000, 1000000));
    const codeHash = hash(id, code);
    const result = await User.updateOne(
      {
        _id: id,
        'digest.enabled': { $ne: true },
        $or: [
          { 'digest.sentAt': null },
          { 'digest.sentAt': { $lt: new Date(Date.now() - 60000) } },
        ],
      },
      {
        $set: {
          digest: {
            codeHash,
            attempts: 0,
            sentAt: new Date(),
            expiresAt: new Date(Date.now() + 600000),
          },
        },
      },
    );
    if (!result.matchedCount)
      return res.status(429).json({ message: 'Wait one minute before requesting another code.' });
    try {
      await mail.deliver({
        to: req.user.email,
        subject: 'Confirm your WorkFlow job alerts',
        key: randomUUID(),
        text:
          'Enter ' +
          code +
          ' in WorkFlow within ten minutes to enable daily job alerts. Ignore this message if you did not request it.',
        html:
          '<p>Enter <strong>' +
          code +
          '</strong> in WorkFlow within ten minutes to enable daily job alerts.</p><p>Ignore this message if you did not request it.</p>',
      });
      res.json({ sent: true });
    } catch {
      await User.updateOne(
        { _id: id, 'digest.codeHash': codeHash },
        { $unset: { 'digest.codeHash': 1 } },
      );
      res.status(503).json({ message: 'Could not send the verification email. Try again later.' });
    }
  }),
);
router.post(
  '/confirm',
  handle(async (req, res) => {
    const id = req.user._id,
      code = req.body?.code;
    const invalid = () =>
      res.status(400).json({ message: 'Incorrect or expired code. Request a new code if needed.' });
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid();
    const pending = {
      _id: id,
      'digest.expiresAt': { $gt: new Date() },
      'digest.attempts': { $lt: 5 },
    };
    const now = new Date();
    const result = await User.updateOne(
      { ...pending, 'digest.codeHash': hash(id, code) },
      {
        $set: {
          digest: {
            enabled: true,
            stop: randomBytes(32).toString('hex'),
            since: now,
            nextAt: new Date(+now + 86400000),
          },
        },
      },
    );
    if (!result.matchedCount) {
      await User.updateOne(pending, { $inc: { 'digest.attempts': 1 } });
      return invalid();
    }
    res.json({ enabled: true });
  }),
);
module.exports = router;
