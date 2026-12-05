/**
 * Guest demo — opened by the /guest link. No registration, no personal data.
 *
 * - Runs on the built-in browser backend, never on a real server, so guests cannot reach real accounts.
 * - Everything is kept in sessionStorage under its own namespace: it disappears when the tab is closed,
 *   and every new visit to /guest starts again from the same sample data.
 * - A sample account with two fictional trusted contacts is signed in before the first screen is shown.
 *   Contact numbers are from the +1 555-01xx range, reserved for fiction, so no real person can be texted.
 */
import { authStore, registerAccount, addTrustedContact, dismissWelcome, getLanguage, t } from '@jaryq/shared';

const FLAG = 'lumiere.guest';
export const GUEST_NAMESPACE = 'lumiere-guest';

const base = () => import.meta.env.BASE_URL || '/';

function session() {
  try { return window.sessionStorage; } catch { return null; }
}

function clearGuestData() {
  const store = session();
  if (!store) return;
  try {
    for (const key of Object.keys(store)) if (key.startsWith(`${GUEST_NAMESPACE}:`)) store.removeItem(key);
  } catch { /* storage blocked: nothing was kept */ }
}

/**
 * Called once before start-up. True when this tab is in guest mode: it was opened at /guest now
 * (fresh sample data, address bar set back to the map), or earlier in this tab and then reloaded.
 */
export function resolveGuestMode() {
  const path = window.location.pathname.replace(/\/+$/, '');
  const entering = path === `${base()}guest`;
  const store = session();
  if (entering) {
    clearGuestData();
    try { store?.setItem(FLAG, '1'); } catch { /* still a guest for this page view */ }
    window.history.replaceState(null, '', base() + window.location.search + window.location.hash);
    return true;
  }
  try { return store?.getItem(FLAG) === '1'; } catch { return false; }
}

/** Leave guest mode (sample data is dropped) and open the real sign-up or sign-in screen. */
export function exitGuest(to = 'register') {
  clearGuestData();
  try { session()?.removeItem(FLAG); } catch { /* ignore */ }
  window.location.assign(base() + to);
}

const random = (n) => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Sign in the sample guest account (runs before the first screen). */
export async function prepareGuest() {
  if (authStore.getState().status === 'signedIn') return;
  const lang = getLanguage();
  // Random one-time password: nobody needs it, the session is all the guest uses.
  const password = `Guest${random(8)}9`;
  await registerAccount({
    firstName: t('guest.firstName', undefined, lang),
    lastName: 'Lumière',
    // Each guest tab has its own storage, so one fixed address is enough. example.com is reserved for examples.
    email: 'guest@example.com',
    phone: '+12025550100',
    password,
    confirmPassword: password,
  });
  await addTrustedContact({ name: t('guest.contact1', undefined, lang), phone: '+12025550143', relationship: t('guest.relation1', undefined, lang) });
  await addTrustedContact({ name: t('guest.contact2', undefined, lang), phone: '+12025550178', relationship: t('guest.relation2', undefined, lang) });
  dismissWelcome();
}
