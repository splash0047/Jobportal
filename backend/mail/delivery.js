const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const Budget = mongoose.model(
  'MailBudget',
  new mongoose.Schema({
    _id: String,
    count: Number,
    expiresAt: { type: Date, expires: 0 },
  }),
);

function provider(env = process.env) {
  if (!env.CLIENT_ORIGIN) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (env.SMTP_HOST && env.SMTP_EMAIL && env.SMTP_PASSWORD) return 'smtp';
  return null;
}

// Reserve before sending, including attempts that may time out after delivery.
// Both verification and digest traffic share the same daily ceiling.
async function reserve() {
  const now = new Date();
  const max = 90;
  const limit = Math.min(max, Math.max(1, Number(process.env.MAIL_DAILY_LIMIT) || max));
  try {
    await Budget.updateOne(
      { _id: now.toISOString().slice(0, 10), count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(+now + 3 * 86400000) } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code === 11000) throw Error('Daily mail budget reached');
    throw error;
  }
}
async function deliver({ to, subject, text, html, key }) {
  const env = process.env;
  const from = env.FROM_EMAIL || env.SMTP_EMAIL;
  const service = provider();
  if (!service) throw Error('Email unavailable');
  await reserve();

  const port = Number(env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 10000,
    auth: { user: env.SMTP_EMAIL, pass: env.SMTP_PASSWORD },
  });
  const result = await transport.sendMail({
    from: { name: 'WorkFlow', address: from },
    to: { address: to },
    subject,
    text,
    html,
    messageId: '<' + key + '@' + new URL(env.CLIENT_ORIGIN.split(',')[0]).hostname + '>',
  });
  if (!result.accepted.length) throw Error('Email rejected');
}
module.exports = { provider, deliver };
