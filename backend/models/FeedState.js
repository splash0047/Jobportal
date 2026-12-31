const mongoose = require('mongoose');

// One durable lease and health record per board, shared across API replicas and CLI runs.
const feedState = new mongoose.Schema(
  {
    _id: String,
    lease: String,
    leaseUntil: Date,
    nextRunAt: Date,
    startedAt: Date,
    succeededAt: Date,
    failedAt: Date,
    status: { type: String, enum: ['syncing', 'ok', 'partial', 'failed'] },
    count: Number,
    rejected: Number,
    durationMs: Number,
  },
  { versionKey: false },
);
module.exports = mongoose.model('FeedState', feedState);
