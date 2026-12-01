/**
 * Route planner state. An endpoint is either { type: 'current' } (device / demo location)
 * or { type: 'place', place }.
 */
import { createStore } from './createStore.js';
import { appStore, focusMap, locationLabel } from './appStore.js';
import { planTrip } from '../services/routingService.js';
import { isAbortError } from '../services/core/http.js';
import { boundsOfLine } from '../utils/geo.js';

export const plannerStore = createStore({
  origin: { type: 'current' },
  destination: null,
  routes: [],
  selectedRouteId: null,
  status: 'idle', // idle | loading | ready | error
  error: null, // { key, params } — translate with t(error.key, error.params)
  noticeKey: null,
  busInfo: null, // nearest real bus stops + external transit link
  longWalk: false,
  walkingSeconds: null,
  isDemo: false,
  provider: null,
});

let controller = null;

export function resolveEndpoint(endpoint) {
  if (!endpoint) return null;
  if (endpoint.type === 'current') {
    const loc = appStore.getState().location;
    return loc ? { latitude: loc.latitude, longitude: loc.longitude, label: locationLabel(loc), isDemo: loc.isDemo } : null;
  }
  return { latitude: endpoint.place.latitude, longitude: endpoint.place.longitude, label: endpoint.place.name };
}

export function endpointLabel(endpoint) {
  if (!endpoint) return '';
  if (endpoint.type === 'current') return locationLabel(appStore.getState().location);
  return endpoint.place.name;
}

export async function planRoutes() {
  const { origin, destination } = plannerStore.getState();
  const from = resolveEndpoint(origin);
  const to = resolveEndpoint(destination);
  if (!from || !to) {
    plannerStore.setState({ routes: [], selectedRouteId: null, status: 'idle', error: null, noticeKey: null, busInfo: null });
    return;
  }
  controller?.abort();
  controller = new AbortController();
  plannerStore.setState({ status: 'loading', error: null, noticeKey: null, busInfo: null });
  try {
    const res = await planTrip(from, to, { signal: controller.signal });
    plannerStore.setState({
      routes: res.routes,
      selectedRouteId: res.routes[0]?.id || null,
      status: res.routes.length ? 'ready' : 'error',
      error: res.error,
      noticeKey: res.noticeKey,
      busInfo: res.busInfo,
      longWalk: res.longWalk,
      walkingSeconds: res.walkingSeconds,
      isDemo: res.isDemo,
      provider: res.provider,
    });
    const first = res.routes[0];
    if (first) focusMap({ bounds: boundsOfLine(first.geometry) });
  } catch (e) {
    if (isAbortError(e)) return;
    plannerStore.setState({ status: 'error', error: { key: 'route.unavailable', params: { reason: e.message } }, routes: [], selectedRouteId: null });
  }
}

export function setOrigin(endpoint) {
  plannerStore.setState({ origin: endpoint });
  return planRoutes();
}

export function setDestination(endpoint) {
  plannerStore.setState({ destination: endpoint });
  return planRoutes();
}

/** Shortcut used by "Route here" buttons and the assistant. */
export function routeToPlace(place) {
  const { origin } = plannerStore.getState();
  plannerStore.setState({ origin: origin || { type: 'current' }, destination: { type: 'place', place } });
  return planRoutes();
}

export function swapEndpoints() {
  const { origin, destination } = plannerStore.getState();
  plannerStore.setState({ origin: destination, destination: origin });
  return planRoutes();
}

export function selectRoute(id) {
  plannerStore.setState({ selectedRouteId: id });
  const r = plannerStore.getState().routes.find((x) => x.id === id);
  if (r) focusMap({ bounds: boundsOfLine(r.geometry) });
}

export function clearPlanner() {
  controller?.abort();
  plannerStore.setState({ origin: { type: 'current' }, destination: null, routes: [], selectedRouteId: null, status: 'idle', error: null, noticeKey: null, busInfo: null, longWalk: false, isDemo: false });
}
