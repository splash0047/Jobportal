const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, required: true },
    job: { type: mongoose.Schema.Types.ObjectId, required: true },
    completed: [String],
  },
  { timestamps: true },
);
schema.index({ owner: 1, job: 1 }, { unique: true });
module.exports = mongoose.model('Practice', schema);
