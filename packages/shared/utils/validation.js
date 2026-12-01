/**
 * Client-side form checks — the same rules the API enforces (apps/api/src/validation.js),
 * so users see problems before submitting. Each function returns { field: errorCode }.
 * Error codes translate with t(`errors.${code}`).
 */
import { isValidE164 } from './phone.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

export const isValidEmail = (v) => EMAIL.test(String(v || '').trim());
export const isValidPersonName = (v) => {
  const s = String(v || '').trim();
  return s.length >= 1 && s.length <= 60 && NAME.test(s);
};
export const isStrongPassword = (v) => {
  const s = String(v || '');
  return s.length >= 8 && s.length <= 128 && /\p{L}/u.test(s) && /\d/.test(s);
};

export function validateRegistrationForm(f) {
  const e = {};
  if (!isValidPersonName(f.firstName)) e.firstName = 'invalid-name';
  if (!isValidPersonName(f.lastName)) e.lastName = 'invalid-name';
  if (!isValidEmail(f.email)) e.email = 'invalid-email';
  if (!isValidE164(f.phone)) e.phone = 'invalid-phone';
  if (!isStrongPassword(f.password)) e.password = 'weak-password';
  if (!f.confirmPassword || f.confirmPassword !== f.password) e.confirmPassword = 'password-mismatch';
  return e;
}

export function validateContactForm(f) {
  const e = {};
  if (String(f.name || '').trim().length < 2) e.name = 'invalid-contact-name';
  if (!isValidE164(f.phone)) e.phone = 'invalid-phone';
  return e;
}

export function validateNewPassword(password, confirm) {
  const e = {};
  if (!isStrongPassword(password)) e.password = 'weak-password';
  if (confirm !== undefined && confirm !== password) e.confirmPassword = 'password-mismatch';
  return e;
}
