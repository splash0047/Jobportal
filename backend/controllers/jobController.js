const { uniqueSkills, coverage } = require('../utils/skills');
const eligibility = require('../careers/eligibility');
const Job = require('../models/Job');
const User = require('../models/User');
const mongoose = require('mongoose');
const { sources } = require('../careers/feeds');
const Application = require('../models/Application');

const available = () => ({
  closedAt: null,
  hiddenAt: null,
  duplicateOf: null,
  'linkCheck.failures': { $not: { $gte: 2 } },
  $and: [{ $or: [{ external: null }, { 'external.expiresAt': { $gt: new Date() } }] }],
});
function present(job) {
  if (!job.closedAt && job.external?.expiresAt <= new Date()) job.closedAt = job.external.expiresAt;
  return job;
}

const getRecruiterStats = async (req, res) => {
  const recruiterId = req.user._id;
  const [activeJobs, totalApplicants, shortlisted] = await Promise.all([
    Job.countDocuments({ recruiterId, closedAt: null }),
    Application.countDocuments({ recruiterId }),
    Application.countDocuments({ recruiterId, status: 'Shortlisted' }),
  ]);
  res.json({ activeJobs, totalApplicants, shortlisted });
};

const getSavedJobs = async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'savedJobs',
    select: '-applicants',
    populate: { path: 'recruiterId', select: 'name companyProfile' },
  });
  res.json(
    (user?.savedJobs || [])
      .filter((j) => j && !j.hiddenAt && !(j.linkCheck?.failures >= 2))
      .map(present),
  );
};

const saveJob = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ message: 'Invalid job ID' });
  const job = await Job.findById(req.params.id)
    .select('-applicants')
    .populate('recruiterId', 'name companyProfile');
  if (!job || job.hiddenAt || job.linkCheck?.failures >= 2)
    return res.status(404).json({ message: 'Job not found' });
  if (present(job).closedAt) return res.status(409).json({ message: 'This job is closed' });
  await User.updateOne({ _id: req.user._id }, { $addToSet: { savedJobs: job._id } });
  res.json(job);
};

const unsaveJob = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ message: 'Invalid job ID' });
  await User.updateOne({ _id: req.user._id }, { $pull: { savedJobs: req.params.id } });
  res.json({ id: req.params.id });
};

// @desc    Get recommended jobs based on user skills
// @route   GET /api/jobs/recommended
// @access  Private (Candidate)
const getRecommendedJobs = async (req, res) => {
  const skills = req.user.profile?.skills || [];
  if (!skills.length) return res.json([]);
  const jobs = await Job.find({ closedAt: null, hiddenAt: null, external: null })
    .select('-applicants')
    .sort({ createdAt: -1, _id: -1 })
    .limit(250)
    .populate('recruiterId', 'name companyProfile');
  res.json(
    jobs
      .map((job) => ({ ...job.toObject(), ...coverage(job.skillsRequired, skills) }))
      .filter((job) => job.matchScore > 0)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 20),
  );
};

// @desc    Create a new job
// @route   POST /api/jobs
// @access  Private (Recruiter only)
const createJob = async (req, res) => {
  const { title, description, skillsRequired, location, salary, type } = req.body;

  if (!title || !description || !skillsRequired || !location) {
    return res.status(400).json({ message: 'Please add all required fields' });
  }

  const job = await Job.create({
    title,
    description,
    feeWarning: require('../careers/quality').feeWarning(description),
    drives: require('../careers/drives')(title, type, description),
    criteria: require('../careers/fit').extract(description),
    eligibility: eligibility(title, type, description),
    skillsRequired: uniqueSkills(skillsRequired),
    location,
    salary,
    type,
    recruiterId: req.user._id,
  });

  res.status(201).json(job);
};

// @desc    Get all jobs
// @route   GET /api/jobs
// @access  Public
async function jobFilter({
  q,
  location,
  skill,
  days,
  paid,
  type,
  source,
  level,
  drive,
  batch,
  time,
  full,
}) {
  const literal = (value) => ({
    $regex: value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    $options: 'i',
  });
  const filter = available();
  if (source === 'WorkFlow') filter.external = null;
  else if (source) filter['external.provider'] = source;
  if (drive) filter['drives.tag'] = drive === 'all' ? { $exists: true } : drive;
  if (batch) filter.criteria = { $elemMatch: { key: 'year', values: batch } };
  if (time === 'hour') filter.firstSeenAt = { $gt: new Date(Date.now() - 3600000) };
  if (time === 'deadline')
    filter['external.deadline'] = { $gt: new Date(), $lte: new Date(Date.now() + 7 * 86400000) };
  if (time === 'reopened') filter.reopenedAt = { $gt: new Date(Date.now() - 7 * 86400000) };
  if (q && full) filter.$text = { $search: q };
  else if (q) {
    const term = literal(q);
    const employers = await User.distinct('_id', {
      role: 'recruiter',
      'companyProfile.name': term,
    });
    filter.$or = [
      { title: term },
      { skillsRequired: term },
      { 'external.company': term },
      { 'external.topics': term },
      { recruiterId: { $in: employers } },
    ];
  }
  if (location)
    filter.$and.push({
      $or: [{ location: literal(location) }, { 'external.workplace': literal(location) }],
    });
  if (skill)
    filter.$and.push({
      $or: [{ skillsRequired: literal(skill) }, { 'external.topics': literal(skill) }],
    });
  if (type) filter.type = { $in: type.split(',') };
  if (paid) filter.salary = { $regex: '\\S' };
  if (days) {
    filter.createdAt = { $gte: new Date(Date.now() - Number(days) * 86400000) };
    filter.$and.push({ $or: [{ external: null }, { 'external.publishedAt': { $ne: null } }] });
  }

  if (level === 'intern') filter.$and.push({ type: 'Internship' });
  else if (level) filter['eligibility.level'] = level;
  return filter;
}

