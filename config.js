/**
 * Configuration, demo/production mode, and database connection
 */

const mongoose = require('mongoose');

function isDemoMode() {
  const v = (process.env.DEMO_MODE || 'true').toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function validateProductionEnv() {
  const missing = [];
  if (!process.env.MONGODB_URI) missing.push('MONGODB_URI');
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    missing.push('SESSION_SECRET (min 32 characters)');
  }
  if (!process.env.ADMIN_EMAIL) missing.push('ADMIN_EMAIL');
  if (!process.env.ADMIN_PASSWORD) missing.push('ADMIN_PASSWORD');
  if (!process.env.BASE_URL) missing.push('BASE_URL');

  if (missing.length) {
    console.error('');
    console.error('PRODUCTION MODE requires the following environment variables:');
    missing.forEach((m) => console.error('  - ' + m));
    console.error('');
    console.error('Copy .env.example to .env and fill in values, or set DEMO_MODE=true for local demo.');
    console.error('');
    process.exit(1);
  }

  // Warn if still using default demo password in production
  if (process.env.ADMIN_PASSWORD === 'Admin@Midnight2026') {
    console.warn('  WARNING: Change ADMIN_PASSWORD before public deployment.');
  }
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required when DEMO_MODE=false');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log('  MongoDB connected');
}

module.exports = { isDemoMode, connectDB, validateProductionEnv };
