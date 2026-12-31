const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const challenge = new mongoose.Schema(
  { digest: String, attempts: Number, expiresAt: Date, sentAt: Date },
  { _id: false },
);
const userSchema = mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    verifiedAt: Date,
    verification: challenge,
    reset: challenge,
    sessionVersion: { type: Number, default: 0 },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['candidate', 'recruiter'],
      default: 'candidate',
      required: true,
    },
    preferences: {
      year: Number,
      cgpa: Number,
      percent: Number,
      backlogs: Number,
      years: Number,
      degree: String,
      branch: String,
      location: String,
      salary: Number,
      role: String,
    },
    profile: {
      skills: [String],
      experience: String, // Can be elaborated later
      bio: String,
    },
    companyProfile: {
      name: String,
      website: String,
      description: String,
      location: String,
    },
    alerts: [{ search: String, seenAt: Date, followedAt: { type: Date, default: Date.now } }],
    push: {
      subscription: { endpoint: String, keys: { auth: String, p256dh: String } },
      priority: Boolean,
      since: Date,
      nextAt: Date,
      lease: String,
    },
    digest: {
      enabled: Boolean,
      sentAt: Date,
      expiresAt: Date,
      codeHash: String,
      attempts: Number,
      since: Date,
      nextAt: Date,
      lastSentAt: Date,
      stop: String,
      lease: String,
      leaseUntil: Date,
      pendingKey: String,
      until: Date,
    },
    savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Job' }],
    resumeURL: {
      type: String,
    }, // Legacy public upload; users must reupload before using private resume delivery.
    resumeAsset: {
      publicId: String,
      resourceType: String,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.index({ 'push.nextAt': 1 }, { sparse: true });
userSchema.index({ 'digest.enabled': 1, 'digest.nextAt': 1 });

// Encrypt password using bcrypt
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);

module.exports = User;
