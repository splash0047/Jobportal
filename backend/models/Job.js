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
      enum: ['Full-time', 'Part-time', 'Contract', 'Internship', 'Unspecified'],
      default: 'Full-time',
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      required: function () {
        return !this.external;
      },
      ref: 'User',
    },
    external: {
      type: new mongoose.Schema(
        {
          key: { type: String, required: true },
          provider: {
            type: String,
            enum: ['Greenhouse', 'Lever', 'Ashby', 'Jooble'],
            required: true,
          },
          board: String,
          postingId: String,
          company: { type: String, required: true },
          applyUrl: { type: String, required: true },
          publishedAt: Date,
          checkedAt: Date,
          expiresAt: Date,
          deadline: Date,
          missingSince: Date,
          topics: [String],
          workplace: String,
        },
        { _id: false },
      ),
      default: undefined,
    },
    firstSeenAt: { type: Date, default: Date.now, immutable: true },
    criteria: {
      type: [
        new mongoose.Schema({ key: String, values: [String], evidence: String }, { _id: false }),
      ],
      default: undefined,
    },
    eligibility: {
      type: new mongoose.Schema(
        {
          level: { type: String, enum: ['intern', 'fresher', 'one'] },
          evidence: String,
        },
        { _id: false },
      ),
      default: undefined,
    },
    reopenedAt: Date,
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  },
);

jobSchema.index(
  { 'external.key': 1 },
  { unique: true, partialFilterExpression: { 'external.key': { $type: 'string' } } },
);
jobSchema.index({ 'external.provider': 1, 'external.board': 1, closedAt: 1 });
jobSchema.index({ closedAt: 1, createdAt: -1, _id: -1 });
jobSchema.index({ firstSeenAt: -1 });
jobSchema.index({ recruiterId: 1, createdAt: -1 });

const Job = mongoose.model('Job', jobSchema);

module.exports = Job;
