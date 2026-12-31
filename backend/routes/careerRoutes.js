const router = require('express').Router();
const { body, param } = require('express-validator');
const { protect, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');
const alertWindow = require('../careers/alertWindow');
const Job = require('../models/Job');
const User = require('../models/User');
const External = require('../models/ExternalApplication');

router.use(protect, authorize('candidate'));
router.use('/push', require('../mail/push').router);
router.get(
  '/dashboard',
  require('../middleware/limits').limit('dashboard', 60),
  handle(require('../careers/dashboard').dashboard),
);
router.get(
  '/fit/:id',
  param('id').isMongoId(),
  validate,
  handle(async (req, res) => {
    const job = await Job.findById(req.params.id).lean();
    if (!job || job.hiddenAt) return res.status(404).json({ message: 'Listing unavailable.' });
    res.json(
      require('../careers/fit').evaluate(job, req.user.preferences, req.user.profile?.skills),
    );
  }),
);
const id = [param('id').isMongoId(), validate];
router.get(
  '/alerts',
  handle(async (req, res) => {
    const through = new Date();
    const alerts = await Promise.all(
      req.user.alerts.map(async ({ _id, search, seenAt }) => {
        const { filter, field, params: filters } = await alertWindow(search, seenAt, through);
        const [count, matches] = await Promise.all([
          Job.countDocuments(filter),
          Job.find(filter)
            .select('title location external.company')
            .sort({ [field]: -1, _id: -1 })
            .limit(5)
            .lean(),
        ]);
        return { _id, filters, count, matches, through };
      }),
    );
    res.json(alerts);
  }),
);
router.post(
  '/alerts',
  require('../middleware/search'),
  handle(async (req, res) => {
    if (req.query.full)
      return res.status(400).json({ message: 'Follow a standard search instead.' });
    const params = new URLSearchParams();
    for (const key of [
      'q',
      'location',
      'skill',
      'type',
      'level',
      'days',
      'paid',
      'source',
      'drive',
      'batch',
      'time',
    ]) {
      if (req.query[key]) params.set(key, req.query[key]);
    }
    const search = params.toString();
    const result = await User.updateOne(
      { _id: req.user._id, 'alerts.search': { $ne: search }, 'alerts.9': { $exists: false } },
      { $push: { alerts: { search, seenAt: new Date() } } },
    );
    if (!result.modifiedCount)
      return res.status(409).json({ message: 'Search already followed or ten alerts saved.' });
    res.status(201).json({ saved: true });
  }),
);
router.patch(
  '/alerts/:id',
  id,
  body('through').isString().bail().isISO8601({ strict: true }),
  validate,
  handle(async (req, res) => {
    const result = await User.updateOne(
      { _id: req.user._id, 'alerts._id': req.params.id },
      { $max: { 'alerts.$.seenAt': new Date(Math.min(Date.now(), Date.parse(req.body.through))) } },
    );
    if (!result.matchedCount) return res.status(404).json({ message: 'Alert unavailable' });
    res.json({ read: true });
  }),
);
router.delete(
  '/alerts/:id',
  id,
  handle(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $pull: { alerts: { _id: req.params.id } } });
    res.sendStatus(204);
  }),
);
const owned = (req) => ({ candidate: req.user._id, job: req.params.id });
router.get(
  '/tracker',
  handle(async (req, res) => {
    res.json(
      await External.find({ candidate: req.user._id })
        .select('-candidate')
        .populate('job', 'title location external.company closedAt external.expiresAt')
        .sort({ updatedAt: -1 })
        .lean(),
    );
  }),
);
router.put(
  '/tracker/:id',
  id,
  handle(async (req, res) => {
    const job = await Job.exists({
      _id: req.params.id,
      closedAt: null,
      hiddenAt: null,
      'linkCheck.failures': { $not: { $gte: 2 } },
      'external.expiresAt': { $gt: new Date() },
    });
    if (!job) return res.status(409).json({ message: 'This external opening is unavailable.' });
    await External.updateOne(owned(req), { $setOnInsert: { status: 'Applied' } }, { upsert: true });
    res.json({ tracked: true });
  }),
);
router.patch(
  '/tracker/:id',
  id,
  body('status').isString().bail().isIn(External.schema.path('status').enumValues),
  validate,
  handle(async (req, res) => {
    const result = await External.updateOne(owned(req), { $set: { status: req.body.status } });
    if (!result.matchedCount) return res.status(404).json({ message: 'Application unavailable' });
    res.json({ updated: true });
  }),
);
router.delete(
  '/tracker/:id',
  id,
  handle(async (req, res) => {
    await External.deleteOne(owned(req));
    res.sendStatus(204);
  }),
);
const Practice = require('../models/Practice');
router.get(
  '/practice/:id',
  id,
  handle(async (req, res) => {
    const row = await Practice.findOne({ owner: req.user._id, job: req.params.id }).lean();
    res.json({ completed: row?.completed || [] });
  }),
);
router.put(
  '/practice/:id',
  id,
  body('completed').isArray({ max: 5 }),
  body('completed.*')
    .isString()
    .bail()
    .isIn(['research', 'project', 'technical', 'behavior', 'questions']),
  validate,
  handle(async (req, res) => {
    const job = req.params.id;
    if (!(await Job.exists({ _id: job })))
      return res.status(404).json({ message: 'Role unavailable' });
    const completed = [...new Set(req.body.completed)];
    await Practice.updateOne(
      { owner: req.user._id, job },
      { $set: { completed } },
      { upsert: true },
    );
    res.json({ completed });
  }),
);
module.exports = router;
