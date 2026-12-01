/**
 * Service registry — each app calls configureServices() once at startup with its
 * runtime config and a platform storage adapter (localStorage on web, AsyncStorage on mobile).
 * Services read their dependencies from here instead of importing platform code.
 */
import { createAppConfig } from '../../config/appConfig.js';
import { createLocalDb } from '../storage/localDb.js';
import { createMemoryAdapter } from '../storage/adapters.js';

const state = {
  config: createAppConfig({}),
  db: createLocalDb(createMemoryAdapter()),
  platform: 'unknown',
};

export function configureServices({ config, storage, platform } = {}) {
  if (config) state.config = config;
  if (storage) state.db = createLocalDb(storage, { namespace: state.config.data.storageNamespace });
  if (platform) state.platform = platform;
}

export const getConfig = () => state.config;
export const getDb = () => state.db;
export const getPlatform = () => state.platform;

/** Session token for backend calls (set by authService). */
let authToken = null;
export const setAuthToken = (t) => { authToken = t; };
export const getAuthToken = () => authToken;

/** Called when the API rejects the session token (expired, revoked). Set by the auth store. */
let unauthorizedHandler = null;
export const setUnauthorizedHandler = (fn) => { unauthorizedHandler = fn; };
export const notifyUnauthorized = () => { unauthorizedHandler?.(); };
