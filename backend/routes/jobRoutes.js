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
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');

router
  .route('/')
  .get(
    [
      ...['q', 'location', 'skill'].map((name) =>
        query(name).optional().isString().bail().trim().isLength({ max: 200 }),
      ),
      query('limit').optional().isString().bail().isInt({ min: 1, max: 50 }),
      query('after')
        .optional()
        .isString()
        .bail()
        .matches(/^\d{13}_[a-f0-9]{24}$/),
      query('type')
        .optional()
        .isString()
        .bail()
        .custom(
          (value) =>
            value.split(',').length <= 4 &&
            value
              .split(',')
              .every((type) => ['Full-time', 'Part-time', 'Internship', 'Contract'].includes(type)),
        ),
      query('days').optional().isString().bail().isIn(['1', '7', '30']),
      query('paid').optional().isString().bail().equals('1'),
      query('source')
        .optional()
        .isString()
        .bail()
        .isIn(['WorkFlow', 'Lever', 'Greenhouse', 'Ashby', 'Jooble']),
      query('sort').optional().isString().bail().isIn(['newest', 'oldest']),
      validate,
    ],
    handle(getJobs),
  )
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
  .delete(protect, authorize('recruiter'), [param('id').isMongoId(), validate], handle(setJobStatus));

module.exports = router;
