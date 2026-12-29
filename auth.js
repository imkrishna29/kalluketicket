const crypto = require('crypto');

/**
 * Admin session authentication
 */

function requireAdmin(req, res, next) {
  if (req.session && req.session.adminId && req.session.adminEmail) {
    return next();
  }
  if (req.path.startsWith('/api/')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  return res.redirect('/admin/login');
}

function attachAdmin(req, res, next) {
  res.locals.admin = req.session && req.session.adminEmail
    ? { email: req.session.adminEmail, name: req.session.adminName }
    : null;
  next();
}


/**
 * Simple session-based CSRF protection for admin state-changing routes.
 * Token is issued on GET /api/admin/csrf and required on POST/PUT/DELETE.
 */


function ensureCsrfToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function csrfProtection(req, res, next) {
  // Safe methods skip
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  // Login does not require prior CSRF (no session yet) — rate limited separately
  if (req.path === '/login' || req.path.endsWith('/login')) {
    return next();
  }
  const sessionToken = req.session && req.session.csrfToken;
  const headerToken = req.get('X-CSRF-Token') || req.get('x-csrf-token');
  const bodyToken = req.body && req.body._csrf;
  const provided = headerToken || bodyToken;
  if (!sessionToken || !provided || sessionToken !== provided) {
    return res.status(403).json({
      error: 'Invalid or missing CSRF token. Refresh the page and try again.',
    });
  }
  return next();
}


module.exports = { requireAdmin, attachAdmin, ensureCsrfToken, csrfProtection };
