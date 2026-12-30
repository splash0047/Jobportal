const generateToken = require('./generateToken');
const cookieName = 'workflow_session';
const options = () => ({
  path: '/',
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  httpOnly: true,
});

function authenticate(req, res, user) {
  const token = generateToken(user._id);
  if (req.get('X-Session-Mode') === 'cookie') {
    res.cookie(cookieName, token, { ...options(), maxAge: 8 * 60 * 60 * 1000 });
    return res.json(user);
  }
  // Non-browser clients can continue using the bearer-token API.
  return res.json({ ...user, token });
}

function clearSession(_req, res) {
  res.clearCookie(cookieName, options());
  res.sendStatus(204);
}

module.exports = { cookieName, authenticate, clearSession };
