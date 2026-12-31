const { evaluate } = require('./fit');
const { jobFilter } = require('../controllers/jobController');
const Job = require('../models/Job');
const Application = require('../models/Application');
const External = require('../models/ExternalApplication');

function analyse(jobs, preferences, skills, now = new Date()) {
  const demand = new Map(),
    matches = [],
    closing = [],
    recent = [],
    reopened = [];
  let strong = 0,
    assessed = 0,
    oneHour = 0;
  const known = new Set(skills.map((s) => s.toLowerCase()));
  for (const job of jobs) {
    const fit = evaluate(job, preferences, skills);
    const item = {
      id: job._id,
      title: job.title,
      company:
        job.external?.company || job.recruiterId?.companyProfile?.name || job.recruiterId?.name,
      location: job.location,
      coverage: fit.coverage,
      label: fit.label,
      firstSeenAt: job.firstSeenAt,
      deadline: job.external?.deadline,
      reopenedAt: job.reopenedAt,
    };
    if (job.firstSeenAt && +now - job.firstSeenAt < 3600000) oneHour++;
    if (recent.length < 5) recent.push(item);
    if (job.external?.deadline && job.external.deadline - now <= 7 * 86400000) closing.push(item);
    if (job.reopenedAt && now - job.reopenedAt < 7 * 86400000) reopened.push(item);
    if (fit.conflicts || fit.pay === false) continue;
    if (fit.confirmed && !fit.gaps) assessed++;
    if (fit.coverage >= 75 && fit.topics.length >= 2 && !fit.gaps) {
      strong++;
      matches.push(item);
    }
    for (const skill of new Set(fit.topics)) {
      const key = skill.toLowerCase();
      const d = demand.get(key) || { skill, count: 0, known: known.has(key), oneAway: 0 };
      d.count++;
      if (fit.missing.length === 1 && fit.missing[0] === skill) d.oneAway++;
      demand.set(key, d);
    }
  }
  const ordered = [...demand.values()].sort(
    (a, b) => b.count - a.count || a.skill.localeCompare(b.skill),
  );
  return {
    strong,
    assessed,
    oneHour,
    latest: recent,
    closing: closing.sort((a, b) => a.deadline - b.deadline).slice(0, 8),
    reopened: reopened.sort((a, b) => b.reopenedAt - a.reopenedAt).slice(0, 5),
    matches: matches.sort((a, b) => b.coverage - a.coverage).slice(0, 8),
    demand: ordered.slice(0, 8),
    gaps: ordered
      .filter((d) => !d.known)
      .sort((a, b) => b.oneAway - a.oneAway || b.count - a.count)
      .slice(0, 6),
  };
}
async function dashboard(req, res) {
  const u = req.user,
    p = u.preferences || {};
  const filter = await jobFilter({ location: p.location });
  if (p.role) filter.title = { $regex: p.role.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), $options: 'i' };
  const [jobs, internal, external] = await Promise.all([
    Job.find(filter)
      .sort({ firstSeenAt: -1, _id: -1 })
      .limit(2001)
      .select(
        'title criteria location salary external.topics external.company external.deadline external.workplace recruiterId skillsRequired firstSeenAt reopenedAt',
      )
      .populate('recruiterId', 'companyProfile.name name')
      .lean(),
    Application.find({ candidateId: u._id }).select('status').lean(),
    External.find({ candidate: u._id }).select('status').lean(),
  ]);
  const statuses = [...internal, ...external].map((a) => a.status);
  const count = (key) => statuses.filter((s) => s === key).length;
  const replies = ['Shortlisted', 'Interview', 'Offer', 'Rejected'].reduce(
    (n, k) => n + count(k),
    0,
  );
  res.json({
    ...analyse(jobs.slice(0, 2000), p, u.profile?.skills || []),
    size: Math.min(jobs.length, 2000),
    capped: jobs.length > 2000,
    activity: {
      applications: statuses.length,
      internal: internal.length,
      external: external.length,
      interview: count('Interview'),
      shortlisted: count('Shortlisted'),
      offers: count('Offer'),
      response: statuses.length ? Math.round((100 * replies) / statuses.length) : null,
    },
  });
}
module.exports = { analyse, dashboard };
