/**
 * Input validation. Every request body is checked here before it reaches the database;
 * errors carry a stable `code` that the clients translate (packages/shared/i18n errors.*).
 */
import { isValidE164 } from '@jaryq/shared/utils/phone.js';
import { HttpError } from './http.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

export function fieldError(field, code, message, status = 400) {
  return new HttpError(status, message, { code, field });
}

export function cleanString(v, max = 200) {
  return typeof v === 'string' ? v.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

export function validateName(v, field) {
  const name = cleanString(v, 60);
  if (name.length < 1 || !NAME.test(name)) throw fieldError(field, 'invalid-name', 'Enter a valid name (letters only).');
  return name;
}

export function validateEmail(v) {
  const email = cleanString(v, 254).toLowerCase();
  if (!EMAIL.test(email)) throw fieldError('email', 'invalid-email', 'Enter a valid email address.');
  return email;
}

export function validatePhone(v, field = 'phone') {
  const phone = typeof v === 'string' ? v.replace(/[^\d+]/g, '') : '';
  if (!isValidE164(phone)) throw fieldError(field, 'invalid-phone', 'Enter a valid phone number with country code.');
  return phone;
}

/** At least 8 characters with a letter and a digit; at most 128. */
export function validatePassword(v, field = 'password') {
  const pw = typeof v === 'string' ? v : '';
  if (pw.length < 8) throw fieldError(field, 'weak-password', 'Password must be at least 8 characters.');
  if (pw.length > 128) throw fieldError(field, 'weak-password', 'Password is too long.');
  if (!/\p{L}/u.test(pw) || !/\d/.test(pw)) throw fieldError(field, 'weak-password', 'Password must contain letters and numbers.');
  return pw;
}

export function validateCode(v) {
  const code = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  if (code.length !== 6) throw fieldError('code', 'invalid-code', 'Enter the 6-digit code.');
  return code;
}

export function validateRelationship(v) {
  const rel = cleanString(v, 40);
  return rel || null;
}

export function validateLocation(loc) {
  if (loc == null) return null;
  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw fieldError('location', 'invalid-location', 'Invalid location.');
  }
  const acc = Number(loc.accuracy);
  return { latitude: lat, longitude: lng, accuracy: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : null };
}
