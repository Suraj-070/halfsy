const nodemailer = require('nodemailer');

async function sendCode(email, code) {
  if (process.env.SMTP_URL) {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM, to: email, subject: 'Your Halfsy reset code',
      text: `Your code is ${code}. It works for 15 minutes. If you did not ask for this, ignore this email.`,
    });
  } else if (process.env.NODE_ENV !== 'production') {
    console.log(`[dev only] Password reset code for ${email}: ${code}`);
  } else console.warn('Password reset asked for, but SMTP_URL is not set');
}
module.exports = { sendCode };
