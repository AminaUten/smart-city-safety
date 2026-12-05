/**
 * Lumière API — request handling and all endpoints (mounted under /api).
 *
 *   GET    /api/health                      liveness + which providers are configured
 *   POST   /api/auth/register               create account, email a 6-digit code
 *   POST   /api/auth/verify-email           confirm the code → session
 *   POST   /api/auth/resend-verification    new code (cooldown + rate limit)
 *   POST   /api/auth/login                  email + password → session
 *   POST   /api/auth/logout
 *   POST   /api/auth/password/forgot        email a reset code
 *   POST   /api/auth/password/reset         code + new password → session (other sessions revoked)
 *   GET    /api/me   PATCH /api/me   DELETE /api/me   POST /api/me/password
 *   GET    /api/contacts   POST /api/contacts   PATCH /api/contacts/:id   DELETE /api/contacts/:id
 *   POST   /api/sos   GET /api/sos   GET /api/sos/:id
 *   POST   /api/webhooks/twilio/status      delivery receipts (signature-checked)
 */
import { buildSosMessage, MAX_TRUSTED_CONTACTS, MIN_TRUSTED_CONTACTS } from '@jaryq/shared/constants/sos.js';
import { HttpError, applyCors, clientIp, createRouter, readBody, sendError, sendJson, serveStatic, setSecurityHeaders } from './http.js';
import { createRateLimiter } from './rateLimit.js';
import { transaction } from './db.js';
import {
  addMinutes, burnPasswordCheck, hashPassword, newCode, newId, newSessionToken, nowIso, safeEqualHex, sha256, verifyPassword,
} from './security.js';
import { renderCodeEmail } from './mailer.js';
import { isValidTwilioSignature, mapTwilioStatus } from './sms.js';
import {
  cleanString, fieldError, validateCode, validateEmail, validateLocation, validateName, validatePassword, validatePhone, validateRelationship,
} from './validation.js';

const MAX_CODE_ATTEMPTS = 5;
const SOS_MIN_INTERVAL_SECONDS = 60;
const LANGS = ['en', 'ru', 'kk'];
const lang = (v) => (LANGS.includes(v) ? v : 'en');
const MIN = 60_000;

