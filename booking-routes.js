const express = require('express');
const data = require('./data');
const { sendAdminBookingNotification } = require('./email');
const {
  isValidIndianMobile,
  normalizeIndianMobile,
  isValidName,
  isValidPassType,
  isValidQuantity,
  sanitizeString,
} = require('./validate');

const router = express.Router();

/**
 * POST /api/bookings
 * Create a new booking (pending payment verification)
 */
router.post('/', async (req, res, next) => {
  try {
    const {
      customerName,
      whatsappNumber,
      passType,
      quantity,
      idempotencyKey,
    } = req.body;

    // Idempotency
    if (idempotencyKey && typeof idempotencyKey === 'string' && idempotencyKey.length < 80) {
      const existingRef = data.getIdempotency(idempotencyKey);
      if (existingRef) {
        const existing = await data.findBookingByRef(existingRef);
        if (existing) {
          return res.status(200).json({
            success: true,
            bookingReference: existing.bookingReference,
            message: 'Booking already submitted',
            duplicate: true,
          });
        }
      }
    }

    // Validation
    if (!isValidName(customerName)) {
      return res.status(400).json({ error: 'Please enter a valid full name (2–80 characters).' });
    }
    if (!isValidIndianMobile(whatsappNumber)) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian mobile number (starting with 6–9).',
      });
    }
    if (!isValidPassType(passType)) {
      return res.status(400).json({ error: 'Please select a valid pass category.' });
    }
    if (!isValidQuantity(quantity)) {
      return res.status(400).json({ error: 'Quantity must be between 1 and 10.' });
    }

    const settings = await data.getSettings();
    const unitPrice = settings.passPrices[passType];
    if (unitPrice == null || unitPrice < 0) {
      return res.status(400).json({ error: 'Pass price is not configured. Contact the organiser.' });
    }

    // Server-side price calculation — never trust client
    const qty = Number(quantity);
    const totalAmount = unitPrice * qty;

    const bookingReference = data.generateBookingReference();
    const phone = normalizeIndianMobile(whatsappNumber);

    const booking = await data.createBooking({
      bookingReference,
      customerName: sanitizeString(customerName, 80),
      whatsappNumber: phone,
      passType,
      quantity: qty,
      totalAmount,
      paymentStatus: 'pending_verification',
      bookingStatus: 'pending',
    });

    if (idempotencyKey) {
      data.setIdempotency(idempotencyKey, bookingReference);
    }

    // Fire-and-forget email
    sendAdminBookingNotification(booking, settings).catch((err) => {
      console.error('[EMAIL] Failed:', err.message);
    });

    res.status(201).json({
      success: true,
      bookingReference: booking.bookingReference,
      totalAmount: booking.totalAmount,
      message:
        'Booking submitted successfully. Your payment will be verified shortly. You will receive your ticket on WhatsApp after approval.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/bookings/:ref — public status check (limited fields)
 */
router.get('/:ref', async (req, res, next) => {
  try {
    const booking = await data.findBookingByRef(req.params.ref);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    const settings = await data.getSettings();
    res.json({
      bookingReference: booking.bookingReference,
      customerName: booking.customerName,
      passType: booking.passType,
      passLabel: (settings.passLabels && settings.passLabels[booking.passType]) || booking.passType,
      quantity: booking.quantity,
      totalAmount: booking.totalAmount,
      bookingStatus: booking.bookingStatus,
      ticketId: booking.bookingStatus === 'approved' ? booking.ticketId : null,
      createdAt: booking.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
