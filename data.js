/**
 * Unified data access — DEMO (in-memory) or PRODUCTION (MongoDB)
 */

const crypto = require('crypto');
const { isDemoMode } = require('./config');
const demo = require('./store');

async function getSettings() {
  if (isDemoMode()) return demo.getSettings() || demo.initDefaultSettings();
  const Settings = require('./models').Settings;
  const s = await Settings.findOne({ key: 'main' }).lean();
  return s;
}

async function updateSettings(updates) {
  if (isDemoMode()) return demo.setSettings(updates);
  const Settings = require('./models').Settings;
  const s = await Settings.findOneAndUpdate({ key: 'main' }, { $set: updates }, { new: true, upsert: true }).lean();
  return s;
}

async function verifyAdmin(email, password) {
  if (isDemoMode()) {
    const admin = demo.getAdmin();
    if (!admin || admin.email !== email.toLowerCase()) return null;
    const ok = await demo.verifyAdminPassword(password);
    return ok ? admin : null;
  }
  const Admin = require('./models').Admin;
  const bcrypt = require('bcryptjs');
  const admin = await Admin.findOne({ email: email.toLowerCase() });
  if (!admin) return null;
  const ok = await bcrypt.compare(password, admin.passwordHash);
  return ok ? admin.toObject() : null;
}

async function createBooking(payload) {
  if (isDemoMode()) {
    return demo.createBooking(payload);
  }
  const Booking = require('./models').Booking;
  const { v4: uuidv4 } = require('uuid');
  const booking = await Booking.create({
    ...payload,
    reviewToken: uuidv4(),
    reviewTokenExpires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  return booking.toObject();
}

async function findBookingById(id) {
  if (isDemoMode()) return demo.findBookingById(id);
  const Booking = require('./models').Booking;
  return Booking.findById(id).lean();
}

async function findBookingByRef(ref) {
  if (isDemoMode()) return demo.findBookingByRef(ref);
  const Booking = require('./models').Booking;
  return Booking.findOne({ bookingReference: ref }).lean();
}

async function findBookingByTicketId(ticketId) {
  if (isDemoMode()) return demo.findBookingByTicketId(ticketId);
  const Booking = require('./models').Booking;
  return Booking.findOne({ ticketId }).lean();
}

async function findBookingByReviewToken(token) {
  if (isDemoMode()) return demo.findBookingByReviewToken(token);
  const Booking = require('./models').Booking;
  return Booking.findOne({ reviewToken: token }).lean();
}

async function findBookingByTicketToken(token) {
  if (isDemoMode()) return demo.findBookingByTicketToken(token);
  const Booking = require('./models').Booking;
  return Booking.findOne({ ticketToken: token }).lean();
}

async function updateBooking(id, updates) {
  if (isDemoMode()) return demo.updateBooking(id, updates);
  const Booking = require('./models').Booking;
  return Booking.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
}

// Update only if the booking still matches `where`, so two requests cannot both win
async function claimBooking(id, where, updates) {
  if (isDemoMode()) {
    const b = demo.findBookingById(id);
    if (!b || !Object.keys(where).every((k) => b[k] === where[k])) return null;
    return { ...demo.updateBooking(id, updates) };
  }
  const { Booking } = require('./models');
  return Booking.findOneAndUpdate({ _id: id, ...where }, { $set: updates }, { new: true }).lean();
}

async function listBookings(opts = {}) {
  if (isDemoMode()) return demo.listBookings(opts);
  const Booking = require('./models').Booking;
  const filter = {};
  if (opts.status && opts.status !== 'all') filter.bookingStatus = opts.status;
  if (opts.search) {
    const q = String(opts.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { customerName: new RegExp(q, 'i') },
      { whatsappNumber: new RegExp(q, 'i') },
      { bookingReference: new RegExp(q, 'i') },
      { ticketId: new RegExp(q, 'i') },
    ];
  }
  const limit = opts.limit || 100;
  const skip = opts.skip || 0;
  const [bookings, total] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Booking.countDocuments(filter),
  ]);
  return { bookings, total };
}

async function getBookingStats() {
  if (isDemoMode()) return demo.getBookingStats();
  const Booking = require('./models').Booking;
  const [total, pending, approved, rejected, amountAgg] = await Promise.all([
    Booking.countDocuments(),
    Booking.countDocuments({ bookingStatus: 'pending' }),
    Booking.countDocuments({ bookingStatus: 'approved' }),
    Booking.countDocuments({ bookingStatus: 'rejected' }),
    Booking.aggregate([
      { $match: { bookingStatus: 'approved' } },
      { $group: { _id: null, sum: { $sum: '$totalAmount' } } },
    ]),
  ]);
  return {
    total,
    pending,
    approved,
    rejected,
    totalApprovedAmount: amountAgg[0]?.sum || 0,
  };
}

async function nextTicketSequence() {
  if (isDemoMode()) return demo.nextTicketSequence();
  const Booking = require('./models').Booking;
  const count = await Booking.countDocuments({ ticketId: { $ne: null } });
  return count + 1;
}

function generateBookingReference() {
  return demo.generateBookingReference();
}

function generateTicketId(seq) {
  return demo.generateTicketId(seq);
}

function setIdempotency(key, ref) {
  demo.setIdempotency(key, ref);
  // In production we rely on unique bookingReference + short-lived client key check via booking lookup
}

function getIdempotency(key) {
  return demo.getIdempotency(key);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = {
  claimBooking,
  getSettings,
  updateSettings,
  verifyAdmin,
  createBooking,
  findBookingById,
  findBookingByRef,
  findBookingByTicketId,
  findBookingByReviewToken,
  findBookingByTicketToken,
  updateBooking,
  listBookings,
  getBookingStats,
  nextTicketSequence,
  generateBookingReference,
  generateTicketId,
  setIdempotency,
  getIdempotency,
  hashToken,
};
