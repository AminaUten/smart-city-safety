/**
 * Raster tile providers. Select one with config.map.provider (or VITE_/EXPO_PUBLIC_MAP_PROVIDER).
 * `night` is used when the night theme is active.
 *
 * Add a provider by adding an entry with light/night URL templates and its attribution.
 * URL placeholders: {z} {x} {y}, {s} (subdomain), {r} (retina suffix), {key} (API key).
 */
export const MAP_PROVIDERS = {
  osm: {
    label: 'OpenStreetMap',
    light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    // No official dark style: the web app dims these tiles with a CSS filter in the night theme.
    night: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: '',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
    // Fine for demos and light traffic. For real traffic use a commercial provider:
    // https://operations.osmfoundation.org/policies/tiles/
  },
  // CARTO basemaps now render an "API KEY REQUIRED" watermark without a CARTO plan.
  'carto-voyager': {
    label: 'CARTO Voyager',
    light: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    night: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution: '© OpenStreetMap contributors © CARTO',
    maxZoom: 20,
  },
  'carto-light': {
    label: 'CARTO Positron',
    light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    night: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution: '© OpenStreetMap contributors © CARTO',
    maxZoom: 20,
  },
  maptiler: {
    label: 'MapTiler Streets',
    light: 'https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}{r}.png?key={key}',
    night: 'https://api.maptiler.com/maps/streets-v2-dark/{z}/{x}/{y}{r}.png?key={key}',
    subdomains: '',
    attribution: '© MapTiler © OpenStreetMap contributors',
    maxZoom: 20,
    requiresKey: true,
  },
};

/**
 * Resolve a provider + theme into a concrete tile URL template.
 * Web (Leaflet) understands {s} and {r}; mobile (react-native-maps UrlTile) does not, so
 * pass { expandForNative: true } to pin the subdomain and retina suffix.
 */
export function resolveTileLayer(mapConfig, mode = 'light', { expandForNative = false } = {}) {
  let provider = MAP_PROVIDERS[mapConfig.provider] || MAP_PROVIDERS.osm;
  let warning = null;
  if (provider.requiresKey && !mapConfig.maptilerKey) {
    warning = `Map provider "${mapConfig.provider}" needs an API key — falling back to OpenStreetMap.`;
    provider = MAP_PROVIDERS.osm;
  }
  let url = (mode === 'night' ? provider.night : provider.light).replace('{key}', mapConfig.maptilerKey || '');
  if (expandForNative) {
    url = url.replace('{s}', provider.subdomains ? provider.subdomains[0] : '').replace('{r}', '@2x');
  }
  return {
    url,
    subdomains: provider.subdomains,
    attribution: provider.attribution,
    maxZoom: provider.maxZoom,
    hasNightVariant: provider.night !== provider.light,
    warning,
  };
}
