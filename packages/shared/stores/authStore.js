/**
 * Account state shared by web and mobile: session, pending email verification / password reset,
 * and the user's trusted contacts (needed before SOS can be used).
 */
import { createStore } from './createStore.js';
import * as auth from '../services/authService.js';
import * as contactsApi from '../services/contactsService.js';
import { setUnauthorizedHandler } from '../services/core/registry.js';
import { MAX_TRUSTED_CONTACTS, MIN_TRUSTED_CONTACTS } from '../constants/sos.js';

export const authStore = createStore({
  status: 'loading', // loading | signedOut | signedIn
  user: null,
  isDemo: false,
  /** Email code waiting to be entered: { kind: 'verify' | 'reset', email, emailSent, devCode, resendAt } */
  pending: null,
  /** True right after a new account was verified — the app shows the trusted-contacts setup. */
  justRegistered: false,
});

export const contactsStore = createStore({
  status: 'idle', // idle | loading | ready | error
  items: [],
  min: MIN_TRUSTED_CONTACTS,
  max: MAX_TRUSTED_CONTACTS,
  error: null,
});

function signedOutState() {
  authStore.setState({ status: 'signedOut', user: null, justRegistered: false });
  contactsStore.setState({ status: 'idle', items: [], error: null });
}

setUnauthorizedHandler(() => {
  if (authStore.getState().status !== 'signedIn') return;
  auth.clearSession().finally(signedOutState);
});

export async function hydrateAuth() {
  const [session, pending] = await Promise.all([auth.getSession(), auth.getPendingVerification()]);
  authStore.setState({ status: session?.user ? 'signedIn' : 'signedOut', user: session?.user || null, pending: pending || null });
  if (session?.user) {
    // Validate in the background: a revoked session signs out; being offline keeps the cached one.
    auth.refreshSession()
      .then((user) => {
        if (user) {
          authStore.setState({ user });
          loadContacts();
        } else {
          signedOutState();
        }
      })
      .catch(() => loadContacts());
  }
}

async function onSignedIn(session, { isNew = false } = {}) {
  authStore.setState({ status: 'signedIn', user: session.user, pending: null, justRegistered: isNew });
  await loadContacts().catch(() => {});
  return session.user;
}

/* ── sign-up, sign-in, recovery ───────────────────────────────────────── */

/**
 * Create an account. Returns `{ user }` when the account is ready at once (no email confirmation),
 * or `{ pending }` when a code was emailed and the verify screen comes next.
 */
export async function registerAccount(form) {
  const { session, pending } = await auth.register(form);
  if (session) return { user: await onSignedIn(session, { isNew: true }) };
  authStore.setState({ pending });
  return { pending };
}

export async function signInWithPassword(email, password) {
  try {
    return await onSignedIn(await auth.login(email, password));
  } catch (e) {
    if (e.pending) authStore.setState({ pending: e.pending });
    throw e;
  }
}

/** Confirm the emailed code for the pending email verification. */
export async function confirmEmailCode(code) {
  const { pending } = authStore.getState();
  if (!pending) throw Object.assign(new Error('No pending verification'), { code: 'no-pending' });
  return onSignedIn(await auth.verifyEmail(pending.email, code), { isNew: true });
}

export async function resendEmailCode() {
  const pending = await auth.resendCode();
  authStore.setState({ pending });
  return pending;
}

export async function cancelVerification() {
  await auth.clearPendingVerification();
  authStore.setState({ pending: null });
}

export async function requestPasswordReset(email) {
  const pending = await auth.requestPasswordReset(email);
  authStore.setState({ pending });
  return pending;
}

export async function completePasswordReset(code, password) {
  const { pending } = authStore.getState();
  if (!pending) throw Object.assign(new Error('No pending reset'), { code: 'no-pending' });
  return onSignedIn(await auth.resetPassword(pending.email, code, password));
}

export async function signOut() {
  await auth.signOut();
  signedOutState();
}

export function dismissWelcome() {
  authStore.setState({ justRegistered: false });
}

/* ── profile ──────────────────────────────────────────────────────────── */

export async function updateProfile(patch) {
  const user = await auth.updateProfile(patch);
  authStore.setState({ user });
  return user;
}

export const changePassword = (current, next) => auth.changePassword(current, next);

export async function deleteAccount(password) {
  await auth.deleteAccount(password);
  signedOutState();
}

/* ── trusted contacts ─────────────────────────────────────────────────── */

function applyContacts(res) {
  contactsStore.setState({ status: 'ready', items: res.contacts, min: res.min, max: res.max, error: null });
  return res.contacts;
}

export async function loadContacts() {
  if (authStore.getState().status !== 'signedIn') return [];
  contactsStore.setState((s) => ({ status: s.items.length ? s.status : 'loading', error: null }));
  try {
    return applyContacts(await contactsApi.listContacts());
  } catch (e) {
    contactsStore.setState({ status: 'error', error: e });
    throw e;
  }
}

export const addTrustedContact = async (contact) => applyContacts(await contactsApi.createContact(contact));
export const editTrustedContact = async (id, contact) => applyContacts(await contactsApi.updateContact(id, contact));
export const removeTrustedContact = async (id) => applyContacts(await contactsApi.deleteContact(id));
