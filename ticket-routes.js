const express = require('express');
const path = require('path');
const data = require('./data');
const { ensureTicketImage } = require('./ticket');
const { requireAdmin } = require('./auth');

const router = express.Router();

/**
 * Public verification page HTML
 */
router.get('/verify/:token', async (req, res, next) => {
  // If Accept prefers HTML, serve page; API clients get JSON via /api
  const accept = req.get('Accept') || '';
  if (accept.includes('text/html') || !accept.includes('application/json')) {
    return res.sendFile(path.join(__dirname, 'verify.html'));
  }
  // fall through to JSON handler style — handled below by same path with JSON
  try {
    return await sendVerifyJson(req, res);
  } catch (err) {
    next(err);
  }
});

/**
 * JSON verification API
 */
router.get('/api/verify/:token', async (req, res, next) => {
  try {
    await sendVerifyJson(req, res);
  } catch (err) {
    next(err);
  }
});

async function sendVerifyJson(req, res) {
  const token = req.params.token;
  if (!token || token.length < 16) {
    return res.status(400).json({ valid: false, error: 'Invalid token' });
  }
  const booking = await data.findBookingByTicketToken(token);
  if (!booking) {
    return res.status(404).json({ valid: false, status: 'invalid', message: 'Ticket not found' });
  }
  if (booking.bookingStatus !== 'approved') {
    return res.json({
      valid: false,
      status: booking.bookingStatus,
      message: 'Ticket is not active',
      ticketId: booking.ticketId,
    });
  }
  const settings = await data.getSettings();
  const used = !!booking.checkedInAt;
  res.json({
    valid: !used,
    status: used ? 'used' : 'valid',
    ticketId: booking.ticketId,
    eventName: settings.eventName,
    eventDate: settings.eventDateDisplay,
    passType: booking.passType,
    passLabel: (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType,
    quantity: booking.quantity,
    customerName: booking.customerName,
    checkedInAt: booking.checkedInAt || null,
    message: used
      ? 'This ticket has already been used for entry.'
      : 'Valid ticket. Present at the gate for entry.',
  });
}

/**
 * Customer ticket view data by booking reference (approved only)
 */
router.get('/by-ref/:ref', async (req, res, next) => {
  try {
    const booking = await data.findBookingByRef(req.params.ref);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.bookingStatus !== 'approved') {
      return res.status(403).json({
        error: 'Ticket not available',
        bookingStatus: booking.bookingStatus,
      });
    }
    const settings = await data.getSettings();
    const imagePath = await ensureTicketImage(booking, settings);
    res.json({
      ticketId: booking.ticketId,
      customerName: booking.customerName,
      passType: booking.passType,
      passLabel: (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType,
      quantity: booking.quantity,
      eventName: settings.eventName,
      eventDate: settings.eventDateDisplay,
      ticketImagePath: imagePath || booking.ticketImagePath,
      bookingStatus: booking.bookingStatus,
      checkedInAt: booking.checkedInAt,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
