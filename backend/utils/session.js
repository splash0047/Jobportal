const generateToken = require('./generateToken');
const cookieName = 'workflow_session';
const options = () => ({
  path: '/',
  secure: process.env.NODE_ENV === 'production' || process.env.WORKFLOW_FUNCTION === 'true',
  sameSite: 'lax',
  httpOnly: true,
});

function authenticate(req, res, user, sessionVersion) {
  const token = generateToken(user._id, sessionVersion);
  if (req.get('X-Session-Mode') === 'cookie') {
    res.cookie(cookieName, token, { ...options(), maxAge: 8 * 60 * 60 * 1000 });
    return res.json(user);
  }
  // Non-browser clients can continue using the bearer-token API.
  return res.json({ ...user, token });
}

async function clearSession(req, res) {
  await require('../models/User').updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
  endSession(req, res);
}
function endSession(req, res) {
  req.app.get('io').in(String(req.user._id)).disconnectSockets(true);
  res.clearCookie(cookieName, options());
  res.sendStatus(204);
}

module.exports = { cookieName, authenticate, clearSession, endSession };
