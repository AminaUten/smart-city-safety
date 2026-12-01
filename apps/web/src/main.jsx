import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initializeApp } from '@jaryq/shared';
import App from './App.jsx';
import { createStorage, initLocation } from './services/platform.js';
import './styles/global.css';
import './styles/components.css';
import './styles/layout.css';
import './styles/map.css';
import './styles/features.css';
import './styles/account.css';

// Start shared services with web storage + Vite env vars (VITE_*), then render.
// Accounts and SOS use the Lumière API: same origin (/api) unless VITE_API_BASE_URL points elsewhere.
// The public demo build (`--mode demo`) never has a server, so it always uses the browser backend.
const overrides = {
  ...(import.meta.env.VITE_API_BASE_URL ? {} : { apiBaseUrl: '/api' }),
  ...(import.meta.env.MODE === 'demo' ? { backend: 'browser' } : {}),
};
initializeApp({ env: import.meta.env, storage: createStorage(), platform: 'web', overrides }).then(() => {
  initLocation();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
