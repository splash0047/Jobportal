const nodemailer = require('nodemailer');

const sendEmail = async (options) => {
  // Create a transporter
  // For production, use a real SMTP service (SendGrid, Mailgun, Amazon SES, etc.)
  // For development, we can use Ethereal (https://ethereal.email) or just log it if no env vars.

  const transporter = nodemailer.createTransport({
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 587,
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  const message = {
    from: `${process.env.FROM_NAME || 'WorkFlow'} <${process.env.FROM_EMAIL || process.env.SMTP_EMAIL}>`,
    to: options.email,
    subject: options.subject,
    html: options.message,
  };

  const info = await transporter.sendMail(message);

  console.log(`Message sent: ${info.messageId}`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
  }
};

module.exports = sendEmail;
