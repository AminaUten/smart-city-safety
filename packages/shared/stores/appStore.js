/**
 * App-wide UI state shared by both platforms: current location, selected place,
 * theme, visible map layers and map camera requests.
 */
import { createStore } from './createStore.js';
import { getConfig, getDb } from '../services/core/registry.js';
import { getPlaceById, rememberPlace } from '../services/locationsService.js';
import { DEFAULT_VISIBLE_FILTERS, MAP_FILTERS } from '../constants/mapLayers.js';
import { setI18nLanguage, detectLanguage, t } from '../i18n/index.js';
import { isInsideBounds } from '../utils/geo.js';
import { isNightTime } from '../utils/time.js';

export const appStore = createStore({
  ready: false,
  initError: null,
  /** { latitude, longitude, label, isDemo, reason } */
  location: null,
  locationStatus: 'idle', // idle | locating | real | demo
  selectedPlace: null,
  themePreference: 'auto', // auto | light | night
  themeMode: 'light',
  language: 'en', // kk | ru | en
  visibleFilters: DEFAULT_VISIBLE_FILTERS,
  /** Camera request consumed by the map: { latitude, longitude, zoom, bounds?, nonce } */
  mapFocus: null,
  /** Include the current position in SOS alerts. Off until the user turns it on (Settings or the SOS screen). */
  sosShareLocation: false,
});

const resolveTheme = (pref) => (pref === 'auto' ? (isNightTime() ? 'night' : 'light') : pref);

async function persistPreferences() {
  const { themePreference, visibleFilters, language, sosShareLocation } = appStore.getState();
  await getDb().setValue('preferences', { themePreference, visibleFilters, language, sosShareLocation });
}

export function hydratePreferences(prefs) {
  const themePreference = prefs?.themePreference || 'auto';
  const configured = getConfig().defaultLanguage;
  const language = prefs?.language || (configured && configured !== 'auto' ? configured : detectLanguage());
  setI18nLanguage(language);
  const validIds = MAP_FILTERS.map((f) => f.id);
  const saved = Array.isArray(prefs?.visibleFilters) ? prefs.visibleFilters.filter((id) => validIds.includes(id)) : null;
  appStore.setState({
    themePreference,
    themeMode: resolveTheme(themePreference),
    language,
    visibleFilters: saved || DEFAULT_VISIBLE_FILTERS,
    sosShareLocation: prefs?.sosShareLocation === true,
  });
}

export function setSosShareLocation(on) {
  appStore.setState({ sosShareLocation: Boolean(on) });
  persistPreferences();
}

/** Switch the UI language (kk | ru | en). Every component using useT() re-renders. */
export function setLanguage(language) {
  setI18nLanguage(language);
  appStore.setState({ language });
  persistPreferences();
}

export function setThemePreference(pref) {
  appStore.setState({ themePreference: pref, themeMode: resolveTheme(pref) });
  persistPreferences();
}

/** Cycle auto → night → light → auto. */
export function cycleTheme() {
  const order = ['auto', 'night', 'light'];
  const cur = appStore.getState().themePreference;
  setThemePreference(order[(order.indexOf(cur) + 1) % order.length]);
}

export function toggleFilter(filterId) {
  const cur = appStore.getState().visibleFilters;
  appStore.setState({ visibleFilters: cur.includes(filterId) ? cur.filter((l) => l !== filterId) : [...cur, filterId] });
  persistPreferences();
}

export function showFilter(filterId) {
  const cur = appStore.getState().visibleFilters;
  if (!cur.includes(filterId)) {
    appStore.setState({ visibleFilters: [...cur, filterId] });
    persistPreferences();
  }
}

/**
 * Report the device position (or failure). Positions outside Astana are replaced
 * by the demo location, because the app only covers Astana.
 */
export function setDeviceLocation(coords, { error } = {}) {
  const { demoLocation, map } = getConfig();
  const demo = (reason) => ({ latitude: demoLocation.latitude, longitude: demoLocation.longitude, isDemo: true, reason });
  if (error || !coords) {
    appStore.setState({ location: demo(error || 'unavailable'), locationStatus: 'demo' });
    return appStore.getState().location;
  }
  if (!isInsideBounds(coords, map.bounds)) {
    appStore.setState({ location: demo('outside-astana'), locationStatus: 'demo' });
    return appStore.getState().location;
  }
  appStore.setState({
    location: { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, isDemo: false },
    locationStatus: 'real',
  });
  return appStore.getState().location;
}

export function setLocating() {
  appStore.setState({ locationStatus: 'locating' });
}

export function describeLocationReason(location) {
  if (!location?.isDemo) return null;
  return t(`location.reason.${location.reason || 'unavailable'}`);
}

/** Translated label for the current location (demo point or real position). */
export function locationLabel(location) {
  if (!location) return t('route.currentLocation');
  return location.isDemo ? t('location.demoLabel') : t('location.yourLocation');
}

export function focusMap(target) {
  appStore.setState({ mapFocus: { ...target, nonce: Date.now() + Math.random() } });
}

export async function selectPlace(placeOrId, { focus = true } = {}) {
  const place = typeof placeOrId === 'string' ? await getPlaceById(placeOrId) : placeOrId;
  if (!place) return null;
  if (place.source === 'nominatim') rememberPlace(place);
  appStore.setState({ selectedPlace: place });
  if (focus) focusMap({ latitude: place.latitude, longitude: place.longitude, zoom: 16 });
  return place;
}

export function clearSelectedPlace() {
  appStore.setState({ selectedPlace: null });
}
