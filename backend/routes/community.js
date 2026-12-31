const router = require('express').Router();
const { body, param } = require('express-validator');
const { protect, authorize } = require('../middleware/authMiddleware');
const { limit } = require('../middleware/limits');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');
const { Report, Outcome, Incident } = require('../models/Community');
const Job = require('../models/Job');
const External = require('../models/ExternalApplication');
const { moderator } = require('../utils/moderator');
const { health } = require('../careers/sync');
const valid = param('id').isMongoId();
const threshold = 5;
const average = (rows, key) => {
  const values = rows.map((r) => r[key]).filter(Number.isFinite);
  return values.length >= threshold
    ? Math.round((values.reduce((a, v) => a + v, 0) * 10) / values.length) / 10
    : null;
};
function summary(rows) {
  if (rows.length < threshold) return { available: false, threshold };
  const values = { available: true, count: rows.length, threshold };
  for (const k of ['days', 'rounds', 'difficulty', 'lpa']) values[k] = average(rows, k);
  // Do not publish small categories or free text.
  for (const k of ['outcome', 'format']) {
    const counts = new Map();
    for (const row of rows) if (row[k]) counts.set(row[k], 1 + (counts.get(row[k]) || 0));
    values[k] = [...counts].filter(([, n]) => n >= threshold);
  }
  return values;
}
router.use(protect);
router.post(
  '/reports/:id',
  limit('report', 10, 3600000),
  valid,
  body('reason')
    .isString()
    .bail()
    .isIn(['Broken link', 'Payment request', 'Misleading listing', 'Expired opening', 'Duplicate']),
  validate,
  handle(async (req, res) => {
    if (!(await Job.exists({ _id: req.params.id })))
      return res.status(404).json({ message: 'Job unavailable.' });
    await Report.create({ owner: req.user._id, job: req.params.id, reason: req.body.reason });
    res.status(201).json({ received: true });
  }),
);
router.get(
  '/outcomes/:id',
  valid,
  validate,
  handle(async (req, res) => {
    const job = await Job.findById(req.params.id).select('external.company');
    if (!job?.external?.company) return res.status(404).json({ message: 'Employer unavailable.' });
    const rows = await Outcome.find({ company: job.external.company })
      .select('-_id -job -createdAt -updatedAt')
      .lean();
    const mine = rows.some((r) => String(r.owner) === String(req.user._id));
    res.json({ ...summary(rows), mine });
  }),
);
router.put(
  '/outcomes/:id',
  authorize('candidate'),
  limit('outcomes', 10),
  valid,
  body('rounds').isInt({ min: 0, max: 20 }).toInt(),
  body('difficulty').isInt({ min: 1, max: 5 }).toInt(),
  body('days').isInt({ min: 0, max: 730 }).toInt(),
  body('lpa').optional().isFloat({ min: 0.01, max: 1000 }).toFloat(),
  body('format').isString().bail().isIn(['Assessment', 'Technical', 'HR', 'Panel', 'Other']),
  validate,
  handle(async (req, res) => {
    if (!req.user.verifiedAt) return res.status(403).json({ message: 'Verify your email first.' });
    const record = await External.findOne({ candidate: req.user._id, job: req.params.id })
      .populate('job', 'external.company')
      .lean();
    if (
      !record?.job?.external?.company ||
      !['Interview', 'Offer', 'Rejected'].includes(record.status)
    )
      return res
        .status(409)
        .json({
          message: 'Update your tracked application to Interview, Offer or Rejected first.',
        });
    const { rounds, difficulty, days, lpa, format } = req.body;
    const filter = { owner: req.user._id, company: record.job.external.company };
    await Outcome.updateOne(
      filter,
      {
        $set: {
          ...filter,
          job: req.params.id,
          outcome: record.status,
          rounds,
          difficulty,
          days,
          format,
          lpa: record.status === 'Offer' && lpa ? lpa : null,
        },
      },
      { upsert: true },
    );
    res.json({ saved: true });
  }),
);
router.delete(
  '/outcomes/:id',
  valid,
  validate,
  handle(async (req, res) => {
    const company = (await Job.findById(req.params.id).select('external.company'))?.external
      ?.company;
    if (!company) return res.status(404).json({ message: 'Employer unavailable.' });
    await Outcome.deleteOne({ owner: req.user._id, company });
    res.sendStatus(204);
  }),
);
router.use((req, res, next) =>
  moderator(req.user) ? next() : res.status(403).json({ message: 'Verified moderator required.' }),
);
router.get(
  '/ops',
  handle(async (req, res) => {
    const [reports, incidents, feeds, hidden, links] = await Promise.all([
      Report.find({ state: 'pending' })
        .select('-owner')
        .populate('job', 'title location hiddenAt external.company')
        .sort({ createdAt: 1 })
        .limit(50)
        .lean(),
      Incident.find().sort({ at: -1 }).limit(30).lean(),
      health(),
      Job.find({ hiddenAt: { $ne: null } })
        .select('title location')
        .limit(50)
        .lean(),
      Job.aggregate([
        { $match: { closedAt: null, 'external.expiresAt': { $gt: new Date() } } },
        { $group: { _id: '$linkCheck.status', count: { $sum: 1 } } },
      ]),
    ]);
    res.json({ reports, incidents, feeds, hidden, links });
  }),
);
router.patch(
  '/reports/:id',
  valid,
  body('action').isIn(['hide', 'dismiss']),
  validate,
  handle(async (req, res) => {
    const report = await Report.findOne({ _id: req.params.id, state: 'pending' });
    if (!report) return res.status(404).json({ message: 'Report already resolved.' });
    if (req.body.action === 'hide')
      await Job.updateOne({ _id: report.job }, { $set: { hiddenAt: new Date() } });
    report.state = req.body.action;
    await report.save();
    res.json({ resolved: true });
  }),
);
router.patch(
  '/restore/:id',
  valid,
  validate,
  handle(async (req, res) => {
    await Job.updateOne({ _id: req.params.id }, { $unset: { hiddenAt: 1 } });
    res.sendStatus(204);
  }),
);
module.exports = { router, summary };
