/**
 * Start-up for both apps:
 *
 *   await initializeApp({ env: import.meta.env, storage: createWebStorageAdapter(localStorage), platform: 'web' })
 *   await initializeApp({ env: process.env, storage: AsyncStorage, platform: 'ios' })
 */
import { createAppConfig } from './config/appConfig.js';
import { configureServices, getDb } from './services/core/registry.js';
import { getPlaces } from './services/locationsService.js';
import { appStore, hydratePreferences } from './stores/appStore.js';
import { hydrateAuth } from './stores/authStore.js';
import { hydrateUserData } from './stores/userDataStore.js';
import { hydrateAssistant } from './stores/assistantStore.js';

/**
 * `prepare` (optional) runs after the stores are loaded and before the app is marked ready — e.g. the web
 * guest demo signs in its sample account there, so the first screen the visitor sees is already the map.
 */
export async function initializeApp({ env = {}, storage, platform = 'unknown', overrides = {}, prepare } = {}) {
  const config = createAppConfig(env, overrides);
  configureServices({ config, storage, platform });
  try {
    const prefs = await getDb().getValue('preferences', null);
    hydratePreferences(prefs);
    await Promise.all([getPlaces(), hydrateAuth(), hydrateUserData(), hydrateAssistant()]);
    if (prepare) await prepare();
    appStore.setState({ ready: true, initError: null });
  } catch (e) {
    appStore.setState({ ready: true, initError: e.message || 'Failed to start the app.' });
  }
  return config;
}
