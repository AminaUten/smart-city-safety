/**
 * The web guest demo (/guest) signs in a sample account with two fictional contacts
 * (apps/web/src/services/guest.js). Its data must pass the same validation as a real sign-up.
 */
import { describe, expect, it } from 'vitest';
import {
  createAppConfig, configureServices, createMemoryAdapter, authStore, contactsStore,
  registerAccount, addTrustedContact, t,
} from '../index.js';

describe('guest demo sample data', () => {
  for (const lang of ['ru', 'kk', 'en']) {
    it(`is accepted in ${lang}`, async () => {
      configureServices({
        config: createAppConfig({ VITE_BACKEND: 'browser' }, { guest: true, data: { storageNamespace: 'lumiere-guest' } }),
        storage: createMemoryAdapter(),
        platform: 'test',
      });
      authStore.setState({ status: 'signedOut', user: null, pending: null, justRegistered: false });
      contactsStore.setState({ status: 'idle', items: [], error: null });
      const { user } = await registerAccount({
        firstName: t('guest.firstName', undefined, lang), lastName: 'Lumière', email: 'guest@example.com',
        phone: '+12025550100', password: 'Guest0a1b2c3d9', confirmPassword: 'Guest0a1b2c3d9',
      });
      expect(user.firstName).toBe(t('guest.firstName', undefined, lang));
      await addTrustedContact({ name: t('guest.contact1', undefined, lang), phone: '+12025550143', relationship: t('guest.relation1', undefined, lang) });
      const contacts = await addTrustedContact({ name: t('guest.contact2', undefined, lang), phone: '+12025550178', relationship: t('guest.relation2', undefined, lang) });
      expect(contacts).toHaveLength(2);
      expect(authStore.getState().status).toBe('signedIn');
    });
  }
});
