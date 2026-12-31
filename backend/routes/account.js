const router = require('express').Router();
const { randomUUID, randomInt, createHmac } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const mongoose = require('mongoose');
const { protect } = require('../middleware/authMiddleware');
const { limit } = require('../middleware/limits');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');
const User = require('../models/User');
const Application = require('../models/Application');
const Job = require('../models/Job');
const Message = require('../models/Message');
const Resume = require('../models/Resume');
const External = require('../models/ExternalApplication');
const mail = require('../mail/delivery');

const email = () => body('email').isString().bail().isEmail().normalizeEmail();
const code = () =>
  body('code')
    .isString()
    .bail()
    .matches(/^\d{8}$/);
const password = () =>
  body('password').isString().bail().isLength({ min: 8 }).isByteLength({ max: 72 });
const hash = (purpose, id, value) =>
  createHmac('sha256', process.env.JWT_SECRET).update([purpose, id, value].join(':')).digest('hex');
const invalid = (res) =>
  res.status(400).json({ message: 'Invalid or expired code. Request a new one.' });

async function requestCode(purpose, user) {
  const value = String(randomInt(10000000, 100000000));
  const digest = hash(purpose, user._id, value);
  const claim = await User.updateOne(
    {
      _id: user._id,
      $or: [
        { [purpose + '.sentAt']: null },
        { [purpose + '.sentAt']: { $lt: new Date(Date.now() - 60000) } },
      ],
    },
    {
      $set: {
        [purpose]: {
          digest,
          attempts: 0,
          sentAt: new Date(),
          expiresAt: new Date(Date.now() + 600000),
        },
      },
    },
  );
  if (!claim.modifiedCount) return false;
  const action = purpose === 'reset' ? 'reset your password' : 'verify your email';
  const text =
    'Use ' +
    value +
    ' to ' +
    action +
    ' in WorkFlow within 10 minutes. Never share this code. Ignore it if you did not request it.';
  try {
    await mail.deliver({
      key: randomUUID(),
      to: user.email,
      subject: 'WorkFlow · ' + action,
      text,
      html: '<p>' + text + '</p>',
    });
    return true;
  } catch {
    await User.updateOne(
      { _id: user._id, [purpose + '.digest']: digest },
      { $unset: { [purpose + '.digest']: 1 } },
    );
    console.warn('Account email unavailable', purpose);
    return false;
  }
}
async function consume(purpose, user, value, updates) {
  const pending = {
    _id: user._id,
    [purpose + '.expiresAt']: { $gt: new Date() },
    [purpose + '.attempts']: { $lt: 5 },
  };
  const key = purpose + '.digest';
  const changed = await User.updateOne(
    { ...pending, [key]: hash(purpose, user._id, value) },
    updates,
  );
  if (!changed.modifiedCount && user[purpose]?.digest)
    await User.updateOne(
      { ...pending, [key]: user[purpose].digest },
      { $inc: { [purpose + '.attempts']: 1 } },
    );
  return changed.modifiedCount > 0;
}
router.post(
  '/forgot',
  limit('forgot', 6, 3600000),
  email(),
  validate,
  handle(async (req, res) => {
    if (!mail.provider())
      return res
        .status(503)
        .json({ message: 'Password recovery needs an email sender. Please try again later.' });
    const user = await User.findOne({ email: req.body.email }).select('_id email');
    if (user) await requestCode('reset', user);
    res.status(202).json({ message: 'If your account exists, check your email for a reset code.' });
  }),
);
router.post(
  '/reset',
  limit('reset', 12),
  email(),
  code(),
  password(),
  validate,
  handle(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('_id reset');
    const encrypted = await bcrypt.hash(req.body.password, 10);
    if (
      !user ||
      !(await consume('reset', user, req.body.code, {
        $set: { password: encrypted, verifiedAt: new Date() },
        $inc: { sessionVersion: 1 },
        $unset: { reset: 1, verification: 1, push: 1, 'digest.codeHash': 1 },
      }))
    )
      return invalid(res);
    req.app.get('io').in(String(user._id)).disconnectSockets(true);
    res.sendStatus(204);
  }),
);
router.use(protect);
router.post(
  '/verify',
  limit('verify', 6, 3600000),
  handle(async (req, res) => {
    if (req.user.verifiedAt) return res.status(409).json({ message: 'Email already verified.' });
    if (!mail.provider() || !(await requestCode('verification', req.user)))
      return res
        .status(503)
        .json({ message: 'Could not send a verification code. Wait a minute before retrying.' });
    res.json({ sent: true });
  }),
);
router.post(
  '/confirm',
  limit('confirm', 12),
  code(),
  validate,
  handle(async (req, res) => {
    if (
      !(await consume('verification', req.user, req.body.code, {
        $set: { verifiedAt: new Date() },
        $unset: { verification: 1 },
      }))
    )
      return invalid(res);
    res.json({ verified: true });
  }),
);
const related = (id) => ({ $or: [{ candidateId: id }, { recruiterId: id }] });
const messages = (id) => ({ $or: [{ senderId: id }, { receiverId: id }] });
router.get(
  '/export',
  limit('export', 5),
  handle(async (req, res) => {
    const u = req.user,
      id = u._id;
    const [jobs, applications, tracked, sent, resumes] = await Promise.all([
      Job.find({ recruiterId: id }).lean(),
      Application.find(related(id)).select('-resumeAsset -resumeURL').lean(),
      External.find({ candidate: id }).lean(),
      Message.find({ senderId: id }).lean(),
      Resume.find({ owner: id }).select('_id createdAt').lean(),
    ]);
    res.attachment('workflow.json').json({
      reports: await require('../models/Community').Report.find({ owner: id }).lean(),
      outcomes: await require('../models/Community').Outcome.find({ owner: id }).lean(),
      practice: await require('../models/Practice').find({ owner: id }).lean(),
      exportedAt: new Date(),
      name: u.name,
      email: u.email,
      role: u.role,
      profile: u.profile,
      companyProfile: u.companyProfile,
      preferences: u.preferences,
      joined: u.createdAt,
      alerts: u.alerts,
      emailAlerts: !!u.digest?.enabled,
      savedJobs: u.savedJobs,
      jobs,
      applications,
      tracked,
      sent,
      resumes,
    });
  }),
);
router.delete(
  '/',
  limit('delete', 5),
  password(),
  body('confirmation').equals('DELETE'),
  validate,
  handle(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user || !(await user.matchPassword(req.body.password)))
      return res.status(400).json({ message: 'Incorrect current password.' });
    const id = user._id;
    if (user.resumeAsset?.publicId && user.resumeAsset.resourceType !== 'pages')
      return res
        .status(409)
        .json({ message: 'Contact the operator for removal of legacy Cloudinary assets.' });
    // All production deletes run together on Atlas. A local standalone MongoDB
    // has no transactions, so remove the account last to support retries.
    async function remove(session) {
      const opts = { session };
      const owned = await Job.find({ recruiterId: id }, '_id', opts).lean();
      if (owned.length) {
        await User.updateMany(
          { savedJobs: { $in: owned.map((j) => j._id) } },
          { $pull: { savedJobs: { $in: owned.map((j) => j._id) } } },
          opts,
        );
        await Job.deleteMany({ recruiterId: id }, opts);
      }
      await require('../models/Practice').deleteMany({ owner: id }, opts);
      const { Report, Outcome } = require('../models/Community');
      await Report.deleteMany({ owner: id }, opts);
      await Outcome.deleteMany({ owner: id }, opts);
      await Message.deleteMany(messages(id), opts);
      await External.deleteMany({ candidate: id }, opts);
      await Application.deleteMany(related(id), opts);
      await Resume.deleteMany({ owner: id }, opts);
      const result = await User.deleteOne({ _id: id, password: user.password }, opts);
      if (!result.deletedCount) throw Error('Account changed');
    }
    const topology = await mongoose.connection.db.admin().command({ hello: 1 });
    if (topology.setName || topology.msg === 'isdbgrid')
      await mongoose.connection.transaction(remove);
    else await remove(null);
    require('../utils/session').endSession(req, res);
  }),
);
module.exports = router;
