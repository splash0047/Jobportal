const { jobFilter } = require('../controllers/jobController');

// A reopening is its own event. A saved time window and an unread window
// are intersected, so reading a search never expands its criteria.
async function alertWindow(search, since, through) {
  const params = Object.fromEntries(new URLSearchParams(search));
  const field = params.time === 'reopened' ? 'reopenedAt' : 'firstSeenAt';
  const filter = await jobFilter(params, through);
  const lower = Math.max(+since, +filter[field]?.$gt || 0);
  filter[field] = { $gt: new Date(lower), $lte: through };
  return { filter, field, params };
}
module.exports = alertWindow;
