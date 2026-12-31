const { coverage } = require('../utils/skills');
const Application = require('../models/Application');
const Job = require('../models/Job');
const mongoose = require('mongoose');
const publicApplication = (application) => {
  const { resumeAsset, resumeURL, ...data } = application.toObject();
  return { ...data, hasResume: Boolean(resumeAsset?.publicId) };
};

// @desc    Apply for a job
// @route   POST /api/applications
// @access  Private (Candidate)
const applyForJob = async (req, res) => {
  const { jobId } = req.body;
  if (!mongoose.isValidObjectId(jobId)) return res.status(400).json({ message: 'Invalid job ID' });

  // Check if job exists
  const job = await Job.findById(jobId);
  if (!job || job.hiddenAt) {
    return res.status(404).json({ message: 'Job not found' });
  }

  if (job.external)
    return res
      .status(409)
      .json({ message: 'Use the original career site to apply for this listing.' });
  if (job.closedAt) return res.status(409).json({ message: 'This job is closed' });
  if (process.env.RESUME_UPLOADS === 'off')
    return res.status(503).json({ message: 'Résumé storage is disabled on this deployment.' });
  // Rely on the unique compound index, including for concurrent submissions.
  if (!req.user.resumeAsset?.publicId)
    return res.status(400).json({ message: 'Upload a resume before applying' });
  let application;
  try {
    application = await Application.create({
      jobId,
      candidateId: req.user._id,
      recruiterId: job.recruiterId, // Store for easier querying by recruiter
      resumeAsset: req.user.resumeAsset,
      ...coverage(job.skillsRequired, req.user.profile?.skills),
    });
  } catch (error) {
    if (error.code === 11000)
      return res.status(409).json({ message: 'You have already applied for this job' });
    throw error;
  }

  if (application.resumeAsset?.resourceType === 'pages') {
    await require('../models/Resume').updateOne(
      { _id: application.resumeAsset.publicId, owner: req.user._id },
      { $unset: { discardAfter: 1 } },
    );
  }
  res.status(201).json(publicApplication(application));
};

// @desc    Get applications for a specific job (Recruiter)
// @route   GET /api/applications/job/:jobId
// @access  Private (Recruiter)
const getJobApplications = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.jobId))
    return res.status(400).json({ message: 'Invalid job ID' });
  const job = await Job.findOne({ _id: req.params.jobId, recruiterId: req.user._id });
  if (!job) return res.status(404).json({ message: 'Job not found' });
  const applications = await Application.find({
    jobId: req.params.jobId,
    recruiterId: req.user._id,
  })
    .populate('candidateId', 'name email profile')
    .sort({ matchScore: -1 }); // Sort by best match

  res.status(200).json(applications.map(publicApplication));
};

// @desc    Get my applications (Candidate)
// @route   GET /api/applications/my
// @access  Private (Candidate)
const getMyApplications = async (req, res) => {
  const applications = await Application.find({ candidateId: req.user._id })
    .populate('jobId', 'title location type closedAt')
    .populate('recruiterId', 'name companyProfile')
    .sort({ createdAt: -1 });

  res.status(200).json(applications.map(publicApplication));
};

// @desc    Update application status
// @route   PUT /api/applications/:id/status
// @access  Private (Recruiter)
const updateApplicationStatus = async (req, res) => {
  const { status } = req.body;
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ message: 'Invalid application ID' });
  if (!['Applied', 'Shortlisted', 'Rejected'].includes(status))
    return res.status(400).json({ message: 'Invalid status' });
  const filter = { _id: req.params.id, recruiterId: req.user._id };
  const { previousStatus } = req.body;
  const application = await Application.findOneAndUpdate(
    previousStatus ? { ...filter, status: previousStatus } : filter,
    { $set: { status } },
    { returnDocument: 'after', runValidators: true },
  ).populate('candidateId', 'name email profile');
  if (!application) {
    if (previousStatus && (await Application.exists(filter))) {
      return res
        .status(409)
        .json({ message: 'Another review changed this status. Check the latest decision.' });
    }
    return res.status(404).json({ message: 'Application not found' });
  }
  res.json(publicApplication(application));
};

module.exports = {
  applyForJob,
  getJobApplications,
  getMyApplications,
  updateApplicationStatus,
};
