const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, default: 'Event Admin' },
  },
  { timestamps: true }
);

const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);

const bookingSchema = new mongoose.Schema(
  {
    bookingReference: { type: String, required: true, unique: true, index: true },
    customerName: { type: String, required: true, trim: true },
    whatsappNumber: { type: String, required: true, trim: true, index: true },
    passType: { type: String, required: true, enum: ['single', 'couple', 'family'] },
    quantity: { type: Number, required: true, min: 1, max: 20 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['pending_verification', 'verified', 'failed'],
      default: 'pending_verification',
    },
    bookingStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    ticketId: { type: String, unique: true, sparse: true, index: true },
    ticketToken: { type: String, unique: true, sparse: true },
    ticketTokenHash: { type: String },
    ticketImagePath: { type: String },
    reviewToken: { type: String, unique: true, sparse: true },
    reviewTokenExpires: { type: Date },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    checkedInAt: { type: Date },
    rejectionReason: { type: String },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

bookingSchema.index({ customerName: 'text', whatsappNumber: 'text', bookingReference: 'text' });

const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    eventName: { type: String, default: 'NIGHT AFFAIRS' },
    eventDate: { type: String, default: '2026-12-31' },
    eventDateDisplay: { type: String, default: '31 DECEMBER 2026' },
    eventTagline: { type: String, default: "A Premium New Year's Eve Experience" },
    eventDescription: { type: String },
    venue: { type: String, default: 'Girdhar Palace, in front of Nevaji Palace, Nanta Puliya, Kunhadi, Kota' },
    passPrices: {
      single: { type: Number, default: 299 },
      couple: { type: Number, default: 399 },
      family: { type: Number, default: 699 },
    },
    passLabels: {
      single: { type: String, default: 'Single Pass' },
      couple: { type: String, default: 'Couple Pass' },
      family: { type: String, default: 'Family Pass' },
    },
    passPeople: {
      single: { type: Number, default: 1 },
      couple: { type: Number, default: 2 },
      family: { type: Number, default: 5 },
    },
    upiId: { type: String, default: 'krishna9799@ptyes' },
    upiPayeeName: { type: String, default: 'Krishna Saxena' },
    paymentQrUrl: { type: String, default: '/upi-qr.png' },
    logoUrl: { type: String, default: '/logo.svg' },
    contactEmail: { type: String, default: 'krishnasaxena315@gmail.com' },
    contactWhatsApp: { type: String, default: '+91 97999 23774' },
    emailNotificationsEnabled: { type: Boolean, default: true },
    currency: { type: String, default: 'INR' },
    currencySymbol: { type: String, default: '₹' },
  },
  { timestamps: true }
);

const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);

module.exports = { Admin, Booking, Settings };
