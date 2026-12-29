/**
 * Email notifications via Nodemailer (Gmail SMTP).
 * In DEMO MODE emails are logged to console only.
 */

const nodemailer = require('nodemailer');
const { isDemoMode } = require('./config');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (isDemoMode()) return null;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn('[EMAIL] GMAIL_USER or GMAIL_APP_PASSWORD missing — emails disabled');
    return null;
  }
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
  return transporter;
}

async function sendAdminBookingNotification(booking, settings) {
  const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
  const reviewUrl = `${baseUrl}/admin/review/${booking.reviewToken}`;
  const subject = 'NEW EVENT BOOKING — PAYMENT VERIFICATION REQUIRED';

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#0f0f12; color:#e8e6e3; margin:0; padding:24px; }
  .card { max-width:560px; margin:0 auto; background:#1a1a20; border:1px solid #2a2a32; border-radius:12px; overflow:hidden; }
  .header { background:linear-gradient(135deg,#1a5f59,#0d3d3a); padding:20px 24px; }
  .header h1 { margin:0; font-size:18px; letter-spacing:0.08em; color:#f3efe7; }
  .body { padding:24px; }
  table { width:100%; border-collapse:collapse; }
  td { padding:8px 0; border-bottom:1px solid #2a2a32; font-size:14px; }
  td:first-child { color:#9a9690; width:40%; }
  .btn { display:inline-block; margin-top:20px; background:#1a5f59; color:#fff !important; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; }
  .footer { padding:16px 24px; font-size:12px; color:#6a6660; border-top:1px solid #2a2a32; }
</style></head>
<body>
  <div class="card">
    <div class="header"><h1>NIGHT AFFAIRS — New Booking</h1></div>
    <div class="body">
      <p style="margin-top:0;">A new booking requires manual payment verification.</p>
      <table>
        <tr><td>Customer</td><td><strong>${escapeHtml(booking.customerName)}</strong></td></tr>
        <tr><td>WhatsApp</td><td>${escapeHtml(booking.whatsappNumber)}</td></tr>
        <tr><td>Booking Ref</td><td><strong>${escapeHtml(booking.bookingReference)}</strong></td></tr>
        <tr><td>Pass</td><td>${escapeHtml((settings.passLabels && settings.passLabels[booking.passType]) || booking.passType)}</td></tr>
        <tr><td>Quantity</td><td>${booking.quantity}</td></tr>
        <tr><td>Amount</td><td><strong>₹${Number(booking.totalAmount).toLocaleString('en-IN')}</strong></td></tr>
        <tr><td>Submitted</td><td>${new Date(booking.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td></tr>
      </table>
      <a class="btn" href="${reviewUrl}">APPROVE BOOKING</a>
      <p style="font-size:12px;color:#9a9690;margin-top:16px;">Opening this link does <strong>not</strong> approve the booking. You must log in and explicitly Approve after verifying payment in your UPI app.</p>
    </div>
    <div class="footer">Night Affairs Admin Notification · Do not reply</div>
  </div>
</body>
</html>`;

  const text = `
NEW EVENT BOOKING — PAYMENT VERIFICATION REQUIRED

Customer: ${booking.customerName}
WhatsApp: ${booking.whatsappNumber}
Booking Ref: ${booking.bookingReference}
Pass: ${(settings.passLabels && settings.passLabels[booking.passType]) || booking.passType}
Quantity: ${booking.quantity}
Amount: ₹${booking.totalAmount}
Submitted: ${new Date(booking.createdAt).toISOString()}

Review: ${reviewUrl}

Opening the link does NOT approve the booking. Verify payment manually, then Approve in the dashboard.
`;

  if (isDemoMode()) {
    console.log('\n[DEMO EMAIL] ─────────────────────────────────────');
    console.log(`To: ${process.env.ADMIN_EMAIL || 'krishnasaxena315@gmail.com'}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    console.log('─────────────────────────────────────────────────\n');
    return { demo: true, messageId: 'demo-' + Date.now() };
  }

  // Render free blocks Gmail SMTP, so send over HTTPS with Brevo when a key is set
  if (process.env.BREVO_API_KEY) {
    const to = process.env.ADMIN_EMAIL;
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ sender: { name: 'Night Affairs', email: process.env.GMAIL_USER || to }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
    if (!res.ok) throw new Error('Brevo ' + res.status + ' ' + (await res.text()));
    return { sent: true };
  }

  const transport = getTransporter();
  if (!transport) {
    console.warn('[EMAIL] Skipped — transporter not configured');
    return { skipped: true };
  }

  const info = await transport.sendMail({
    from: `"Night Affairs" <${process.env.GMAIL_USER}>`,
    to: process.env.ADMIN_EMAIL || process.env.GMAIL_USER,
    subject,
    text,
    html,
  });
  return { messageId: info.messageId };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = { sendAdminBookingNotification };
