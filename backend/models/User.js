const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    sessionVersion: { type: Number, default: 0 },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['candidate', 'recruiter'],
        default: 'candidate',
        required: true
    },
    profile: {
        skills: [String],
        experience: String, // Can be elaborated later
        bio: String
    },
    companyProfile: {
        name: String,
        website: String,
        description: String,
        location: String
    },
    alerts: [{ search: String, seenAt: Date }],
    savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Job' }],
    resumeURL: {
        type: String
    }, // Legacy public upload; users must reupload before using private resume delivery.
    resumeAsset: {
        publicId: String,
        resourceType: String
    }
}, {
    timestamps: true
});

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
