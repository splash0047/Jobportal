const { query } = require('express-validator');
const validate = require('./validate');
module.exports = [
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
  query('level').optional().isString().bail().isIn(['intern', 'one', 'fresher']),
  query('days').optional().isString().bail().isIn(['1', '7', '30']),
  query('drive')
    .optional()
    .isString()
    .bail()
    .isIn([
      'all',
      'drive',
      'offcampus',
      'walkin',
      'assessment',
      'graduate',
      'internship',
      'ppo',
      'apprentice',
    ]),
  query('batch')
    .optional()
    .isString()
    .bail()
    .matches(/^20\d\d$/),
  query('time').optional().isString().bail().isIn(['hour', 'deadline', 'reopened']),
  query('full').optional().isString().bail().equals('1'),
  query('paid').optional().isString().bail().equals('1'),
  query('source')
    .optional()
    .isString()
    .bail()
    .isIn(['WorkFlow', 'Lever', 'Greenhouse', 'Ashby', 'Amazon', 'Unstop', 'Jooble']),
  query('sort').optional().isString().bail().isIn(['newest', 'oldest']),
  validate,
];
