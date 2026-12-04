/**
 * Deployed as static files only (Netlify, GitHub Pages…): /api answers with the site's HTML page.
 * The app must switch to the browser backend instead of showing that HTML as an error.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAppConfig, configureServices, createMemoryAdapter, getConfig, authStore,
  registerAccount, confirmEmailCode, signOut, signInWithPassword, describeAuth,
} from '../index.js';

const FORM = {
  firstName: 'Aigerim', lastName: 'Sarsen', email: 'aigerim@example.kz', phone: '+77011234567',
  password: 'safeWalk2026', confirmPassword: 'safeWalk2026',
};

afterEach(() => vi.unstubAllGlobals());

describe('static host without the Lumière API', () => {
  it('falls back to the browser backend for sign-up and sign-in', async () => {
    const fetch = vi.fn(async () => new Response('<!doctype html><html lang="en"><head></head></html>', {
      status: 404, headers: { 'Content-Type': 'text/html' },
    }));
    vi.stubGlobal('fetch', fetch);
    configureServices({ config: createAppConfig({ VITE_API_BASE_URL: '/api' }), storage: createMemoryAdapter(), platform: 'test' });
    authStore.setState({ status: 'signedOut', user: null, pending: null, justRegistered: false });
    expect(getConfig().backend).toBe('server');

    const pending = await registerAccount(FORM);
    expect(getConfig().backend).toBe('browser');
    expect(describeAuth().isDemo).toBe(true);
    const user = await confirmEmailCode(pending.devCode);
    expect(user.email).toBe(FORM.email);

    await signOut();
    const again = await signInWithPassword(FORM.email, FORM.password);
    expect(again.email).toBe(FORM.email);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
