const express = require('express');
const data = require('./data');
const { requireAdmin } = require('./auth');
const { ensureCsrfToken } = require('./auth');
const { generateTicketForBooking, ensureTicketImage } = require('./ticket');
const { isDemoMode } = require('./config');
const { sanitizeString } = require('./validate');

const router = express.Router();

// Issue CSRF token for authenticated admin UI
router.get('/csrf', requireAdmin, (req, res) => {
  const token = ensureCsrfToken(req);
  res.json({ csrfToken: token });
});

// ---- Auth ----
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const admin = await data.verifyAdmin(String(email).trim().toLowerCase(), password);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    req.session.adminId = admin._id || admin.email;
    req.session.adminEmail = admin.email;
    req.session.adminName = admin.name || 'Admin';
    // Refresh CSRF after login
    ensureCsrfToken(req);
    const returnTo = req.session.returnTo || '/admin';
    delete req.session.returnTo;
    res.json({
      success: true,
      redirect: returnTo,
      email: admin.email,
      csrfToken: req.session.csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('midnight.sid');
    res.json({ success: true });
  });
});

router.get('/me', requireAdmin, (req, res) => {
  res.json({
    email: req.session.adminEmail,
    name: req.session.adminName,
    demoMode: isDemoMode(),
    csrfToken: ensureCsrfToken(req),
  });
});

router.get('/stats', requireAdmin, async (req, res, next) => {
  try {
    res.json(await data.getBookingStats());
  } catch (err) {
    next(err);
  }
});

