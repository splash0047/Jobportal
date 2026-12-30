const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  getCurrentUser,
  updateProfile,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');

router.post(
  '/register',
  [
    body('name').isString().trim().isLength({ min: 2, max: 100 }),
    body('email').isString().bail().isEmail().normalizeEmail(),
    body('password')
      .isString()
      .bail()
      .isLength({ min: 8 })
      .isByteLength({ max: 72 })
      .withMessage('Use at most 72 bytes for your password'),
    body('role').optional().isString().bail().isIn(['candidate', 'recruiter']),
    validate,
  ],
  handle(registerUser),
);
router.post(
  '/login',
  [
    body('email').isString().bail().isEmail().normalizeEmail(),
    body('password').isString().notEmpty(),
    validate,
  ],
  handle(loginUser),
);
router.post(
  '/logout',
  (req, res, next) => {
    if (req.get('X-Session-Mode') !== 'cookie')
      return res.status(400).json({ message: 'Expected browser session' });
    next();
  },
  require('../utils/session').clearSession,
);
router.get('/me', protect, getCurrentUser);
router.patch(
  '/me',
  protect,
  [
    body('skills').optional().isArray({ max: 60 }),
    body('skills.*').isString().trim().isLength({ min: 1, max: 80 }),
    body('bio')
      .optional()
      .if((_, { req }) => req.user.role === 'candidate')
      .isString()
      .trim()
      .isLength({ max: 1000 }),
    body('name')
      .if((_, { req }) => req.user.role === 'recruiter')
      .isString()
      .trim()
      .isLength({ min: 2, max: 120 }),
    body('website')
      .optional({ values: 'falsy' })
      .isString()
      .bail()
      .isURL({ require_protocol: true, protocols: ['http', 'https'] }),
    body('description').optional().isString().trim().isLength({ max: 2000 }),
    body('location').optional().isString().trim().isLength({ max: 120 }),
    validate,
  ],
  handle(updateProfile),
);

module.exports = router;
