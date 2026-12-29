/**
 * Complete professional ticket PNG generation with embedded QR code.
 * Uses SVG design → sharp rasterize to high-res PNG (Windows + Render compatible).
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');
const sharp = require('sharp');
const data = require('./data');

const TICKETS_DIR = path.join(require('os').tmpdir(), 'midnight-tickets');

function ensureDir() {
  if (!fs.existsSync(TICKETS_DIR)) {
    fs.mkdirSync(TICKETS_DIR, { recursive: true });
  }
}

function maskPhone(phone) {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 6) return phone;
  return digits.slice(0, 2) + 'XXXXXX' + digits.slice(-2);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildTicketSvg(opts) {
  const width = 900;
  const height = 1400;
  const { ticketId, name, phone, passLabel, people, eventName, eventDate, venue, qrDataUrl } = opts;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0d1117"/>
      <stop offset="50%" stop-color="#12181f"/>
      <stop offset="100%" stop-color="#0a0e14"/>
    </linearGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#8d6b3a"/>
      <stop offset="50%" stop-color="#c9a66b"/>
      <stop offset="100%" stop-color="#8d6b3a"/>
    </linearGradient>
    <linearGradient id="teal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1a5f59"/>
      <stop offset="100%" stop-color="#0d3d3a"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" fill="none" stroke="url(#gold)" stroke-width="3" rx="16"/>
  <rect x="36" y="36" width="${width - 72}" height="${height - 72}" fill="none" stroke="#1a5f59" stroke-width="1" rx="12" opacity="0.6"/>
  <rect x="48" y="48" width="${width - 96}" height="8" fill="url(#gold)" rx="4"/>
  <text x="${width / 2}" y="120" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="22" fill="#c9a66b" letter-spacing="6">OFFICIAL ENTRY PASS</text>
  <text x="${width / 2}" y="190" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="48" font-weight="700" fill="#f3efe7" letter-spacing="4">${escapeXml(eventName)}</text>
  <text x="${width / 2}" y="240" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="20" fill="#1a5f59" letter-spacing="3">${escapeXml(eventDate)}</text>
  <text x="${width / 2}" y="275" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" fill="#9a9690">${escapeXml(venue)}</text>
  <line x1="120" y1="310" x2="${width - 120}" y2="310" stroke="#2a2a32" stroke-width="1"/>
  <rect x="80" y="340" width="${width - 160}" height="280" rx="12" fill="#161b22" stroke="#2a2a32" stroke-width="1"/>
  <text x="110" y="390" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660" letter-spacing="2">GUEST NAME</text>
  <text x="110" y="430" font-family="Georgia, serif" font-size="28" fill="#f3efe7">${escapeXml(name)}</text>
  <text x="110" y="490" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660" letter-spacing="2">WHATSAPP</text>
  <text x="110" y="525" font-family="system-ui, sans-serif" font-size="20" fill="#c9c5c0">${escapeXml(phone)}</text>
  <text x="480" y="490" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660" letter-spacing="2">PASS TYPE</text>
  <text x="480" y="525" font-family="system-ui, sans-serif" font-size="20" fill="#c9a66b">${escapeXml(passLabel)}</text>
  <text x="110" y="580" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660" letter-spacing="2">TICKET ID</text>
  <text x="110" y="615" font-family="ui-monospace, monospace" font-size="22" fill="#1a5f59" font-weight="600">${escapeXml(ticketId)}</text>
  <text x="480" y="580" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660" letter-spacing="2">GUESTS</text>
  <text x="480" y="615" font-family="system-ui, sans-serif" font-size="22" fill="#f3efe7">${people}</text>
  <rect x="200" y="660" width="500" height="520" rx="16" fill="#0d1117" stroke="#2a2a32" stroke-width="1"/>
  <text x="${width / 2}" y="710" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#6a6660" letter-spacing="3">SCAN AT ENTRY</text>
  <rect x="270" y="740" width="360" height="360" rx="8" fill="#ffffff"/>
  <image x="270" y="740" width="360" height="360" href="${qrDataUrl}" xlink:href="${qrDataUrl}"/>
  <text x="${width / 2}" y="1140" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#6a6660">Valid for one-time entry · ${escapeXml(eventDate)}</text>
  <text x="${width / 2}" y="1165" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#4a4844">Present this pass at the gate. Screenshot accepted.</text>
  <rect x="48" y="${height - 56}" width="${width - 96}" height="8" fill="url(#teal)" rx="4"/>
  <text x="${width / 2}" y="${height - 70}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#4a4844" letter-spacing="2">NIGHT AFFAIRS · OFFICIAL</text>
</svg>`;
}

async function renderTicketPng(booking, settings, ticketId, ticketToken) {
  const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
  const verifyUrl = `${baseUrl}/ticket/verify/${ticketToken}`;

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    errorCorrectionLevel: 'H',
    type: 'image/png',
    width: 360,
    margin: 1,
    color: { dark: '#0a0a0c', light: '#ffffff' },
  });

  const passLabel =
    (settings.passLabels && settings.passLabels[booking.passType]) ||
    String(booking.passType).toUpperCase();
  const people =
    ((settings.passPeople && settings.passPeople[booking.passType]) || 1) * booking.quantity;

  const svg = buildTicketSvg({
    ticketId,
    name: booking.customerName,
    phone: maskPhone(booking.whatsappNumber),
    passLabel,
    people,
    eventName: settings.eventName || 'NIGHT AFFAIRS',
    eventDate: settings.eventDateDisplay || '31 DECEMBER 2026',
    venue: settings.venue || 'Girdhar Palace, in front of Nevaji Palace, Nanta Puliya, Kunhadi, Kota',
    qrDataUrl,
  });

  const filename = `${ticketId}.png`;
  const filepath = path.join(TICKETS_DIR, filename);

  await sharp(Buffer.from(svg))
    .png({ quality: 95, compressionLevel: 8 })
    .toFile(filepath);

  return `/tickets/${filename}`;
}

async function generateTicketForBooking(booking, settings) {
  ensureDir();

  // Prevent regenerating if already has ticket
  if (booking.ticketId && booking.ticketToken) {
    const existing = path.join(TICKETS_DIR, `${booking.ticketId}.png`);
    if (fs.existsSync(existing)) {
      return {
        ticketId: booking.ticketId,
        ticketToken: booking.ticketToken,
        ticketTokenHash: booking.ticketTokenHash || data.hashToken(booking.ticketToken),
        ticketImagePath: booking.ticketImagePath || `/tickets/${booking.ticketId}.png`,
      };
    }
  }

  const seq = await data.nextTicketSequence();
  const ticketId = data.generateTicketId(seq);
  const ticketToken = crypto.randomBytes(24).toString('hex');
  const ticketTokenHash = data.hashToken(ticketToken);

  const publicPath = await renderTicketPng(booking, settings, ticketId, ticketToken);

  return {
    ticketId,
    ticketToken,
    ticketTokenHash,
    ticketImagePath: publicPath,
    verifyUrl: `${process.env.BASE_URL || 'http://localhost:3000'}/ticket/verify/${ticketToken}`,
  };
}

async function ensureTicketImage(booking, settings) {
  if (!booking.ticketId || !booking.ticketToken) return null;
  ensureDir();
  const filename = `${booking.ticketId}.png`;
  const filepath = path.join(TICKETS_DIR, filename);
  if (fs.existsSync(filepath)) {
    return booking.ticketImagePath || `/tickets/${filename}`;
  }
  return renderTicketPng(booking, settings, booking.ticketId, booking.ticketToken);
}

module.exports = {
  generateTicketForBooking,
  ensureTicketImage,
  TICKETS_DIR,
};