router.get('/bookings', requireAdmin, async (req, res, next) => {
  try {
    const { status, search, limit, skip } = req.query;
    const result = await data.listBookings({
      status: status || 'all',
      search: search || '',
      limit: Math.min(Number(limit) || 50, 200),
      skip: Number(skip) || 0,
    });
    const settings = await data.getSettings();
    const bookings = result.bookings.map((b) => ({
      ...b,
      passLabel: (settings.passLabels && settings.passLabels[b.passType]) || b.passType,
    }));
    res.json({ bookings, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', requireAdmin, async (req, res, next) => {
  try {
    const { bookings } = await data.listBookings({ limit: 100000 });
    const cols = ['bookingReference', 'customerName', 'whatsappNumber', 'passType', 'quantity', 'totalAmount', 'bookingStatus', 'ticketId', 'rejectionReason', 'createdAt', 'checkedInAt'];
    // Leading = + - @ would run as a formula in Excel
    const cell = (v) => `"${String(v instanceof Date ? v.toISOString() : v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [cols.join(','), ...bookings.map((b) => cols.map((c) => cell(b[c])).join(','))];
    res.attachment('bookings.csv').send('\ufeff' + rows.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

router.get('/bookings/:id', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    const settings = await data.getSettings();
    let ticketImagePath = booking.ticketImagePath;
    if (booking.bookingStatus === 'approved' && booking.ticketId) {
      ticketImagePath = (await ensureTicketImage(booking, settings)) || ticketImagePath;
    }
    res.json({
      ...booking,
      ticketImagePath,
      passLabel: (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/review/:token', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingByReviewToken(req.params.token);
    if (!booking) return res.status(404).json({ error: 'Review link invalid or expired' });
    if (booking.reviewTokenExpires && new Date(booking.reviewTokenExpires) < new Date()) {
      return res.status(410).json({ error: 'Review link has expired' });
    }
    const settings = await data.getSettings();
    res.json({
      ...booking,
      passLabel: (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * APPROVE — authenticated POST only. Never via GET / email link.
 * Guards: already approved, rejected, concurrent double-approve.
 */
router.post('/bookings/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.bookingStatus === 'approved' || booking.ticketId) {
      return res.status(400).json({
        error: 'Booking is already approved',
        ticketId: booking.ticketId,
      });
    }
    if (booking.bookingStatus === 'rejected') {
      return res.status(400).json({ error: 'Cannot approve a rejected booking' });
    }
    if (booking.bookingStatus !== 'pending') {
      return res.status(400).json({ error: 'Only pending bookings can be approved' });
    }

    const settings = await data.getSettings();
    // Re-check just before ticket generation (duplicate approval protection)
    const again = await data.findBookingById(booking._id);
    if (!again || again.bookingStatus !== 'pending' || again.ticketId) {
      return res.status(409).json({ error: 'Booking already processed' });
    }

    const claimed = await data.claimBooking(booking._id, { bookingStatus: 'pending' }, { bookingStatus: 'approved' });
    if (!claimed) return res.status(409).json({ error: 'Booking already processed' });

    let ticketData;
    try {
      ticketData = await generateTicketForBooking(again, settings);
    } catch (e) {
      await data.updateBooking(booking._id, { bookingStatus: 'pending' });
      throw e;
    }

    const updated = await data.updateBooking(booking._id, {
      bookingStatus: 'approved',
      paymentStatus: 'verified',
      approvedAt: new Date(),
      ticketId: ticketData.ticketId,
      ticketToken: ticketData.ticketToken,
      ticketTokenHash: ticketData.ticketTokenHash,
      ticketImagePath: ticketData.ticketImagePath,
    });

    res.json({
      success: true,
      booking: updated,
      ticketId: ticketData.ticketId,
      ticketImagePath: ticketData.ticketImagePath,
      message: 'Booking approved. Ticket PNG generated.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/bookings/:id/reject', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.bookingStatus === 'approved') {
      return res.status(400).json({ error: 'Cannot reject an already approved booking' });
    }
    if (booking.bookingStatus === 'rejected') {
      return res.status(400).json({ error: 'Booking is already rejected' });
    }
    const reason = sanitizeString(req.body.reason || '', 300);
    const updated = await data.claimBooking(booking._id, { bookingStatus: 'pending' }, {
      bookingStatus: 'rejected',
      rejectedAt: new Date(),
      rejectionReason: reason || 'Payment not verified',
    });
    if (!updated) return res.status(409).json({ error: 'Booking already processed' });
    res.json({ success: true, booking: updated, message: 'Booking rejected' });
  } catch (err) {
    next(err);
  }
});

router.get('/bookings/:id/whatsapp', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.bookingStatus !== 'approved' || !booking.ticketId) {
      return res.status(400).json({ error: 'Booking must be approved first' });
    }
    const settings = await data.getSettings();
    const imagePath = await ensureTicketImage(booking, settings);

    const passLabel =
      (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType;
    const eventName = settings.eventName || 'NIGHT AFFAIRS';
    const eventDate = settings.eventDateDisplay || '31 December 2026';

    const message = `Hello ${booking.customerName}!

Your booking for ${eventName} — ${eventDate} has been successfully confirmed.

Your official entry ticket is ready.

Ticket ID: ${booking.ticketId}
Pass: ${passLabel}
Quantity: ${booking.quantity}

Please show your ticket QR code at the entry gate.

Thank you!`;

    const phone = String(booking.whatsappNumber).replace(/\D/g, '');
    const waPhone = phone.length === 10 ? `91${phone}` : phone;
    const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;

    const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
    const ticketDownloadUrl = `${baseUrl}${imagePath || booking.ticketImagePath}`;

    res.json({
      whatsappUrl: waUrl,
      ticketDownloadUrl,
      ticketImagePath: imagePath || booking.ticketImagePath,
      message,
      note:
        'Download the ticket PNG, open WhatsApp, attach the image, then send. Click-to-Chat cannot auto-attach files.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requireAdmin, async (req, res, next) => {
  try {
    res.json(await data.getSettings());
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAdmin, async (req, res, next) => {
  try {
    const allowed = [
      'eventName',
      'eventDate',
      'eventDateDisplay',
      'eventTagline',
      'eventDescription',
      'venue',
      'passPrices',
      'passLabels',
      'passPeople',
      'upiId',
      'upiPayeeName',
      'paymentQrUrl',
      'logoUrl',
      'contactEmail',
      'contactWhatsApp',
      'emailNotificationsEnabled',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.passPrices) {
      for (const k of ['single', 'couple', 'family']) {
        if (updates.passPrices[k] != null) {
          const n = Number(updates.passPrices[k]);
          if (!Number.isFinite(n) || n < 0) {
            return res.status(400).json({ error: `Invalid price for ${k}` });
          }
          updates.passPrices[k] = n;
        }
      }
    }
    const s = await data.updateSettings(updates);
    res.json({ success: true, settings: s });
  } catch (err) {
    next(err);
  }
});

router.post('/checkin/:ticketId', requireAdmin, async (req, res, next) => {
  try {
    const booking = await data.findBookingByTicketId(req.params.ticketId);
    if (!booking) return res.status(404).json({ error: 'Ticket not found' });
    if (booking.bookingStatus !== 'approved') {
      return res.status(400).json({ error: 'Ticket is not valid for entry' });
    }
    if (booking.checkedInAt) {
      return res.status(400).json({
        error: 'Ticket already used',
        checkedInAt: booking.checkedInAt,
      });
    }
    const updated = await data.claimBooking(booking._id, { bookingStatus: 'approved', checkedInAt: null }, { checkedInAt: new Date() });
    if (!updated) return res.status(400).json({ error: 'Ticket already used' });
    res.json({
      success: true,
      message: 'Checked in successfully',
      customerName: updated.customerName,
      ticketId: updated.ticketId,
      passType: updated.passType,
      checkedInAt: updated.checkedInAt,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
