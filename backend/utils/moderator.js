const { createHash } = require('node:crypto');
exports.moderator = (user) =>
  Boolean(
    user.verifiedAt &&
    user.email &&
    process.env.WORKFLOW_MODERATOR_SHA256 ===
      createHash('sha256').update(user.email.trim().toLowerCase()).digest('hex'),
  );
