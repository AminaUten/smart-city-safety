import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { authStore, initializeApp } from '@jaryq/shared';
import App from './App.jsx';
import { createStorage, initLocation } from './services/platform.js';
import { GUEST_NAMESPACE, exitGuest, prepareGuest, resolveGuestMode } from './services/guest.js';
import './styles/global.css';
import './styles/components.css';
import './styles/layout.css';
import './styles/map.css';
import './styles/features.css';
import './styles/account.css';

// Start shared services with web storage + Vite env vars (VITE_*), then render.
// Accounts and SOS use the Lumière API: same origin (/api) unless VITE_API_BASE_URL points elsewhere.
// The public demo build (`--mode demo`) has no server, so it uses the browser backend (unless VITE_BACKEND=server).
// The guest link (/guest) always uses the browser backend too, with its own temporary storage (services/guest.js).
const guest = resolveGuestMode();
const overrides = {
  ...(import.meta.env.VITE_API_BASE_URL ? {} : { apiBaseUrl: '/api' }),
  // A demo build uses the real API only when VITE_BACKEND=server is set on purpose (with VITE_API_BASE_URL).
  ...((import.meta.env.MODE === 'demo' && import.meta.env.VITE_BACKEND !== 'server') || guest ? { backend: 'browser' } : {}),
  ...(guest ? { guest: true, data: { storageNamespace: GUEST_NAMESPACE } } : {}),
};

const startGuest = async () => {
  try {
    await prepareGuest();
  } catch (e) {
    // Never strand a guest on an error screen: leave guest mode for the normal welcome screen.
    console.error('[guest] sample account could not be prepared:', e);
    exitGuest('');
  }
};

initializeApp({
  env: import.meta.env,
  storage: createStorage(guest ? 'session' : 'local'),
  platform: 'web',
  overrides,
  prepare: guest ? startGuest : undefined,
}).then(() => {
  initLocation();
  if (guest) {
    // Signing out of the guest demo leaves guest mode and opens the real sign-in screen.
    authStore.subscribe(() => { if (authStore.getState().status === 'signedOut') exitGuest('login'); });
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