const getJobs = async (req, res) => {
  const { after, sort, limit } = req.query;
  // On a fresh deployment, start the first batch without waiting for the cron tick.
  // Board leases prevent duplicate imports when requests arrive together.
  const hosted = process.env.WORKFLOW_FUNCTION === 'true' && process.env.CAREER_SYNC !== 'off';
  const feeds = require('../careers/sync');
  if (hosted && !(await require('../models/FeedState').exists({}))) {
    await feeds.syncAll({ deadline: Date.now() + 5000 });
  }
  const filter = await jobFilter(req.query);
  const direction = sort === 'oldest' ? 1 : -1;
  const pageSize = Number(limit || 25);
  const page = { ...filter };
  if (after) {
    const [ms, id] = after.split('_');
    const when = new Date(Number(ms));
    const op = direction === 1 ? '$gt' : '$lt';
    page.$and = [
      ...filter.$and,
      { $or: [{ createdAt: { [op]: when } }, { createdAt: when, _id: { [op]: id } }] },
    ];
  }
  const query = Job.find(page)
    .select('-applicants -description')
    .sort({ createdAt: direction, _id: direction })
    .limit(pageSize + 1)
    .populate('recruiterId', 'name companyProfile.name');
  const paged = Boolean(limit || after);
  const [jobs, total, companies] = await Promise.all([
    query,
    paged && Job.countDocuments(filter),
    paged && Job.distinct('external.company', filter),
  ]);
  const items = jobs.slice(0, pageSize);
  if (!paged) return res.json(items);
  const last = items.at(-1);
  const next = jobs.length > pageSize ? last.createdAt.getTime() + '_' + last._id : null;
  const boards = sources();
  const providers = ['WorkFlow', ...new Set(boards.map((b) => b.provider))];
  const states = hosted
    ? (await feeds.health()).map((s) => ({ id: s._id, status: s.status }))
    : req.app.locals.feedStatus || [];
  const unavailable = boards
    .filter((b) =>
      states.some(
        (state) =>
          state.id === b.provider + ':' + b.slug &&
          ['failed', 'partial', 'stale'].includes(state.status),
      ),
    )
    .map((b) => b.company || b.provider);
  res.json({
    items,
    total,
    companies: companies.length,
    next,
    providers,
    unavailable,
    refreshing:
      !!req.app.locals.firstSync ||
      (hosted && !total && states.some((s) => s.status === 'syncing')),
  });
};

const getMyJobs = async (req, res) => {
  const recruiterId = req.user._id;
  const [jobs, counts] = await Promise.all([
    Job.find({ recruiterId }).select('-applicants').sort({ createdAt: -1 }).lean(),
    Application.aggregate([
      { $match: { recruiterId } },
      {
        $group: {
          _id: '$jobId',
          applicants: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'Applied'] }, 1, 0] } },
        },
      },
    ]),
  ]);
  const byJob = new Map(counts.map((row) => [String(row._id), row]));
  res.json(
    jobs.map((job) => {
      const row = byJob.get(String(job._id));
      return { ...job, applicantCount: row?.applicants || 0, pendingCount: row?.pending || 0 };
    }),
  );
};

const getJobById = async (req, res) => {
  const job = await Job.findById(req.params.id)
    .select('-applicants')
    .populate('recruiterId', 'name companyProfile');
  if (!job || job.hiddenAt || job.linkCheck?.failures >= 2)
    return res.status(404).json({ message: 'Job not found' });
  res.json(present(job));
};

// Keep old links, conversations and applications usable after intake stops.
const setJobStatus = async (req, res) => {
  const closedAt = req.method === 'DELETE' || req.body.status === 'closed' ? new Date() : null;
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, recruiterId: req.user._id },
    { $set: { closedAt } },
    { returnDocument: 'after' },
  ).select('_id closedAt');
  if (!job) return res.status(404).json({ message: 'Job not found' });
  res.json({ id: job._id, closedAt: job.closedAt });
};

module.exports = {
  jobFilter,
  createJob,
  getJobs,
  getMyJobs,
  getJobById,
  setJobStatus,
  getRecommendedJobs,
  getSavedJobs,
  saveJob,
  unsaveJob,
  getRecruiterStats,
};
