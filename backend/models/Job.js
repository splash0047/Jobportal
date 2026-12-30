const mongoose = require('mongoose');

const jobSchema = mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    skillsRequired: {
      type: [String],
      required: true,
    },
    location: {
      type: String,
      required: true,
    },
    salary: {
      type: String,
    },
    type: {
      type: String,
      enum: ['Full-time', 'Part-time', 'Contract', 'Internship'],
      default: 'Full-time',
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  },
);

jobSchema.index({ closedAt: 1, createdAt: -1, _id: -1 });
jobSchema.index({ recruiterId: 1, createdAt: -1 });

const Job = mongoose.model('Job', jobSchema);

module.exports = Job;
