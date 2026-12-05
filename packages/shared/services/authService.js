/**
 * Authentication — email + password accounts on the Lumière API (apps/api).
 *
 *   POST /auth/register            { firstName, lastName, email, phone, password, confirmPassword, language } → { verification }
 *   POST /auth/verify-email        { email, code }                → { token, user }
 *   POST /auth/resend-verification { email, language }            → { verification }
 *   POST /auth/login               { email, password, language }  → { token, user }  (403 email-unverified → { verification })
 *   POST /auth/password/forgot     { email, language }            → { reset }
 *   POST /auth/password/reset      { email, code, password }      → { token, user }
 *   POST /auth/logout · GET/PATCH/DELETE /me · POST /me/password
 *
 * Passwords are hashed on the server (scrypt). The device stores only the opaque session token.
 * There is no demo/offline sign-in: nothing here pretends to verify anything.
 */
import { getConfig, getDb, setAuthToken } from './core/registry.js';
import { apiRequest, ServiceError } from './core/http.js';
import { getLanguage } from '../i18n/index.js';
import { nowIso } from '../utils/time.js';

const SESSION = 'session';
const PENDING = 'pendingVerification';

let serverInfo = null;

export function describeAuth() {
  const { backend, apiBaseUrl } = getConfig();
  if (backend === 'browser') return { provider: 'browser', isDemo: true, configured: true };
  return { provider: 'backend', isDemo: false, configured: Boolean(apiBaseUrl) };
}

/** Which providers the server has configured (email: resend|console, sms: twilio|none). Cached. */
export async function getServerInfo({ refresh = false } = {}) {
  if (serverInfo && !refresh) return serverInfo;
  serverInfo = await apiRequest('/health', { auth: false, timeoutMs: 6000 });
  return serverInfo;
}

async function saveSession({ token, user }) {
  const session = { token, user, signedInAt: nowIso() };
  await getDb().setValue(SESSION, session);
  await getDb().setValue(PENDING, null);
  setAuthToken(token);
  return session;
}

/**
 * Remember a code the server emailed. `kind` is "verify" (new account) or "reset" (password recovery).
 * `resendAt` is an absolute timestamp so the cooldown survives page reloads.
 */
async function savePending(kind, info) {
  const pending = {
    kind,
    email: info.email,
    emailSent: Boolean(info.emailSent),
    devCode: info.devCode || null,
    resendAt: Date.now() + (info.resendAfter || 0) * 1000,
    expiresAt: info.expiresAt || null,
  };
  await getDb().setValue(PENDING, pending);
  return pending;
}

export const getPendingVerification = () => getDb().getValue(PENDING);
export const clearPendingVerification = () => getDb().setValue(PENDING, null);

export async function register(form) {
  const body = {
    firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone,
    password: form.password, confirmPassword: form.confirmPassword, language: getLanguage(),
  };
  const res = await apiRequest('/auth/register', { method: 'POST', body, auth: false });
  // Email confirmation switched off (demo, or REQUIRE_EMAIL_VERIFICATION=false): the account is ready at once.
  if (res?.token) return { session: await saveSession(res) };
  return { pending: await savePending('verify', res.verification) };
}

export async function verifyEmail(email, code) {
  const res = await apiRequest('/auth/verify-email', { method: 'POST', body: { email, code }, auth: false });
  return saveSession(res);
}

/** Resend the code for the pending verification or password reset. */
export async function resendCode() {
  const pending = await getPendingVerification();
  if (!pending) throw new ServiceError('Start again — the verification has expired.', { code: 'no-pending' });
  if (pending.kind === 'reset') return requestPasswordReset(pending.email);
  const res = await apiRequest('/auth/resend-verification', { method: 'POST', body: { email: pending.email, language: getLanguage() }, auth: false });
  return savePending('verify', res.verification);
}

/** Returns a session, or throws ServiceError `email-unverified` with `pending` set (a new code was emailed). */
export async function login(email, password) {
  try {
    const res = await apiRequest('/auth/login', { method: 'POST', body: { email, password, language: getLanguage() }, auth: false });
    return await saveSession(res);
  } catch (e) {
    if (e.code === 'email-unverified' && e.data?.verification) e.pending = await savePending('verify', e.data.verification);
    throw e;
  }
}

export async function requestPasswordReset(email) {
  const res = await apiRequest('/auth/password/forgot', { method: 'POST', body: { email, language: getLanguage() }, auth: false });
  return savePending('reset', res.reset);
}

export async function resetPassword(email, code, password) {
  const res = await apiRequest('/auth/password/reset', { method: 'POST', body: { email, code, password }, auth: false });
  return saveSession(res);
}

/** Session saved on this device (no network). */
export async function getSession() {
  const session = await getDb().getValue(SESSION);
  if (session?.token) setAuthToken(session.token);
  return session?.token ? session : null;
}

/**
 * Ask the server whether the saved session is still valid. Returns the fresh user, null if the
 * session ended (401), or throws on network errors (the app then keeps the cached session).
 */
export async function refreshSession() {
  const session = await getSession();
  if (!session) return null;
  try {
    const { user } = await apiRequest('/me');
    await getDb().setValue(SESSION, { ...session, user });
    return user;
  } catch (e) {
    if (e.status === 401) {
      await clearSession();
      return null;
    }
    throw e;
  }
}

export async function clearSession() {
  await getDb().setValue(SESSION, null);
  setAuthToken(null);
}

export async function signOut() {
  try { await apiRequest('/auth/logout', { method: 'POST' }); } catch { /* the local session is cleared anyway */ }
  await clearSession();
}

export async function updateProfile(patch) {
  const { user } = await apiRequest('/me', { method: 'PATCH', body: patch });
  const session = await getDb().getValue(SESSION);
  if (session) await getDb().setValue(SESSION, { ...session, user });
  return user;
}

export function changePassword(currentPassword, newPassword) {
  return apiRequest('/me/password', { method: 'POST', body: { currentPassword, newPassword } });
}

export async function deleteAccount(password) {
  await apiRequest('/me', { method: 'DELETE', body: { password } });
  await clearSession();
}
