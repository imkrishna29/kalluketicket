const express = require('express');
const path = require('path');
const data = require('./data');
const { isDemoMode } = require('./config');

const router = express.Router();

// Serve main pages
router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

router.get('/admin', (req, res) => {
  if (req.session && req.session.adminId) {
    return res.sendFile(path.join(__dirname, 'admin.html'));
  }
  res.redirect('/admin/login');
});

router.get('/admin/login', (req, res) => {
  if (req.session && req.session.adminId) {
    return res.redirect('/admin');
  }
  res.sendFile(path.join(__dirname, 'admin-login.html'));
});

router.get('/admin/review/:token', (req, res) => {
  // Review page requires login; after login redirect back
  if (!req.session || !req.session.adminId) {
    req.session.returnTo = `/admin/review/${req.params.token}`;
    return res.redirect('/admin/login');
  }
  res.sendFile(path.join(__dirname, 'approve.html'));
});

router.get('/status', (req, res) => res.sendFile(path.join(__dirname, 'status.html')));

router.get('/booking/success', (req, res) => {
  res.sendFile(path.join(__dirname, 'success.html'));
});

router.get('/ticket/view/:ref', (req, res) => {
  res.sendFile(path.join(__dirname, 'ticket-view.html'));
});

// Public API: settings (prices, event info — no secrets)
router.get('/api/settings', async (req, res, next) => {
  try {
    const s = await data.getSettings();
    res.json({
      eventName: s.eventName,
      eventDate: s.eventDate,
      eventDateDisplay: s.eventDateDisplay,
      eventTagline: s.eventTagline,
      eventDescription: s.eventDescription,
      venue: s.venue,
      passPrices: s.passPrices,
      passLabels: s.passLabels,
      passPeople: s.passPeople,
      upiId: s.upiId,
      upiPayeeName: s.upiPayeeName,
      paymentQrUrl: s.paymentQrUrl,
      logoUrl: s.logoUrl,
      contactEmail: s.contactEmail,
      contactWhatsApp: s.contactWhatsApp,
      currencySymbol: s.currencySymbol || '₹',
      demoMode: isDemoMode(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