export function createApp({ config, db, mailer, sms, log = console }) {
  const limiter = createRateLimiter();
  const router = createRouter();

  /* ── helpers ─────────────────────────────────────────────────────────── */

  const limit = (key, max, windowMs) => {
    const r = limiter.hit(key, { limit: max, windowMs });
    if (!r.ok) throw new HttpError(429, 'Too many attempts. Please wait and try again.', { code: 'rate-limited', retryAfter: r.retryAfter });
  };

  const q = {
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE'),
    userByPhone: db.prepare('SELECT * FROM users WHERE phone = ?'),
    insertUser: db.prepare(`INSERT INTO users (id, first_name, last_name, email, phone, password_hash, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
    deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
    verifyUser: db.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?'),
    setPassword: db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?'),
    updateUser: db.prepare('UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = ? WHERE id = ?'),

    insertSession: db.prepare(`INSERT INTO sessions (id, user_id, token_hash, user_agent, created_at, last_used_at, expires_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?)`),
    sessionByHash: db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    touchSession: db.prepare('UPDATE sessions SET last_used_at = ? WHERE id = ?'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE id = ?'),
    deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?'),
    purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),

    latestCode: db.prepare(`SELECT * FROM verification_codes WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL
                            ORDER BY created_at DESC LIMIT 1`),
    lastCodeSent: db.prepare('SELECT created_at FROM verification_codes WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1'),
    retireCodes: db.prepare('UPDATE verification_codes SET consumed_at = ? WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL'),
    insertCode: db.prepare(`INSERT INTO verification_codes (id, user_id, purpose, code_hash, created_at, expires_at)
                            VALUES (?, ?, ?, ?, ?, ?)`),
    bumpCode: db.prepare('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?'),
    consumeCode: db.prepare('UPDATE verification_codes SET consumed_at = ? WHERE id = ?'),

    contacts: db.prepare('SELECT * FROM trusted_contacts WHERE user_id = ? ORDER BY created_at'),
    contact: db.prepare('SELECT * FROM trusted_contacts WHERE id = ? AND user_id = ?'),
    countContacts: db.prepare('SELECT COUNT(*) AS n FROM trusted_contacts WHERE user_id = ?'),
    contactByPhone: db.prepare('SELECT id FROM trusted_contacts WHERE user_id = ? AND contact_phone = ?'),
    insertContact: db.prepare(`INSERT INTO trusted_contacts (id, user_id, contact_name, contact_phone, relationship, created_at, updated_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?)`),
    updateContact: db.prepare(`UPDATE trusted_contacts SET contact_name = ?, contact_phone = ?, relationship = ?, updated_at = ?
                               WHERE id = ? AND user_id = ?`),
    deleteContact: db.prepare('DELETE FROM trusted_contacts WHERE id = ? AND user_id = ?'),

    sosByKey: db.prepare('SELECT * FROM sos_events WHERE user_id = ? AND idempotency_key = ?'),
    sosById: db.prepare('SELECT * FROM sos_events WHERE id = ? AND user_id = ?'),
    sosRecent: db.prepare('SELECT * FROM sos_events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'),
    sosLastSubmitted: db.prepare(`SELECT * FROM sos_events WHERE user_id = ? AND status IN ('processing', 'submitted')
                                  ORDER BY created_at DESC LIMIT 1`),
    insertSos: db.prepare(`INSERT INTO sos_events (id, user_id, idempotency_key, status, notification_status, channel, message,
                           latitude, longitude, accuracy_m, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateSos: db.prepare('UPDATE sos_events SET status = ?, notification_status = ?, updated_at = ? WHERE id = ?'),
    updateSosNotification: db.prepare('UPDATE sos_events SET notification_status = ?, updated_at = ? WHERE id = ?'),
    insertNotification: db.prepare(`INSERT INTO sos_notifications (id, event_id, contact_id, contact_name, contact_phone, provider,
                                    provider_message_id, status, error, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    notifications: db.prepare('SELECT * FROM sos_notifications WHERE event_id = ? ORDER BY created_at'),
    notificationByMessageId: db.prepare('SELECT * FROM sos_notifications WHERE provider_message_id = ?'),
    setNotificationStatus: db.prepare('UPDATE sos_notifications SET status = ?, error = COALESCE(?, error), updated_at = ? WHERE id = ?'),
  };

  const publicUser = (u) => ({
    id: u.id,
    firstName: u.first_name,
    lastName: u.last_name,
    name: `${u.first_name} ${u.last_name}`.trim(),
    email: u.email,
    phone: u.phone,
    emailVerified: Boolean(u.email_verified_at),
    createdAt: u.created_at,
  });

  const publicContact = (c) => ({
    id: c.id, name: c.contact_name, phone: c.contact_phone, relationship: c.relationship, createdAt: c.created_at, updatedAt: c.updated_at,
  });

  const publicSos = (e) => ({
    id: e.id,
    status: e.status,
    notificationStatus: e.notification_status,
    channel: e.channel,
    message: e.message,
    location: e.latitude != null ? { latitude: e.latitude, longitude: e.longitude, accuracy: e.accuracy_m } : null,
    createdAt: e.created_at,
    updatedAt: e.updated_at,
    notifications: q.notifications.all(e.id).map((n) => ({
      id: n.id, contactId: n.contact_id, contactName: n.contact_name, contactPhone: n.contact_phone,
      provider: n.provider, status: n.status, error: n.error, updatedAt: n.updated_at,
    })),
  });

  function createSession(user, req) {
    const token = newSessionToken();
    const now = nowIso();
    q.insertSession.run(newId(), user.id, sha256(token), cleanString(req.headers['user-agent'], 200), now, now, addMinutes(config.sessionDays * 24 * 60));
    return { token, user: publicUser(q.userById.get(user.id)) };
  }

  function authenticate(req) {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new HttpError(401, 'Please sign in.', { code: 'unauthorized' });
    const session = q.sessionByHash.get(sha256(token), nowIso());
    if (!session) throw new HttpError(401, 'Your session has expired. Please sign in again.', { code: 'unauthorized' });
    const user = q.userById.get(session.user_id);
    if (!user || !user.email_verified_at) throw new HttpError(401, 'Please sign in.', { code: 'unauthorized' });
    if (Date.now() - Date.parse(session.last_used_at) > 5 * MIN) q.touchSession.run(nowIso(), session.id);
    return { user, session };
  }

  /**
   * Create (and email) a new one-time code. Previous codes for the same purpose stop working.
   * Throws 429 `resend-cooldown` if one was sent less than RESEND_COOLDOWN_SECONDS ago.
   */
  async function issueCode(user, purpose, language) {
    const last = q.lastCodeSent.get(user.id, purpose);
    const wait = last ? config.resendCooldownSeconds - Math.floor((Date.now() - Date.parse(last.created_at)) / 1000) : 0;
    if (wait > 0) throw new HttpError(429, 'Please wait before requesting another code.', { code: 'resend-cooldown', retryAfter: wait });
    limit(`code:${purpose}:${user.id}`, 6, 60 * MIN);

    const code = newCode();
    const now = nowIso();
    const expiresAt = addMinutes(config.codeTtlMinutes);
    transaction(db, () => {
      q.retireCodes.run(now, user.id, purpose);
      q.insertCode.run(newId(), user.id, purpose, sha256(`${purpose}:${user.id}:${code}`), now, expiresAt);
    });
    const mail = renderCodeEmail({ purpose, code, name: user.first_name, language: lang(language), appName: config.appName, minutes: config.codeTtlMinutes });
    const result = await mailer.send({ to: user.email, ...mail });
    return {
      email: user.email,
      expiresAt,
      resendAfter: config.resendCooldownSeconds,
      emailSent: result.delivered,
      ...(config.exposeDevCodes ? { devCode: code } : {}),
    };
  }

  /** Check a code; counts failed attempts and burns the code after MAX_CODE_ATTEMPTS. */
  function checkCode(user, purpose, code) {
    const row = q.latestCode.get(user.id, purpose);
    if (!row || Date.parse(row.expires_at) <= Date.now() || row.attempts >= MAX_CODE_ATTEMPTS) {
      throw new HttpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
    }
    if (!safeEqualHex(sha256(`${purpose}:${user.id}:${code}`), row.code_hash)) {
      q.bumpCode.run(row.id);
      const left = MAX_CODE_ATTEMPTS - row.attempts - 1;
      if (left <= 0) throw new HttpError(400, 'Too many wrong attempts. Request a new code.', { code: 'code-expired' });
      throw new HttpError(400, 'That code is not correct.', { code: 'invalid-code', field: 'code', details: { attemptsLeft: left } });
    }
    q.consumeCode.run(nowIso(), row.id);
  }

  /* ── health ──────────────────────────────────────────────────────────── */

  router.get('/api/health', () => ({
    ok: true,
    email: mailer.provider,
    sms: sms.provider,
    devCodes: config.exposeDevCodes,
    smsStatusCallbacks: Boolean(config.publicUrl && sms.configured),
  }));

  /* ── auth ────────────────────────────────────────────────────────────── */

  router.post('/api/auth/register', async ({ body, ip, req }) => {
    limit(`register:${ip}`, 10, 60 * MIN);
    const firstName = validateName(body.firstName, 'firstName');
    const lastName = validateName(body.lastName, 'lastName');
    const email = validateEmail(body.email);
    const phone = validatePhone(body.phone);
    const password = validatePassword(body.password);
    if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
      throw fieldError('confirmPassword', 'password-mismatch', 'Passwords do not match.');
    }

    const byEmail = q.userByEmail.get(email);
    const byPhone = q.userByPhone.get(phone);
    if (byEmail?.email_verified_at) throw fieldError('email', 'email-taken', 'An account with this email already exists.', 409);
    if (byPhone?.email_verified_at) throw fieldError('phone', 'phone-taken', 'An account with this phone number already exists.', 409);

    const hash = await hashPassword(password);
    const id = newId();
    const now = nowIso();
    transaction(db, () => {
      // Unfinished (never verified) sign-ups with the same email or phone are replaced.
      if (byEmail) q.deleteUser.run(byEmail.id);
      if (byPhone && byPhone.id !== byEmail?.id) q.deleteUser.run(byPhone.id);
      q.insertUser.run(id, firstName, lastName, email, phone, hash, now, now);
    });

    if (!config.requireEmailVerification) {
      // Demo server: no confirmation step — the account is ready and signed in at once.
      q.verifyUser.run(now, now, id);
      log.info(`[auth] registered ${id} (email verification off)`);
      return { status: 201, data: createSession(q.userById.get(id), req) };
    }

    try {
      const verification = await issueCode(q.userById.get(id), 'verify_email', body.language);
      log.info(`[auth] registered ${id}`);
      return { status: 201, data: { verification } };
    } catch (e) {
      q.deleteUser.run(id);
      if (e instanceof HttpError) throw e;
      log.error('[auth] verification email failed:', e.message);
      throw new HttpError(502, 'We could not send the verification email. Please try again later.', { code: 'email-failed' });
    }
  });

  router.post('/api/auth/verify-email', async ({ body, ip, req }) => {
    limit(`verify:${ip}`, 30, 15 * MIN);
    const email = validateEmail(body.email);
    const code = validateCode(body.code);
    const user = q.userByEmail.get(email);
    if (!user) throw new HttpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
    if (user.email_verified_at) throw new HttpError(409, 'This email is already confirmed. Please sign in.', { code: 'already-verified' });
    checkCode(user, 'verify_email', code);
    const now = nowIso();
    q.verifyUser.run(now, now, user.id);
    log.info(`[auth] verified ${user.id}`);
    return createSession(user, req);
  });

  router.post('/api/auth/resend-verification', async ({ body, ip }) => {
    limit(`resend:${ip}`, 10, 15 * MIN);
    const email = validateEmail(body.email);
    const user = q.userByEmail.get(email);
    if (!user || user.email_verified_at) {
      return { verification: { email, resendAfter: config.resendCooldownSeconds, emailSent: mailer.provider === 'resend' } };
    }
    return { verification: await issueCode(user, 'verify_email', body.language) };
  });

  router.post('/api/auth/login', async ({ body, ip, req }) => {
    limit(`login-ip:${ip}`, 30, 15 * MIN);
    const email = validateEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    limit(`login-email:${email}`, 8, 15 * MIN);
    const user = q.userByEmail.get(email);
    if (!user) {
      await burnPasswordCheck(password);
      throw new HttpError(401, 'Incorrect email or password.', { code: 'invalid-credentials' });
    }
    if (!(await verifyPassword(password, user.password_hash))) {
      throw new HttpError(401, 'Incorrect email or password.', { code: 'invalid-credentials' });
    }
    limiter.reset(`login-email:${email}`);
    if (!user.email_verified_at && !config.requireEmailVerification) {
      const now = nowIso();
      q.verifyUser.run(now, now, user.id); // verification switched off after this account signed up
    } else if (!user.email_verified_at) {
      let verification;
      try {
        verification = await issueCode(user, 'verify_email', body.language);
      } catch (e) {
        if (e.code !== 'resend-cooldown') throw e;
        verification = { email: user.email, resendAfter: e.retryAfter, emailSent: false, cooldown: true };
      }
      throw new HttpError(403, 'Confirm your email to continue. We sent you a new code.', { code: 'email-unverified', details: { verification } });
    }
    return createSession(user, req);
  });

  router.post('/api/auth/logout', ({ req }) => {
    const { session } = authenticate(req);
    q.deleteSession.run(session.id);
    return { status: 204 };
  });

  router.post('/api/auth/password/forgot', async ({ body, ip }) => {
    limit(`forgot-ip:${ip}`, 10, 60 * MIN);
    const email = validateEmail(body.email);
    limit(`forgot-email:${email}`, 5, 60 * MIN);
    if (config.isProduction && mailer.provider !== 'resend') {
      // Without an email provider a production server cannot deliver the code — say so instead of pretending.
      throw new HttpError(503, 'Password recovery by email is not available on this server.', { code: 'email-unavailable' });
    }
    const user = q.userByEmail.get(email);
    // Same answer whether or not the account exists.
    const generic = { email, resendAfter: config.resendCooldownSeconds, emailSent: mailer.provider === 'resend' };
    if (!user) return { reset: generic };
    try {
      return { reset: await issueCode(user, 'reset_password', body.language) };
    } catch (e) {
      if (e.code === 'resend-cooldown') return { reset: { ...generic, resendAfter: e.retryAfter } };
      if (e instanceof HttpError) throw e;
      log.error('[auth] reset email failed:', e.message);
      throw new HttpError(502, 'We could not send the email. Please try again later.', { code: 'email-failed' });
    }
  });

  router.post('/api/auth/password/reset', async ({ body, ip, req }) => {
    limit(`reset:${ip}`, 20, 15 * MIN);
    const email = validateEmail(body.email);
    const code = validateCode(body.code);
    const password = validatePassword(body.password);
    const user = q.userByEmail.get(email);
    if (!user) throw new HttpError(400, 'This code has expired. Request a new one.', { code: 'code-expired' });
    checkCode(user, 'reset_password', code);
    const hash = await hashPassword(password);
    const now = nowIso();
    transaction(db, () => {
      q.setPassword.run(hash, now, user.id);
      q.verifyUser.run(now, now, user.id); // the code proves ownership of the email
      q.deleteUserSessions.run(user.id);
    });
    log.info(`[auth] password reset ${user.id}`);
    return createSession(user, req);
  });

  /* ── profile ─────────────────────────────────────────────────────────── */

  router.get('/api/me', ({ req }) => {
    const { user } = authenticate(req);
    return { user: publicUser(user) };
  });

  router.patch('/api/me', ({ req, body }) => {
    const { user } = authenticate(req);
    const firstName = body.firstName !== undefined ? validateName(body.firstName, 'firstName') : user.first_name;
    const lastName = body.lastName !== undefined ? validateName(body.lastName, 'lastName') : user.last_name;
    const phone = body.phone !== undefined ? validatePhone(body.phone) : user.phone;
    if (phone !== user.phone) {
      const other = q.userByPhone.get(phone);
      if (other && other.id !== user.id) {
        if (other.email_verified_at) throw fieldError('phone', 'phone-taken', 'An account with this phone number already exists.', 409);
        q.deleteUser.run(other.id);
      }
      if (q.contactByPhone.get(user.id, phone)) throw fieldError('phone', 'own-phone', 'This number is one of your trusted contacts.');
    }
    q.updateUser.run(firstName, lastName, phone, nowIso(), user.id);
    return { user: publicUser(q.userById.get(user.id)) };
  });

  router.post('/api/me/password', async ({ req, body }) => {
    const { user, session } = authenticate(req);
    limit(`change-pw:${user.id}`, 8, 15 * MIN);
    if (!(await verifyPassword(String(body.currentPassword || ''), user.password_hash))) {
      throw fieldError('currentPassword', 'wrong-password', 'Current password is incorrect.');
    }
    const password = validatePassword(body.newPassword, 'newPassword');
    q.setPassword.run(await hashPassword(password), nowIso(), user.id);
    q.deleteOtherSessions.run(user.id, session.id);
    return { ok: true };
  });

  router.delete('/api/me', async ({ req, body }) => {
    const { user } = authenticate(req);
    limit(`delete-account:${user.id}`, 5, 15 * MIN);
    if (!(await verifyPassword(String(body.password || ''), user.password_hash))) {
      throw fieldError('password', 'wrong-password', 'Password is incorrect.');
    }
    q.deleteUser.run(user.id); // cascades to sessions, codes, contacts, SOS history
    log.info(`[auth] deleted account ${user.id}`);
    return { status: 204 };
  });

  /* ── trusted contacts ────────────────────────────────────────────────── */

  const contactsPayload = (userId) => ({
    contacts: q.contacts.all(userId).map(publicContact),
    min: MIN_TRUSTED_CONTACTS,
    max: MAX_TRUSTED_CONTACTS,
  });

  function validateContact(user, body, existingId = null) {
    const name = cleanString(body.name, 60);
    if (name.length < 2) throw fieldError('name', 'invalid-contact-name', "Enter the contact's name.");
    const phone = validatePhone(body.phone);
    if (phone === user.phone) throw fieldError('phone', 'own-phone', 'Use someone else’s number, not your own.');
    const dup = q.contactByPhone.get(user.id, phone);
    if (dup && dup.id !== existingId) throw fieldError('phone', 'contact-duplicate', 'This number is already one of your trusted contacts.', 409);
    return { name, phone, relationship: validateRelationship(body.relationship) };
  }

  router.get('/api/contacts', ({ req }) => contactsPayload(authenticate(req).user.id));

  router.post('/api/contacts', ({ req, body }) => {
    const { user } = authenticate(req);
    limit(`contacts:${user.id}`, 30, 15 * MIN);
    const c = validateContact(user, body);
    transaction(db, () => {
      if (q.countContacts.get(user.id).n >= MAX_TRUSTED_CONTACTS) {
        throw new HttpError(409, `You can save up to ${MAX_TRUSTED_CONTACTS} trusted contacts. Edit or remove one first.`, { code: 'contacts-limit' });
      }
      const now = nowIso();
      q.insertContact.run(newId(), user.id, c.name, c.phone, c.relationship, now, now);
    });
    return { status: 201, data: contactsPayload(user.id) };
  });

  router.patch('/api/contacts/:id', ({ req, body, params }) => {
    const { user } = authenticate(req);
    limit(`contacts:${user.id}`, 30, 15 * MIN);
    const current = q.contact.get(params.id, user.id);
    if (!current) throw new HttpError(404, 'Contact not found.', { code: 'not-found' });
    const c = validateContact(user, {
      name: body.name ?? current.contact_name,
      phone: body.phone ?? current.contact_phone,
      relationship: body.relationship !== undefined ? body.relationship : current.relationship,
    }, current.id);
    q.updateContact.run(c.name, c.phone, c.relationship, nowIso(), current.id, user.id);
    return contactsPayload(user.id);
  });

  router.delete('/api/contacts/:id', ({ req, params }) => {
    const { user } = authenticate(req);
    const r = q.deleteContact.run(params.id, user.id);
    if (!r.changes) throw new HttpError(404, 'Contact not found.', { code: 'not-found' });
    return contactsPayload(user.id);
  });

  /* ── SOS ─────────────────────────────────────────────────────────────── */

  function aggregate(statuses) {
    if (!statuses.length) return 'failed';
    if (statuses.every((s) => s === 'not_sent')) return 'not_configured';
    const failed = statuses.filter((s) => s === 'failed').length;
    if (failed === statuses.length) return 'failed';
    if (failed > 0) return 'partial';
    if (statuses.every((s) => s === 'delivered')) return 'delivered';
    if (statuses.every((s) => s === 'delivered' || s === 'sent')) return 'sent';
    return 'accepted';
  }

  router.post('/api/sos', async ({ req, body }) => {
    const { user } = authenticate(req);
    const key = cleanString(body.idempotencyKey, 100);
    if (!/^[\w-]{8,100}$/.test(key)) throw fieldError('idempotencyKey', 'bad-request', 'Missing idempotency key.');

    // Same activation retried (e.g. after a network error) → return the original event, never send twice.
    const existing = q.sosByKey.get(user.id, key);
    if (existing) return { event: publicSos(existing), duplicate: true };

    const contacts = q.contacts.all(user.id);
    if (contacts.length < MIN_TRUSTED_CONTACTS) {
      throw new HttpError(409, 'Add at least one trusted contact before using SOS.', { code: 'no-contacts' });
    }
    const last = q.sosLastSubmitted.get(user.id);
    const since = last ? (Date.now() - Date.parse(last.created_at)) / 1000 : Infinity;
    if (since < SOS_MIN_INTERVAL_SECONDS) {
      throw new HttpError(429, 'An SOS alert was just sent. Your contacts have been notified.', {
        code: 'sos-cooldown', retryAfter: Math.ceil(SOS_MIN_INTERVAL_SECONDS - since), details: { event: publicSos(last) },
      });
    }
    limit(`sos:${user.id}`, 10, 60 * MIN);

    const location = validateLocation(body.location);
    const message = buildSosMessage({ name: `${user.first_name} ${user.last_name}`, location, language: lang(body.language), appName: config.appName });
    const id = newId();
    const now = nowIso();
    q.insertSos.run(id, user.id, key, 'processing', 'pending', sms.configured ? 'sms' : 'none', message,
      location?.latitude ?? null, location?.longitude ?? null, location?.accuracy ?? null, now, now);
    log.warn(`[sos] event ${id} by ${user.id} → ${contacts.length} contact(s) via ${sms.provider}`);

    const results = await Promise.all(contacts.map(async (c) => {
      if (!sms.configured) return { c, status: 'not_sent', error: 'No SMS provider is configured on the server.' };
      try {
        const r = await sms.send({ to: c.contact_phone, body: message });
        return { c, status: r.status, providerMessageId: r.providerMessageId };
      } catch (e) {
        log.error(`[sos] SMS to contact ${c.id} failed: ${e.message}`);
        return { c, status: 'failed', error: e.message };
      }
    }));

    const done = nowIso();
    transaction(db, () => {
      for (const r of results) {
        q.insertNotification.run(newId(), id, r.c.id, r.c.contact_name, r.c.contact_phone, sms.provider,
          r.providerMessageId || null, r.status, r.error || null, done, done);
      }
      const notificationStatus = aggregate(results.map((r) => r.status));
      const status = notificationStatus === 'failed' || notificationStatus === 'not_configured' ? 'failed' : 'submitted';
      q.updateSos.run(status, notificationStatus, done, id);
    });
    return { status: 201, data: { event: publicSos(q.sosById.get(id, user.id)) } };
  });

  router.get('/api/sos', ({ req, url }) => {
    const { user } = authenticate(req);
    const n = Math.min(Math.max(Number.parseInt(url.searchParams.get('limit'), 10) || 10, 1), 50);
    return { events: q.sosRecent.all(user.id, n).map(publicSos) };
  });

  router.get('/api/sos/:id', ({ req, params }) => {
    const { user } = authenticate(req);
    const e = q.sosById.get(params.id, user.id);
    if (!e) throw new HttpError(404, 'SOS event not found.', { code: 'not-found' });
    return { event: publicSos(e) };
  });

  /* ── Twilio delivery receipts ────────────────────────────────────────── */

  router.post('/api/webhooks/twilio/status', ({ req, body }) => {
    if (sms.provider !== 'twilio' || !config.publicUrl) throw new HttpError(404, 'Not found.');
    const url = `${config.publicUrl}${new URL(req.url, 'http://x').pathname}`;
    if (!isValidTwilioSignature({ authToken: config.sms.authToken, url, params: body, signature: req.headers['x-twilio-signature'] })) {
      throw new HttpError(403, 'Invalid signature.');
    }
    const n = q.notificationByMessageId.get(String(body.MessageSid || ''));
    if (n) {
      const status = mapTwilioStatus(String(body.MessageStatus || ''));
      const error = status === 'failed' ? `Twilio ${body.ErrorCode || ''} ${body.MessageStatus}`.trim() : null;
      const now = nowIso();
      q.setNotificationStatus.run(status, error, now, n.id);
      q.updateSosNotification.run(aggregate(q.notifications.all(n.event_id).map((x) => x.status)), now, n.event_id);
    }
    return { status: 204 };
  });

  /* ── request handler ─────────────────────────────────────────────────── */

  const purge = setInterval(() => q.purgeSessions.run(nowIso()), 60 * MIN);
  purge.unref?.();

  async function handle(req, res) {
    setSecurityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        if (applyCors(req, res, config.corsOrigins)) return;
        const route = router.match(req.method, url.pathname);
        if (!route) throw new HttpError(404, 'Not found.', { code: 'not-found' });
        if (route.methodNotAllowed) throw new HttpError(405, 'Method not allowed.', { code: 'bad-request' });
        const { body } = ['POST', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req) : { body: {} };
        const out = await route.handler({ req, res, url, body, params: route.params, ip: clientIp(req, config.trustProxy) });
        if (out && typeof out.status === 'number' && ('data' in out || out.status === 204)) return sendJson(res, out.status, out.data);
        return sendJson(res, 200, out);
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && config.serveWeb && serveStatic(req, res, config.webDist)) return;
      throw new HttpError(404, 'Not found.', { code: 'not-found' });
    } catch (err) {
      sendError(res, err, log);
    }
  }

  handle.close = () => {
    clearInterval(purge);
    limiter.stop();
  };
  handle.limiter = limiter;
  return handle;
}
