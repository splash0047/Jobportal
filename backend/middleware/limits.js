const { rateLimit } = require('express-rate-limit');
const { createHmac } = require('node:crypto');
const mongoose = require('mongoose');

const Counter = mongoose.model(
  'RequestWindow',
  new mongoose.Schema(
    {
      _id: String,
      hits: Number,
      expiresAt: { type: Date, expires: 0 },
    },
    { versionKey: false },
  ),
);

// Shared fixed windows. Expiration is for cleanup only. Delayed TTL sweeps
// do not extend the window, and no raw network address goes into storage.
class MongoStore {
  constructor(prefix) {
    this.prefix = prefix;
  }
  init(options) {
    this.window = options.windowMs;
  }
  key(address) {
    const n = Math.floor(Date.now() / this.window);
    const digest = createHmac('sha256', process.env.JWT_SECRET).update(address).digest('hex');
    return {
      _id: this.prefix + ':' + n + ':' + digest,
      expiresAt: new Date((n + 1) * this.window),
    };
  }
  async increment(address) {
    const { _id, expiresAt } = this.key(address);
    const doc = await Counter.findOneAndUpdate(
      { _id },
      { $inc: { hits: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: 'after' },
    ).lean();
    return { totalHits: doc.hits, resetTime: expiresAt };
  }
  async decrement(address) {
    await Counter.updateOne(
      { _id: this.key(address)._id, hits: { $gt: 0 } },
      { $inc: { hits: -1 } },
    );
  }
  async resetKey(address) {
    await Counter.deleteOne({ _id: this.key(address)._id });
  }
}
function limit(prefix, max, windowMs = 900000) {
  return rateLimit({
    limit: max,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Try again later.' },
    ...(process.env.NODE_ENV === 'production' || process.env.WORKFLOW_FUNCTION === 'true'
      ? { store: new MongoStore(prefix) }
      : {}),
  });
}
module.exports = { limit, MongoStore };
