const jwt = require('jsonwebtoken');

const generateToken = (id, sv = 0) => {
  return jwt.sign({ id, sv }, process.env.JWT_SECRET, {
    expiresIn: '8h',
  });
};

module.exports = generateToken;
