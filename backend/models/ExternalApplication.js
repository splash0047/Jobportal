const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    status: {
      type: String,
      enum: ['Applied', 'Interview', 'Offer', 'Rejected', 'Withdrawn'],
      default: 'Applied',
    },
  },
  { timestamps: true },
);
schema.index({ candidate: 1, job: 1 }, { unique: true });
module.exports = mongoose.model('ExternalApplication', schema);
