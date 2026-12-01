/**
 * Browser demo backend — the public demo link runs without a server.
 *
 * It answers the same endpoints as apps/api, with the same rules, response shapes and error codes, so every
 * screen works unchanged. Differences, all shown to the user:
 *   - accounts, sessions, trusted contacts and SOS history are stored in this browser only;
 *   - no email is sent: the verification / reset code is returned to the app and shown on screen as a demo code;
 *   - no SMS is sent: an SOS is recorded with notificationStatus "not_configured" and the app offers the
 *     clearly labelled "send from my own phone" fallback. Nothing ever claims an alert was delivered.
 *
 * Passwords are hashed with PBKDF2-SHA-256 (Web Crypto). Session tokens and codes are stored only as SHA-256 hashes.
 * Switch it on with VITE_BACKEND=browser (see .env.example). Real deployments use apps/api instead.
 */
import { getDb } from './registry.js';
import { ServiceError } from './http.js';
import { isValidE164 } from '../../utils/phone.js';
import { buildSosMessage, MAX_TRUSTED_CONTACTS, MIN_TRUSTED_CONTACTS } from '../../constants/sos.js';

const STORE = 'browserBackend';
const MIN = 60_000;
const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_CODE_ATTEMPTS = 5;
const SESSION_DAYS = 30;
const SOS_MIN_INTERVAL_SECONDS = 60;
const PBKDF2_ITERATIONS = 120_000;
const LANGS = ['en', 'ru', 'kk'];
const APP_NAME = 'Lumière';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

/* ── errors (same shape as the API's JSON errors) ─────────────────────── */

function httpError(status, message, { code, field, retryAfter, details } = {}) {
  return new ServiceError(message, {
    status, code, field, retryAfter, data: { message, code, field, retryAfter, ...(details || {}) },
  });
}
const fieldError = (field, code, message, status = 400) => httpError(status, message, { code, field });

/* ── crypto helpers ───────────────────────────────────────────────────── */

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw httpError(500, 'This browser cannot run the demo securely (Web Crypto is unavailable). Open the link over https.', { code: 'server-error' });
  return s;
};
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (bytes) => hex(globalThis.crypto.getRandomValues(new Uint8Array(bytes)));
const newId = () => (globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : randomHex(16));
const sha256 = async (text) => hex(await subtle().digest('SHA-256', new TextEncoder().encode(text)));

function newCode() {
  const n = globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, '0');
}

async function pbkdf2(password, saltHex) {
  const key = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => Number.parseInt(h, 16)));
  return hex(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256));
}

