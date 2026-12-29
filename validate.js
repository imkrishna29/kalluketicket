/**
 * Input validation helpers
 */

function isValidIndianMobile(input) {
  if (!input || typeof input !== 'string') return false;
  // Strip spaces, dashes, +91
  let digits = input.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  // Indian mobile: 10 digits starting with 6-9
  return /^[6-9]\d{9}$/.test(digits);
}

function normalizeIndianMobile(input) {
  let digits = String(input).replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return digits;
}

function isValidName(name) {
  if (!name || typeof name !== 'string') return false;
  const t = name.trim();
  return t.length >= 2 && t.length <= 80 && /^[\p{L}\p{M}\s.'-]+$/u.test(t);
}

function isValidPassType(t) {
  return ['single', 'couple', 'family'].includes(t);
}

function isValidQuantity(q) {
  const n = Number(q);
  return Number.isInteger(n) && n >= 1 && n <= 10;
}

function sanitizeString(s, max = 200) {
  return String(s || '')
    .trim()
    .slice(0, max)
    .replace(/[<>]/g, '');
}

module.exports = {
  isValidIndianMobile,
  normalizeIndianMobile,
  isValidName,
  isValidPassType,
  isValidQuantity,
  sanitizeString,
};
