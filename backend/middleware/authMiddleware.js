const { cookieName } = require('../utils/session');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : req.get('X-Session-Mode') === 'cookie'
      ? req.cookies?.[cookieName]
      : null;
  if (token) {
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: 'Session expired. Sign in again.' });
    }
    try {
      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) return res.status(401).json({ message: 'User no longer exists' });
      if ((req.user.sessionVersion || 0) !== (decoded.sv || 0))
        return res.status(401).json({ message: 'Session ended. Sign in again.' });
      return next();
    } catch (error) {
      return next(error);
    }
  }

  return res.status(401).json({ message: 'Not authorized, no token' });
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role ${req.user.role} is not authorized to access this route`,
      });
    }
    next();
  };
};

module.exports = { protect, authorize };
