/**
 * The browser demo backend (VITE_BACKEND=browser) must behave like apps/api: same validation, same
 * error codes, hashed secrets, 1–2 trusted contacts, idempotent SOS, and never a fake "delivered".
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAppConfig, configureServices, createMemoryAdapter, getDb, authStore, contactsStore,
  registerAccount, signInWithPassword, signOut, requestPasswordReset, completePasswordReset,
  addTrustedContact, editTrustedContact, removeTrustedContact, updateProfile, changePassword, sosService, describeAuth,
} from '../index.js';

const FORM = {
  firstName: 'Aigerim', lastName: 'Sarsen', email: 'aigerim@example.kz', phone: '+77011234567',
  password: 'safeWalk2026', confirmPassword: 'safeWalk2026',
};

async function freshApp() {
  const config = createAppConfig({ VITE_BACKEND: 'browser' });
  configureServices({ config, storage: createMemoryAdapter(), platform: 'test' });
  authStore.setState({ status: 'signedOut', user: null, pending: null, justRegistered: false });
  contactsStore.setState({ status: 'idle', items: [], error: null });
}

async function signUp(form = FORM) {
  const { user } = await registerAccount(form);
  return user;
}

const expectCode = async (promise, code) => {
  await expect(promise).rejects.toMatchObject({ code });
};

beforeEach(freshApp);

describe('browser demo backend: accounts', () => {
  it('is labelled as a demo', () => {
    expect(describeAuth()).toMatchObject({ provider: 'browser', isDemo: true });
  });

  it('registers and signs in at once, with no email-code step', async () => {
    const res = await registerAccount(FORM);
    expect(res.pending).toBeUndefined();
    expect(res.user).toMatchObject({ firstName: 'Aigerim', lastName: 'Sarsen', email: FORM.email, phone: FORM.phone, emailVerified: true });
    expect(authStore.getState()).toMatchObject({ status: 'signedIn', justRegistered: true, pending: null });
  });

  it('signs in an account left unconfirmed by an older demo version', async () => {
    await signUp();
    const store = await getDb().getValue('browserBackend');
    store.users[0].verifiedAt = null;
    await getDb().setValue('browserBackend', store);
    await signOut();
    const user = await signInWithPassword(FORM.email, FORM.password);
    expect(user).toMatchObject({ email: FORM.email, emailVerified: true });
  });

  it('never stores the password or the session token in plain text', async () => {
    await signUp();
    const raw = JSON.stringify(await getDb().getValue('browserBackend'));
    expect(raw).not.toContain(FORM.password);
    const { token } = await getDb().getValue('session');
    expect(raw).not.toContain(token);
    expect(raw).toContain('pbkdf2$');
  });

  it('validates fields and rejects duplicates', async () => {
    await expectCode(registerAccount({ ...FORM, email: 'nope' }), 'invalid-email');
    await expectCode(registerAccount({ ...FORM, phone: '+7123' }), 'invalid-phone');
    await expectCode(registerAccount({ ...FORM, password: 'short1', confirmPassword: 'short1' }), 'weak-password');
    await expectCode(registerAccount({ ...FORM, confirmPassword: 'different1' }), 'password-mismatch');
    await signUp();
    await signOut();
    await expectCode(registerAccount({ ...FORM, phone: '+77017654321' }), 'email-taken');
    await expectCode(registerAccount({ ...FORM, email: 'other@example.kz' }), 'phone-taken');
  });

  it('rejects a wrong reset code and burns it after 5 attempts', async () => {
    await signUp();
    await signOut();
    const pending = await requestPasswordReset(FORM.email);
    const wrong = pending.devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) await expectCode(completePasswordReset(wrong, 'newSecret99'), 'invalid-code');
    await expectCode(completePasswordReset(wrong, 'newSecret99'), 'code-expired');
    await expectCode(completePasswordReset(pending.devCode, 'newSecret99'), 'code-expired');
  });

  it('logs in, rejects a wrong password, logs out and back in', async () => {
    await signUp();
    await signOut();
    expect(authStore.getState().status).toBe('signedOut');
    await expectCode(signInWithPassword(FORM.email, 'wrongPass1'), 'invalid-credentials');
    const user = await signInWithPassword(FORM.email.toUpperCase(), FORM.password);
    expect(user.email).toBe(FORM.email);
  });

  it('recovers a forgotten password with a code', async () => {
    await signUp();
    await signOut();
    const pending = await requestPasswordReset(FORM.email);
    await completePasswordReset(pending.devCode, 'newSecret99');
    await signOut();
    await expectCode(signInWithPassword(FORM.email, FORM.password), 'invalid-credentials');
    await signInWithPassword(FORM.email, 'newSecret99');
  });

  it('updates the profile and changes the password', async () => {
    await signUp();
    const user = await updateProfile({ firstName: 'Айгерим', lastName: 'Сарсен', phone: '+77019998877' });
    expect(user).toMatchObject({ name: 'Айгерим Сарсен', phone: '+77019998877' });
    await expectCode(changePassword('wrong-one1', 'another42x'), 'wrong-password');
    await changePassword(FORM.password, 'another42x');
    await signOut();
    await signInWithPassword(FORM.email, 'another42x');
  });
});

describe('browser demo backend: trusted contacts and SOS', () => {
  beforeEach(() => signUp());

  it('blocks SOS without trusted contacts', async () => {
    await expectCode(sosService.sendSos({ idempotencyKey: 'sos-test-0001', language: 'en' }), 'no-contacts');
  });

  it('keeps 1–2 validated contacts that can be edited and removed', async () => {
    await expectCode(addTrustedContact({ name: 'Mum', phone: FORM.phone }), 'own-phone');
    await expectCode(addTrustedContact({ name: 'Mum', phone: '+7701' }), 'invalid-phone');
    await addTrustedContact({ name: 'Mum', phone: '+77011112233', relationship: 'Mother' });
    await expectCode(addTrustedContact({ name: 'Dup', phone: '+77011112233' }), 'contact-duplicate');
    const two = await addTrustedContact({ name: 'Dana', phone: '+77012223344' });
    expect(two).toHaveLength(2);
    await expectCode(addTrustedContact({ name: 'Third', phone: '+77013334455' }), 'contacts-limit');
    const edited = await editTrustedContact(two[1].id, { name: 'Dana K.' });
    expect(edited[1]).toMatchObject({ name: 'Dana K.', phone: '+77012223344' });
    expect(await removeTrustedContact(two[0].id)).toHaveLength(1);
  });

  it('records an SOS honestly: nothing is claimed as sent, and retries never duplicate', async () => {
    await addTrustedContact({ name: 'Mum', phone: '+77011112233' });
    const { event } = await sosService.sendSos({ idempotencyKey: 'sos-test-0002', language: 'ru', location: { latitude: 51.128, longitude: 71.43, accuracy: 20 } });
    expect(event).toMatchObject({ status: 'failed', notificationStatus: 'not_configured' });
    expect(event.notifications).toEqual([expect.objectContaining({ contactName: 'Mum', status: 'not_sent' })]);
    expect(event.message).toContain('ЭКСТРЕННОЕ ОПОВЕЩЕНИЕ!');
    expect(event.message).toContain('Aigerim Sarsen');
    expect(event.message).toContain('maps.google.com/?q=51.128000,71.430000');
    const again = await sosService.sendSos({ idempotencyKey: 'sos-test-0002', language: 'ru' });
    expect(again.duplicate).toBe(true);
    expect(again.event.id).toBe(event.id);
    const { events } = await sosService.listSosEvents();
    expect(events).toHaveLength(1);
  });
});
