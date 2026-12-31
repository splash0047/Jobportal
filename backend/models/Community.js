const mongoose = require('mongoose');
const ref = () => ({ type: mongoose.Schema.Types.ObjectId, required: true });
const report = new mongoose.Schema(
  {
    owner: ref(),
    job: { ...ref(), ref: 'Job' },
    reason: String,
    state: { type: String, default: 'pending' },
  },
  { timestamps: true },
);
report.index({ owner: 1, job: 1 }, { unique: true });
report.index({ state: 1, createdAt: 1 });
const result = new mongoose.Schema(
  {
    owner: ref(),
    job: ref(),
    company: String,
    outcome: String,
    rounds: Number,
    difficulty: Number,
    days: Number,
    lpa: Number,
    format: String,
  },
  { timestamps: true },
);
result.index({ company: 1, owner: 1 }, { unique: true });
const incident = new mongoose.Schema({
  at: { type: Date, default: Date.now, expires: 604800 },
  route: String,
  kind: String,
  requestId: String,
});
module.exports = {
  Report: mongoose.model('Report', report),
  Outcome: mongoose.model('Outcome', result),
  Incident: mongoose.model('Incident', incident),
};
