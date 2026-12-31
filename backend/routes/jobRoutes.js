const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/jobController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');

router
  .route('/')
  .get(require('../middleware/search'), handle(getJobs))
  .post(
    protect,
    authorize('recruiter'),
    [
      body('title').isString().trim().isLength({ min: 2, max: 150 }),
      body('description').isString().trim().isLength({ min: 10, max: 10000 }),
      body('location').isString().trim().isLength({ min: 1, max: 150 }),
      body('salary').optional().isString().trim().isLength({ max: 100 }),
      body('skillsRequired').isArray({ min: 1, max: 40 }),
      body('skillsRequired.*').isString().trim().isLength({ min: 1, max: 80 }),
      body('type')
        .optional()
        .isString()
        .bail()
        .isIn(['Full-time', 'Part-time', 'Contract', 'Internship']),
      validate,
    ],
    handle(createJob),
  );

router.get('/recommended', protect, authorize('candidate'), handle(getRecommendedJobs));
router.get('/saved', protect, authorize('candidate'), handle(getSavedJobs));
router.get('/stats', protect, authorize('recruiter'), handle(getRecruiterStats));
router.put(
  '/:id/save',
  protect,
  authorize('candidate'),
  [param('id').isMongoId(), validate],
  handle(saveJob),
);
router.delete(
  '/:id/save',
  protect,
  authorize('candidate'),
  [param('id').isMongoId(), validate],
  handle(unsaveJob),
);

router.route('/myjobs').get(protect, authorize('recruiter'), handle(getMyJobs));

router
  .route('/:id')
  .get([param('id').isMongoId(), validate], handle(getJobById))
  .patch(
    protect,
    authorize('recruiter'),
    [param('id').isMongoId(), body('status').isString().bail().isIn(['open', 'closed']), validate],
    handle(setJobStatus),
  )
  .delete(
    protect,
    authorize('recruiter'),
    [param('id').isMongoId(), validate],
    handle(setJobStatus),
  );

module.exports = router;
