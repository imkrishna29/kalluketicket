/**
 * In-memory data store for DEMO MODE.
 * In production, Mongoose models are used instead.
 */

const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

const store = {
  bookings: [],
  settings: null,
  admin: null,
  idempotencyKeys: new Map(), // key -> bookingReference
  checkInTokens: new Map(),
};

function resetStore() {
  store.bookings = [];
  store.settings = null;
  store.admin = null;
  store.idempotencyKeys.clear();
  store.checkInTokens.clear();
}

// ---- Settings ----
function getSettings() {
  return store.settings;
}

function setSettings(data) {
  store.settings = { ...store.settings, ...data, updatedAt: new Date() };
  return store.settings;
}

function initDefaultSettings() {
  if (store.settings) return store.settings;
  store.settings = {
    eventName: 'NIGHT AFFAIRS',
    eventDate: '2026-12-31',
    eventDateDisplay: '31 DECEMBER 2026',
    eventTagline: 'A Premium New Year\'s Eve Experience',
    eventDescription:
      'Ring in the New Year under the stars. Exclusive passes, world-class entertainment, and an unforgettable night at Night Affairs.',
    venue: 'Girdhar Palace, in front of Nevaji Palace, Nanta Puliya, Kunhadi, Kota',
    passPrices: {
      single: 299,
      couple: 399,
      family: 699,
    },
    passLabels: {
      single: 'Single Pass',
      couple: 'Couple Pass',
      family: 'Family Pass',
    },
    passPeople: {
      single: 1,
      couple: 2,
      family: 5,
    },
    upiId: 'krishna9799@ptyes',
    upiPayeeName: 'Krishna Saxena',
    paymentQrUrl: '/upi-qr.png',
    logoUrl: '/logo.svg',
    contactEmail: 'krishnasaxena315@gmail.com',
    contactWhatsApp: '+91 97999 23774',
    emailNotificationsEnabled: true,
    currency: 'INR',
    currencySymbol: '₹',
    updatedAt: new Date(),
  };
  return store.settings;
}

// ---- Admin ----
async function initDefaultAdmin() {
  if (store.admin) return store.admin;
  const email = (process.env.ADMIN_EMAIL || 'krishnasaxena315@gmail.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@Midnight2026';
  const hash = await bcrypt.hash(password, 12);
  store.admin = {
    email,
    passwordHash: hash,
    name: 'Event Admin',
    createdAt: new Date(),
  };
  return store.admin;
}

function getAdmin() {
  return store.admin;
}

async function verifyAdminPassword(password) {
  if (!store.admin) return false;
  return bcrypt.compare(password, store.admin.passwordHash);
}

// ---- Bookings ----
function generateBookingReference() {
  const part = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `BK-${part}-${rand}`;
}

function generateTicketId(seq) {
  const n = String(seq).padStart(6, '0');
  return `MID-2026-${require('crypto').randomBytes(5).toString('hex').toUpperCase()}`; // unique, unguessable
}

function createBooking(data) {
  const booking = {
    _id: uuidv4(),
    bookingReference: data.bookingReference || generateBookingReference(),
    customerName: data.customerName,
    whatsappNumber: data.whatsappNumber,
    passType: data.passType,
    quantity: data.quantity,
    totalAmount: data.totalAmount,
    paymentStatus: 'pending_verification',
    bookingStatus: 'pending',
    ticketId: null,
    ticketToken: null,
    ticketTokenHash: null,
    ticketImagePath: null,
    reviewToken: uuidv4(),
    reviewTokenExpires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
    approvedAt: null,
    rejectedAt: null,
    checkedInAt: null,
    rejectionReason: null,
    notes: '',
  };
  store.bookings.unshift(booking);
  return booking;
}

function findBookingById(id) {
  return store.bookings.find((b) => b._id === id) || null;
}

function findBookingByRef(ref) {
  return store.bookings.find((b) => b.bookingReference === ref) || null;
}

function findBookingByTicketId(ticketId) {
  return store.bookings.find((b) => b.ticketId === ticketId) || null;
}

function findBookingByReviewToken(token) {
  return store.bookings.find((b) => b.reviewToken === token) || null;
}

function findBookingByTicketToken(token) {
  return store.bookings.find((b) => b.ticketToken === token) || null;
}

function updateBooking(id, updates) {
  const b = findBookingById(id);
  if (!b) return null;
  Object.assign(b, updates, { updatedAt: new Date() });
  return b;
}

function listBookings({ status, search, limit = 100, skip = 0 } = {}) {
  let list = [...store.bookings];
  if (status && status !== 'all') {
    list = list.filter((b) => b.bookingStatus === status);
  }
  if (search) {
    const q = search.toLowerCase().trim();
    list = list.filter(
      (b) =>
        (b.customerName && b.customerName.toLowerCase().includes(q)) ||
        (b.whatsappNumber && b.whatsappNumber.includes(q)) ||
        (b.bookingReference && b.bookingReference.toLowerCase().includes(q)) ||
        (b.ticketId && b.ticketId.toLowerCase().includes(q))
    );
  }
  const total = list.length;
  list = list.slice(skip, skip + limit);
  return { bookings: list, total };
}

function getBookingStats() {
  const all = store.bookings;
  const pending = all.filter((b) => b.bookingStatus === 'pending').length;
  const approved = all.filter((b) => b.bookingStatus === 'approved').length;
  const rejected = all.filter((b) => b.bookingStatus === 'rejected').length;
  const totalAmount = all
    .filter((b) => b.bookingStatus === 'approved')
    .reduce((sum, b) => sum + (b.totalAmount || 0), 0);
  return {
    total: all.length,
    pending,
    approved,
    rejected,
    totalApprovedAmount: totalAmount,
  };
}

function nextTicketSequence() {
  const approved = store.bookings.filter((b) => b.ticketId);
  return approved.length + 1;
}

function setIdempotency(key, bookingReference) {
  store.idempotencyKeys.set(key, bookingReference);
  // expire after 24h conceptually — in demo we just keep them
}

function getIdempotency(key) {
  return store.idempotencyKeys.get(key) || null;
}

module.exports = {
  store,
  resetStore,
  getSettings,
  setSettings,
  initDefaultSettings,
  initDefaultAdmin,
  getAdmin,
  verifyAdminPassword,
  generateBookingReference,
  generateTicketId,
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
  setIdempotency,
  getIdempotency,
};
