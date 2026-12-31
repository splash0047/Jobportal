const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    pdf: { type: Buffer, required: true, select: false },
    label: String,
    discardAfter: Date,
  },
  { timestamps: true },
);
schema.index({ owner: 1, createdAt: -1 });
schema.index({ discardAfter: 1 }, { expireAfterSeconds: 0 });
module.exports = mongoose.model('Resume', schema);
