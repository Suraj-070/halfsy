const nodemailer = require('nodemailer');

async function sendCode(email, code) {
  const { BREVO_API_KEY, SMTP_URL, MAIL_FROM, NODE_ENV } = process.env;
  const subject = 'Your Halfsy reset code';
  const text = `Your code is ${code}. It works for 15 minutes. If you did not ask for this, ignore this email.`;
  if (BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ sender: { name: 'Halfsy', email: MAIL_FROM }, to: [{ email }], subject, textContent: text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Email was not sent (${res.status}): ${(await res.text()).slice(0, 200)}`);
  } else if (SMTP_URL) {
    await nodemailer.createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, to: email, subject, text });
  } else if (NODE_ENV !== 'production') {
    console.log(`[dev only] Password reset code for ${email}: ${code}`);
  } else console.warn('Password reset asked for, but no email service is set up');
}
module.exports = { sendCode };