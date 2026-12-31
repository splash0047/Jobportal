const { uniqueSkills } = require('../utils/skills');
const User = require('../models/User');
const { authenticate } = require('../utils/session');
const sendEmail = require('../utils/sendEmail');
const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  verified: Boolean(user.verifiedAt),
  mailAvailable: Boolean(require('../mail/delivery').provider()),
  profile: user.profile,
  companyProfile: user.companyProfile,
  resumeMode: process.env.RESUME_UPLOADS === 'pages' ? 'pages' : 'pdf',
  resumeEnabled: process.env.RESUME_UPLOADS !== 'off',
  hasResume: Boolean(user.resumeAsset?.publicId),
});
const getCurrentUser = (req, res) => res.json(publicUser(req.user));

const updateProfile = async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (user.role === 'candidate') {
    if (!user.profile) user.profile = {};
    if (req.body.bio !== undefined) user.profile.bio = req.body.bio;
    if (req.body.skills) user.profile.skills = uniqueSkills(req.body.skills);
  } else {
    user.companyProfile = {
      name: req.body.name,
      website: req.body.website || '',
      description: req.body.description || '',
      location: req.body.location || '',
    };
  }
  await user.save();
  return res.json(publicUser(user));
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  const { name, email, password, role } = req.body;

  const userExists = await User.findOne({ email });

  if (userExists) {
    return res.status(400).json({ message: 'User already exists' });
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
  });

  if (user) {
    // Send Welcome Email
    try {
      if (
        process.env.WELCOME_EMAIL === 'on' &&
        process.env.SMTP_HOST &&
        process.env.SMTP_EMAIL &&
        process.env.SMTP_PASSWORD
      ) {
        const safeName = user.name.replace(
          /[&<>"']/g,
          (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
        );
        await sendEmail({
          email: user.email,
          subject: 'Welcome to WorkFlow!',
          message: `
                        <h1>Welcome, ${safeName}!</h1>
                        <p>Thank you for registering at WorkFlow. We are excited to have you on board as a ${user.role}.</p>
                        <p>Start exploring jobs or posting opportunities today!</p>
                    `,
        });
      }
    } catch (error) {
      console.error('Email send failed', error.code);
      // Don't fail the registration if email fails
    }

    authenticate(req, res.status(201), publicUser(user), user.sessionVersion);
  } else {
    res.status(400).json({ message: 'Invalid user data' });
  }
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    authenticate(req, res, publicUser(user), user.sessionVersion);
  } else {
    res.status(401).json({ message: 'Invalid email or password' });
  }
};

module.exports = { registerUser, loginUser, getCurrentUser, updateProfile };