async function hashPassword(password) {
  const salt = randomHex(16);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${await pbkdf2(password, salt)}`;
}

async function verifyPassword(password, stored) {
  const [, , salt, expected] = String(stored).split('$');
  if (!salt || !expected) return false;
  const actual = await pbkdf2(String(password), salt);
  let diff = actual.length ^ expected.length;
  for (let i = 0; i < Math.min(actual.length, expected.length); i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/* ── validation (mirrors apps/api/src/validation.js) ──────────────────── */

const clean = (v, max = 200) => (typeof v === 'string' ? v.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, max) : '');

function vName(v, field) {
  const name = clean(v, 60);
  if (name.length < 1 || !NAME.test(name)) throw fieldError(field, 'invalid-name', 'Enter a valid name (letters only).');
  return name;
}
function vEmail(v) {
  const email = clean(v, 254).toLowerCase();
  if (!EMAIL.test(email)) throw fieldError('email', 'invalid-email', 'Enter a valid email address.');
  return email;
}
function vPhone(v, field = 'phone') {
  const phone = typeof v === 'string' ? v.replace(/[^\d+]/g, '') : '';
  if (!isValidE164(phone)) throw fieldError(field, 'invalid-phone', 'Enter a valid phone number with country code.');
  return phone;
}
function vPassword(v, field = 'password') {
  const pw = typeof v === 'string' ? v : '';
  if (pw.length < 8 || pw.length > 128 || !/\p{L}/u.test(pw) || !/\d/.test(pw)) {
    throw fieldError(field, 'weak-password', 'Password must be at least 8 characters with letters and numbers.');
  }
  return pw;
}
function vCode(v) {
  const code = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  if (code.length !== 6) throw fieldError('code', 'invalid-code', 'Enter the 6-digit code.');
  return code;
}
function vLocation(loc) {
  if (loc == null) return null;
  const lat = Number(loc.latitude);
  const lng = Number(loc.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw fieldError('location', 'invalid-location', 'Invalid location.');
  }
  const acc = Number(loc.accuracy);
  return { latitude: lat, longitude: lng, accuracy: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : null };
}

/* ── storage: one JSON document, writes serialised ────────────────────── */

const empty = () => ({ users: [], sessions: [], codes: [], contacts: [], sos: [], hits: {} });
let queue = Promise.resolve();
function serial(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}
async function load() {
  const s = await getDb().getValue(STORE);
  return s && Array.isArray(s.users) ? { ...empty(), ...s } : empty();
}
const save = (s) => getDb().setValue(STORE, s);

const now = () => new Date().toISOString();
const addMinutes = (m) => new Date(Date.now() + m * MIN).toISOString();
const lang = (v) => (LANGS.includes(v) ? v : 'en');

/** Fixed-window rate limit kept with the data, so it survives reloads. */
function limit(s, key, max, windowMs) {
  const t = Date.now();
  const h = s.hits[key];
  if (!h || t - h.start >= windowMs) {
    s.hits[key] = { start: t, n: 1 };
    return;
  }
  h.n += 1;
  if (h.n > max) {
    throw httpError(429, 'Too many attempts. Please wait and try again.', { code: 'rate-limited', retryAfter: Math.ceil((h.start + windowMs - t) / 1000) });
  }
}

/* ── shapes (identical to the API's public JSON) ──────────────────────── */

const publicUser = (u) => ({
  id: u.id, firstName: u.firstName, lastName: u.lastName, name: `${u.firstName} ${u.lastName}`.trim(),
  email: u.email, phone: u.phone, emailVerified: Boolean(u.verifiedAt), createdAt: u.createdAt,
});
const publicContact = (c) => ({ id: c.id, name: c.name, phone: c.phone, relationship: c.relationship, createdAt: c.createdAt, updatedAt: c.updatedAt });
const contactsOf = (s, userId) => s.contacts.filter((c) => c.userId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const contactsPayload = (s, userId) => ({ contacts: contactsOf(s, userId).map(publicContact), min: MIN_TRUSTED_CONTACTS, max: MAX_TRUSTED_CONTACTS });
const publicSos = (e) => ({
  id: e.id, status: e.status, notificationStatus: e.notificationStatus, channel: e.channel, message: e.message,
  location: e.location, createdAt: e.createdAt, updatedAt: e.updatedAt, notifications: e.notifications,
});

function deleteUser(s, id) {
  s.users = s.users.filter((u) => u.id !== id);
  s.sessions = s.sessions.filter((x) => x.userId !== id);
  s.codes = s.codes.filter((x) => x.userId !== id);
  s.contacts = s.contacts.filter((x) => x.userId !== id);
  s.sos = s.sos.filter((x) => x.userId !== id);
}

const userByEmail = (s, email) => s.users.find((u) => u.email === email);
const userByPhone = (s, phone) => s.users.find((u) => u.phone === phone);

async function createSession(s, user) {
  const token = randomHex(32);
  s.sessions.push({ id: newId(), userId: user.id, tokenHash: await sha256(token), createdAt: now(), expiresAt: addMinutes(SESSION_DAYS * 24 * 60) });
  return { token, user: publicUser(user) };
}

async function authenticate(s, token) {
  if (!token) throw httpError(401, 'Please sign in.', { code: 'unauthorized' });
  const hash = await sha256(token);
  const session = s.sessions.find((x) => x.tokenHash === hash && x.expiresAt > now());
  const user = session && s.users.find((u) => u.id === session.userId);
  if (!session) throw httpError(401, 'Your session has expired. Please sign in again.', { code: 'unauthorized' });
  if (!user || !user.verifiedAt) throw httpError(401, 'Please sign in.', { code: 'unauthorized' });
  return { user, session };
}

/** New one-time code. In the demo it is returned (devCode) instead of being emailed. */
async function issueCode(s, user, purpose) {
  const last = s.codes.filter((c) => c.userId === user.id && c.purpose === purpose).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const wait = last ? RESEND_COOLDOWN_SECONDS - Math.floor((Date.now() - Date.parse(last.createdAt)) / 1000) : 0;
  if (wait > 0) throw httpError(429, 'Please wait before requesting another code.', { code: 'resend-cooldown', retryAfter: wait });
  limit(s, `code:${purpose}:${user.id}`, 6, 60 * MIN);
  const code = newCode();
  const t = now();
  for (const c of s.codes) if (c.userId === user.id && c.purpose === purpose && !c.consumedAt) c.consumedAt = t;
  const expiresAt = addMinutes(CODE_TTL_MINUTES);
  s.codes.push({ id: newId(), userId: user.id, purpose, codeHash: await sha256(`${purpose}:${user.id}:${code}`), attempts: 0, createdAt: t, expiresAt, consumedAt: null });
  return { email: user.email, expiresAt, resendAfter: RESEND_COOLDOWN_SECONDS, emailSent: false, devCode: code, demo: true };
}

async function checkCode(s, user, purpose, code) {
  const row = s.codes.filter((c) => c.userId === user.id && c.purpose === purpose && !c.consumedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!row || Date.parse(row.expiresAt) <= Date.now() || row.attempts >= MAX_CODE_ATTEMPTS) {
    throw httpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
  }
  if ((await sha256(`${purpose}:${user.id}:${code}`)) !== row.codeHash) {
    row.attempts += 1;
    const left = MAX_CODE_ATTEMPTS - row.attempts;
    if (left <= 0) throw httpError(400, 'Too many wrong attempts. Request a new code.', { code: 'code-expired' });
    throw httpError(400, 'That code is not correct.', { code: 'invalid-code', field: 'code', details: { attemptsLeft: left } });
  }
  row.consumedAt = now();
}

/* ── routes ───────────────────────────────────────────────────────────── */

const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, handler });
};

route('GET', '/health', () => ({ ok: true, email: 'demo', sms: 'none', devCodes: true, smsStatusCallbacks: false, browserDemo: true }));

route('POST', '/auth/register', async ({ s, body }) => {
  limit(s, 'register', 20, 60 * MIN);
  const firstName = vName(body.firstName, 'firstName');
  const lastName = vName(body.lastName, 'lastName');
  const email = vEmail(body.email);
  const phone = vPhone(body.phone);
  const password = vPassword(body.password);
  if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
    throw fieldError('confirmPassword', 'password-mismatch', 'Passwords do not match.');
  }
  const byEmail = userByEmail(s, email);
  const byPhone = userByPhone(s, phone);
  if (byEmail?.verifiedAt) throw fieldError('email', 'email-taken', 'An account with this email already exists.', 409);
  if (byPhone?.verifiedAt) throw fieldError('phone', 'phone-taken', 'An account with this phone number already exists.', 409);
  if (byEmail) deleteUser(s, byEmail.id);
  if (byPhone && byPhone.id !== byEmail?.id) deleteUser(s, byPhone.id);
  const t = now();
  const user = { id: newId(), firstName, lastName, email, phone, passwordHash: await hashPassword(password), verifiedAt: null, createdAt: t, updatedAt: t };
  s.users.push(user);
  return { status: 201, data: { verification: await issueCode(s, user, 'verify_email') } };
});

route('POST', '/auth/verify-email', async ({ s, body }) => {
  limit(s, 'verify', 30, 15 * MIN);
  const email = vEmail(body.email);
  const code = vCode(body.code);
  const user = userByEmail(s, email);
  if (!user) throw httpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
  if (user.verifiedAt) throw httpError(409, 'This email is already confirmed. Please sign in.', { code: 'already-verified' });
  await checkCode(s, user, 'verify_email', code);
  user.verifiedAt = now();
  user.updatedAt = user.verifiedAt;
  return createSession(s, user);
});

route('POST', '/auth/resend-verification', async ({ s, body }) => {
  limit(s, 'resend', 10, 15 * MIN);
  const email = vEmail(body.email);
  const user = userByEmail(s, email);
  if (!user || user.verifiedAt) return { verification: { email, resendAfter: RESEND_COOLDOWN_SECONDS, emailSent: false } };
  return { verification: await issueCode(s, user, 'verify_email') };
});

route('POST', '/auth/login', async ({ s, body }) => {
  limit(s, 'login', 30, 15 * MIN);
  const email = vEmail(body.email);
  limit(s, `login-email:${email}`, 8, 15 * MIN);
  const user = userByEmail(s, email);
  if (!user || !(await verifyPassword(typeof body.password === 'string' ? body.password : '', user.passwordHash))) {
    throw httpError(401, 'Incorrect email or password.', { code: 'invalid-credentials' });
  }
  delete s.hits[`login-email:${email}`];
  if (!user.verifiedAt) {
    let verification;
    try {
      verification = await issueCode(s, user, 'verify_email');
    } catch (e) {
      if (e.code !== 'resend-cooldown') throw e;
      verification = { email: user.email, resendAfter: e.retryAfter, emailSent: false, cooldown: true };
    }
    throw httpError(403, 'Confirm your email to continue. We sent you a new code.', { code: 'email-unverified', details: { verification } });
  }
  return createSession(s, user);
});

route('POST', '/auth/logout', async ({ s, token }) => {
  const { session } = await authenticate(s, token);
  s.sessions = s.sessions.filter((x) => x.id !== session.id);
  return { status: 204 };
});

route('POST', '/auth/password/forgot', async ({ s, body }) => {
  limit(s, 'forgot', 10, 60 * MIN);
  const email = vEmail(body.email);
  const user = userByEmail(s, email);
  const generic = { email, resendAfter: RESEND_COOLDOWN_SECONDS, emailSent: false };
  if (!user) return { reset: generic };
  try {
    return { reset: await issueCode(s, user, 'reset_password') };
  } catch (e) {
    if (e.code === 'resend-cooldown') return { reset: { ...generic, resendAfter: e.retryAfter } };
    throw e;
  }
});

route('POST', '/auth/password/reset', async ({ s, body }) => {
  limit(s, 'reset', 20, 15 * MIN);
  const email = vEmail(body.email);
  const code = vCode(body.code);
  const password = vPassword(body.password);
  const user = userByEmail(s, email);
  if (!user) throw httpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
  await checkCode(s, user, 'reset_password', code);
  user.passwordHash = await hashPassword(password);
  user.verifiedAt = user.verifiedAt || now();
  user.updatedAt = now();
  s.sessions = s.sessions.filter((x) => x.userId !== user.id);
  return createSession(s, user);
});

route('GET', '/me', async ({ s, token }) => ({ user: publicUser((await authenticate(s, token)).user) }));

route('PATCH', '/me', async ({ s, token, body }) => {
  const { user } = await authenticate(s, token);
  const firstName = body.firstName !== undefined ? vName(body.firstName, 'firstName') : user.firstName;
  const lastName = body.lastName !== undefined ? vName(body.lastName, 'lastName') : user.lastName;
  const phone = body.phone !== undefined ? vPhone(body.phone) : user.phone;
  if (phone !== user.phone) {
    const other = userByPhone(s, phone);
    if (other && other.id !== user.id) {
      if (other.verifiedAt) throw fieldError('phone', 'phone-taken', 'An account with this phone number already exists.', 409);
      deleteUser(s, other.id);
    }
    if (contactsOf(s, user.id).some((c) => c.phone === phone)) throw fieldError('phone', 'own-phone', 'This number is one of your trusted contacts.');
  }
  Object.assign(user, { firstName, lastName, phone, updatedAt: now() });
  return { user: publicUser(user) };
});

route('POST', '/me/password', async ({ s, token, body }) => {
  const { user, session } = await authenticate(s, token);
  limit(s, `change-pw:${user.id}`, 8, 15 * MIN);
  if (!(await verifyPassword(String(body.currentPassword || ''), user.passwordHash))) {
    throw fieldError('currentPassword', 'wrong-password', 'Current password is incorrect.');
  }
  user.passwordHash = await hashPassword(vPassword(body.newPassword, 'newPassword'));
  user.updatedAt = now();
  s.sessions = s.sessions.filter((x) => x.userId !== user.id || x.id === session.id);
  return { ok: true };
});

route('DELETE', '/me', async ({ s, token, body }) => {
  const { user } = await authenticate(s, token);
  if (!(await verifyPassword(String(body.password || ''), user.passwordHash))) {
    throw fieldError('password', 'wrong-password', 'Password is incorrect.');
  }
  deleteUser(s, user.id);
  return { status: 204 };
});

function vContact(s, user, body, existingId = null) {
  const name = clean(body.name, 60);
  if (name.length < 2) throw fieldError('name', 'invalid-contact-name', "Enter the contact's name.");
  const phone = vPhone(body.phone);
  if (phone === user.phone) throw fieldError('phone', 'own-phone', 'Use someone else’s number, not your own.');
  const dup = contactsOf(s, user.id).find((c) => c.phone === phone);
  if (dup && dup.id !== existingId) throw fieldError('phone', 'contact-duplicate', 'This number is already one of your trusted contacts.', 409);
  return { name, phone, relationship: clean(body.relationship, 40) || null };
}

route('GET', '/contacts', async ({ s, token }) => contactsPayload(s, (await authenticate(s, token)).user.id));

route('POST', '/contacts', async ({ s, token, body }) => {
  const { user } = await authenticate(s, token);
  limit(s, `contacts:${user.id}`, 30, 15 * MIN);
  const c = vContact(s, user, body);
  if (contactsOf(s, user.id).length >= MAX_TRUSTED_CONTACTS) {
    throw httpError(409, `You can save up to ${MAX_TRUSTED_CONTACTS} trusted contacts. Edit or remove one first.`, { code: 'contacts-limit' });
  }
  const t = now();
  s.contacts.push({ id: newId(), userId: user.id, ...c, createdAt: t, updatedAt: t });
  return { status: 201, data: contactsPayload(s, user.id) };
});

route('PATCH', '/contacts/:id', async ({ s, token, body, params }) => {
  const { user } = await authenticate(s, token);
  limit(s, `contacts:${user.id}`, 30, 15 * MIN);
  const current = s.contacts.find((c) => c.id === params.id && c.userId === user.id);
  if (!current) throw httpError(404, 'Contact not found.', { code: 'not-found' });
  const c = vContact(s, user, {
    name: body.name ?? current.name,
    phone: body.phone ?? current.phone,
    relationship: body.relationship !== undefined ? body.relationship : current.relationship,
  }, current.id);
  Object.assign(current, c, { updatedAt: now() });
  return contactsPayload(s, user.id);
});

route('DELETE', '/contacts/:id', async ({ s, token, params }) => {
  const { user } = await authenticate(s, token);
  const before = s.contacts.length;
  s.contacts = s.contacts.filter((c) => !(c.id === params.id && c.userId === user.id));
  if (s.contacts.length === before) throw httpError(404, 'Contact not found.', { code: 'not-found' });
  return contactsPayload(s, user.id);
});

route('POST', '/sos', async ({ s, token, body }) => {
  const { user } = await authenticate(s, token);
  const key = clean(body.idempotencyKey, 100);
  if (!/^[\w-]{8,100}$/.test(key)) throw fieldError('idempotencyKey', 'bad-request', 'Missing idempotency key.');
  const existing = s.sos.find((e) => e.userId === user.id && e.idempotencyKey === key);
  if (existing) return { event: publicSos(existing), duplicate: true };

  const contacts = contactsOf(s, user.id);
  if (contacts.length < MIN_TRUSTED_CONTACTS) throw httpError(409, 'Add at least one trusted contact before using SOS.', { code: 'no-contacts' });
  const last = s.sos.filter((e) => e.userId === user.id && e.status === 'submitted').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const since = last ? (Date.now() - Date.parse(last.createdAt)) / 1000 : Infinity;
  if (since < SOS_MIN_INTERVAL_SECONDS) {
    throw httpError(429, 'An SOS alert was just sent. Your contacts have been notified.', {
      code: 'sos-cooldown', retryAfter: Math.ceil(SOS_MIN_INTERVAL_SECONDS - since), details: { event: publicSos(last) },
    });
  }
  limit(s, `sos:${user.id}`, 10, 60 * MIN);

  const location = vLocation(body.location);
  const message = buildSosMessage({ name: `${user.firstName} ${user.lastName}`, location, language: lang(body.language), appName: APP_NAME });
  const t = now();
  const event = {
    id: newId(), userId: user.id, idempotencyKey: key,
    // No SMS provider in the browser demo: recorded, nothing sent, and the app says so.
    status: 'failed', notificationStatus: 'not_configured', channel: 'none', message, location,
    createdAt: t, updatedAt: t,
    notifications: contacts.map((c) => ({
      id: newId(), contactId: c.id, contactName: c.name, contactPhone: c.phone, provider: 'none',
      status: 'not_sent', error: 'The demo has no SMS provider.', updatedAt: t,
    })),
  };
  s.sos.push(event);
  return { status: 201, data: { event: publicSos(event) } };
});

route('GET', '/sos', async ({ s, token, query }) => {
  const { user } = await authenticate(s, token);
  const n = Math.min(Math.max(Number.parseInt(query.get('limit'), 10) || 10, 1), 50);
  return { events: s.sos.filter((e) => e.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n).map(publicSos) };
});

route('GET', '/sos/:id', async ({ s, token, params }) => {
  const { user } = await authenticate(s, token);
  const e = s.sos.find((x) => x.id === params.id && x.userId === user.id);
  if (!e) throw httpError(404, 'SOS event not found.', { code: 'not-found' });
  return { event: publicSos(e) };
});

/* ── entry point used by apiRequest() ─────────────────────────────────── */

/** A short pause in the browser so loading states are visible, as with a real network. None in tests. */
const latency = () => (typeof window === 'undefined' ? Promise.resolve() : new Promise((r) => setTimeout(r, 250 + Math.random() * 350)));

/**
 * Handle one API call in the browser. Resolves with the JSON body, rejects with ServiceError —
 * exactly like fetchJson() against the real server.
 */
export function browserApiRequest(path, { method = 'GET', body, token } = {}) {
  const url = new URL(path, 'http://demo.local');
  const m = method.toUpperCase();
  const match = routes.map((r) => ({ r, hit: r.method === m && url.pathname.match(r.re) })).find((x) => x.hit);
  return serial(async () => {
    await latency();
    if (!match) throw httpError(404, 'Not found.', { code: 'not-found' });
    const params = Object.fromEntries(match.r.keys.map((k, i) => [k, decodeURIComponent(match.hit[i + 1])]));
    const s = await load();
    try {
      const out = await match.r.handler({ s, body: body || {}, token, params, query: url.searchParams });
      await save(s);
      if (out && typeof out.status === 'number' && ('data' in out || out.status === 204)) return out.status === 204 ? null : out.data;
      return out;
    } catch (e) {
      // Keep counters (rate limits, wrong-code attempts) even when the request fails.
      await save(s);
      throw e;
    }
  });
}

/** Remove everything the demo stored in this browser. */
export const resetBrowserBackend = () => serial(() => getDb().setValue(STORE, null));
