/**
 * Central application configuration — shared by web and mobile.
 *
 *  ┌─ What to change here ─────────────────────────────────────────────────────┐
 *  │ branding.*        app name, tagline, city                                 │
 *  │ map.*             default centre/zoom, bounds, tile provider              │
 *  │ geocoding.*       search provider (demo / nominatim / hybrid / backend)   │
 *  │ routing.*         walking-route provider (osrm / openrouteservice / ...)  │
 *  │ ai / auth / data  "demo"/"local" vs "backend" providers                   │
 *  │ features.*        switch whole features on or off                         │
 *  └───────────────────────────────────────────────────────────────────────────┘
 *
 * Every value can also be overridden with environment variables (see .env.example):
 *   web    → VITE_<NAME>          e.g. VITE_ROUTING_PROVIDER=demo
 *   mobile → EXPO_PUBLIC_<NAME>   e.g. EXPO_PUBLIC_ROUTING_PROVIDER=demo
 */

export const defaultConfig = {
  branding: {
    name: 'Lumière',
    version: '0.2.0',
    // Tagline and description are translated: see packages/shared/i18n/*.js (app.tagline, app.description)
    city: 'Astana',
    country: 'Kazakhstan',
  },

  /** Default UI language: 'auto' (device/browser), 'kk', 'ru' or 'en'. Users change it in Profile → Language. */
  defaultLanguage: 'auto',

  /** "demo" = everything runs locally. "production" = providers default to "backend". */
  mode: 'demo',
  apiBaseUrl: '',
  /**
   * Where accounts, trusted contacts and SOS are handled:
   *   "server"  → the Lumière API (apps/api) at apiBaseUrl — real email codes and SMS when configured;
   *   "browser" → the built-in demo backend for a public link with no server: data stays in the visitor's
   *               browser, codes are shown on screen, no SMS is sent (the app says so).
   */
  backend: 'server',

  map: {
    provider: 'osm', // osm | maptiler | carto-voyager | carto-light (see constants/mapProviders.js)
    maptilerKey: '',
    /** Mobile only: "native" uses Apple Maps / Google Maps; "tiles" overlays the web tile provider (use with MapTiler or your own tiles). */
    mobileRenderer: 'native',
    center: { latitude: 51.1282, longitude: 71.4306 }, // Baiterek, city centre
    zoom: 13,
    minZoom: 10,
    maxZoom: 19,
    /** Search, routing and "current location" are limited to this box around Astana. */
    bounds: { south: 50.98, west: 71.2, north: 51.32, east: 71.75 },
  },

  geocoding: {
    provider: 'hybrid', // demo | nominatim | hybrid | backend
    nominatimUrl: 'https://nominatim.openstreetmap.org',
    minQueryLength: 2,
    debounceMs: 300,
    limit: 8,
  },

  routing: {
    provider: 'osrm', // osrm | openrouteservice | backend | demo
    osrmUrl: 'https://routing.openstreetmap.de/routed-foot',
    orsKey: '',
    walkingSpeedKmh: 4.8,
    maxAlternatives: 3,
    /** A safe spot within this many metres of a route counts towards its "safe spots" figure. */
    safetyRadiusMeters: 120,
  },

  transit: {
    enabled: true,
    provider: 'osm', // osm (LRT from OpenStreetMap + nearest bus stops) | backend
    maxWalkToStationMeters: 1500,
    lrtSpeedKmh: 35,
    lrtDwellSeconds: 30,
    lrtWaitSeconds: 420, // assumed average wait — no live schedules
    walkDetourFactor: 1.25,
    minWalkMinutesForTransit: 15,
    longWalkMinutes: 30, // above this, transit options are listed first
  },

  ai: {
    provider: 'demo', // demo | backend
    typingDelayMs: 550,
  },

  /**
   * Accounts always use the Lumière API (apps/api): email + password, email verification codes,
   * trusted contacts and SOS. The web app reaches it at /api (Vite proxy in development, same origin
   * in production); the mobile app needs EXPO_PUBLIC_API_BASE_URL.
   */
  auth: {
    provider: 'backend',
    countryCode: '+7',
    defaultPhoneCountry: 'KZ',
  },

  data: {
    provider: 'local', // local | backend
    storageNamespace: 'lumiere',
  },

  features: {
    authentication: true,
    ai: true,
    reviews: true,
    notes: true,
    nightTheme: true,
  },

  /** Used when the real location is unavailable or outside Astana. */
  demoLocation: {
    latitude: 51.1305,
    longitude: 71.4247,
    label: 'Demo location · near Baiterek', // shown translated via location.demoLabel
  },

  attribution: 'Data © OpenStreetMap contributors (ODbL)',
};

const ENV_KEYS = {
  APP_MODE: ['mode'],
  API_BASE_URL: ['apiBaseUrl'],
  BACKEND: ['backend'],
  APP_NAME: ['branding', 'name'],
  MAP_PROVIDER: ['map', 'provider'],
  MAPTILER_KEY: ['map', 'maptilerKey'],
  MOBILE_MAP_RENDERER: ['map', 'mobileRenderer'],
  GEOCODING_PROVIDER: ['geocoding', 'provider'],
  ROUTING_PROVIDER: ['routing', 'provider'],
  OSRM_URL: ['routing', 'osrmUrl'],
  ORS_KEY: ['routing', 'orsKey'],
  AI_PROVIDER: ['ai', 'provider'],
  DATA_PROVIDER: ['data', 'provider'],
};

function readEnv(env, key) {
  const v = env[`VITE_${key}`] ?? env[`EXPO_PUBLIC_${key}`] ?? env[key];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

function isObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    out[k] = isObject(v) && isObject(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

/**
 * Build the runtime config: defaults ← environment variables ← explicit overrides.
 * In "production" mode, providers that were not set explicitly switch to "backend".
 */
export function createAppConfig(env = {}, overrides = {}) {
  // Deep copy so env overrides never mutate the shared defaults.
  let config = JSON.parse(JSON.stringify(defaultConfig));
  const explicit = new Set();
  for (const [key, path] of Object.entries(ENV_KEYS)) {
    const value = readEnv(env, key);
    if (value === undefined) continue;
    explicit.add(path.join('.'));
    let target = config;
    for (let i = 0; i < path.length - 1; i++) target = target[path[i]];
    target[path[path.length - 1]] = value;
  }
  config = deepMerge(config, overrides);

  if (config.mode === 'production') {
    for (const p of ['geocoding.provider', 'routing.provider', 'ai.provider', 'auth.provider', 'data.provider']) {
      if (explicit.has(p)) continue;
      const [section, field] = p.split('.');
      config[section][field] = 'backend';
    }
  }
  config.isDemo = config.mode !== 'production';
  return config;
}
