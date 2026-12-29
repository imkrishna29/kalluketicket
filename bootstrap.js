const bcrypt = require('bcryptjs');
const { isDemoMode } = require('./config');
const demo = require('./store');

async function ensureDefaultSettings() {
  if (isDemoMode()) {
    return demo.initDefaultSettings();
  }
  const Settings = require('./models').Settings;
  let s = await Settings.findOne({ key: 'main' });
  if (!s) {
    s = await Settings.create({
      key: 'main',
      eventName: 'NIGHT AFFAIRS',
      eventDate: '2026-12-31',
      eventDateDisplay: '31 DECEMBER 2026',
      eventTagline: "A Premium New Year's Eve Experience",
      eventDescription:
        'Ring in the New Year under the stars. Exclusive passes, world-class entertainment, and an unforgettable night at Night Affairs.',
      venue: 'Girdhar Palace, in front of Nevaji Palace, Nanta Puliya, Kunhadi, Kota',
      passPrices: { single: 299, couple: 399, family: 699 },
      passLabels: { single: 'Single Pass', couple: 'Couple Pass', family: 'Family Pass' },
      passPeople: { single: 1, couple: 2, family: 5 },
      upiId: 'krishna9799@ptyes',
      upiPayeeName: 'Krishna Saxena',
      paymentQrUrl: '/upi-qr.png',
      logoUrl: '/logo.svg',
      contactEmail: process.env.ADMIN_EMAIL || 'krishnasaxena315@gmail.com',
      contactWhatsApp: '+91 97999 23774',
      emailNotificationsEnabled: true,
    });
  }
  return s.toObject();
}

async function ensureDefaultAdmin() {
  if (isDemoMode()) {
    return demo.initDefaultAdmin();
  }
  const Admin = require('./models').Admin;
  const email = (process.env.ADMIN_EMAIL || 'krishnasaxena315@gmail.com').toLowerCase();
  let admin = await Admin.findOne({ email });
  if (!admin) {
    const password = process.env.ADMIN_PASSWORD || 'Admin@Midnight2026';
    const passwordHash = await bcrypt.hash(password, 12);
    admin = await Admin.create({ email, passwordHash, name: 'Event Admin' });
    console.log('  Default admin created');
  } else if (process.env.ADMIN_PASSWORD && !(await bcrypt.compare(process.env.ADMIN_PASSWORD, admin.passwordHash))) {
    admin.passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await admin.save();
    console.log('  Admin password updated from ADMIN_PASSWORD');
  }
  return admin;
}

module.exports = { ensureDefaultSettings, ensureDefaultAdmin };
