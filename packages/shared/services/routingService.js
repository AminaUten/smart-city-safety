/**
 * Route planning — walking routes plus public-transport options.
 *
 * Walking providers (config.routing.provider):
 *   osrm             → OSRM foot profile (default: public FOSSGIS server, real pedestrian geometry, fair use)
 *   openrouteservice → ORS foot-walking with alternatives (needs an ORS key)
 *   backend          → POST {apiBaseUrl}/routes/walking
 *   demo             → straight-line ESTIMATE only, flagged isDemo, never shown as navigation
 *
 * Safety-oriented ranking (no route is ever called "safe"):
 *   - safe spots (24/7 places, police, hospitals, pharmacies) within safetyRadiusMeters of the line
 *   - share of the route on main streets/avenues (from OSRM step names)
 *   - penalty for routes much longer than the fastest one
 * Street-lighting data is not available yet; the UI says so.
 *
 * Public transport: walk → LRT → walk options from services/transitService.js (estimated times),
 * plus the nearest real bus stops with an external transit link (OSM has no Astana bus routes).
 */
import { getConfig } from './core/registry.js';
import { fetchJson, apiRequest, isAbortError } from './core/http.js';
import { getPlacesSync, getStreets } from './locationsService.js';
import { findLrtCandidates, busSuggestion } from './transitService.js';
import { SAFE_SPOT_CATEGORIES } from '../constants/categories.js';
import { distanceMeters, distanceToPolylineMeters, walkingSecondsForDistance } from '../utils/geo.js';
import { normalizeText } from '../utils/text.js';

export function describeRouter() {
  const p = getConfig().routing.provider;
  return {
    provider: p,
    isLive: p !== 'demo',
    labelKey: { osrm: 'route.providerOsrm', openrouteservice: 'route.providerOrs', backend: 'route.providerBackend', demo: 'route.providerDemo' }[p] || 'route.providerOsrm',
  };
}

const toLngLat = (p) => `${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`;

// ── Main-street detection (proxy for busy, lit, public streets) ─────────────
let mainStreetNames = null;
function isMainStreet(name) {
  if (!name) return false;
  if (!mainStreetNames) {
    mainStreetNames = new Set();
    for (const s of getStreets()) for (const n of [s.name, ...(s.aliases || [])]) if (n) mainStreetNames.add(normalizeText(n));
  }
  const n = normalizeText(name);
  if (/\b(avenue|prospekt|prospect|dangil|dangili|boulevard|bulvar|bulvari|shosse|highway)\b/.test(n)) return true;
  for (const m of mainStreetNames) if (m.length > 4 && (n.includes(m) || m.includes(n))) return true;
  return false;
}

function mainStreetShare(steps) {
  if (!steps?.length) return null;
  let total = 0;
  let main = 0;
  for (const s of steps) {
    total += s.distance;
    if (isMainStreet(s.name)) main += s.distance;
  }
  return total > 0 ? main / total : null;
}

// ── Walking providers ───────────────────────────────────────────────────────
async function osrmRoutes(origin, destination, { signal, alternatives = true }) {
  const { osrmUrl, maxAlternatives } = getConfig().routing;
  const url = `${osrmUrl.replace(/\/$/, '')}/route/v1/foot/${toLngLat(origin)};${toLngLat(destination)}?overview=full&geometries=geojson&alternatives=${alternatives ? maxAlternatives : 'false'}&steps=true`;
  const data = await fetchJson(url, { signal, timeoutMs: 15000 });
  if (data?.code !== 'Ok' || !data.routes?.length) throw new Error(data?.message || 'No walking route found');
  return data.routes.map((r, i) => ({
    id: `walk-${i}`,
    distanceMeters: r.distance,
    durationSeconds: r.duration,
    geometry: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    mainStreetShare: mainStreetShare(r.legs?.[0]?.steps?.map((s) => ({ name: s.name, distance: s.distance }))),
    provider: 'osrm',
    isDemo: false,
  }));
}

async function orsRoutes(origin, destination, { signal, alternatives = true }) {
  const { orsKey, maxAlternatives } = getConfig().routing;
  if (!orsKey) throw new Error('openrouteservice key missing');
  const data = await fetchJson('https://api.openrouteservice.org/v2/directions/foot-walking/geojson', {
    method: 'POST',
    signal,
    timeoutMs: 15000,
    headers: { Authorization: orsKey },
    body: {
      coordinates: [[origin.longitude, origin.latitude], [destination.longitude, destination.latitude]],
      ...(alternatives ? { alternative_routes: { target_count: maxAlternatives, weight_factor: 1.6, share_factor: 0.6 } } : {}),
    },
  });
  return (data.features || []).map((f, i) => ({
    id: `walk-${i}`,
    distanceMeters: f.properties.summary.distance,
    durationSeconds: f.properties.summary.duration,
    geometry: f.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    mainStreetShare: mainStreetShare((f.properties.segments?.[0]?.steps || []).map((s) => ({ name: s.name, distance: s.distance }))),
    provider: 'openrouteservice',
    isDemo: false,
  }));
}

async function backendRoutes(origin, destination, { signal }) {
  const data = await apiRequest('/routes/walking', { method: 'POST', body: { origin, destination }, signal });
  return (data.routes || []).map((r, i) => ({ id: r.id || `walk-${i}`, provider: 'backend', isDemo: false, ...r }));
}

function walkingProvider() {
  const { provider } = getConfig().routing;
  return provider === 'openrouteservice' ? orsRoutes : provider === 'backend' ? backendRoutes : osrmRoutes;
}

/** Straight line between the points. Explicitly an estimate, not a route. */
export function straightLineEstimate(origin, destination) {
  const d = distanceMeters(origin, destination);
  return {
    id: 'estimate',
    distanceMeters: d,
    durationSeconds: walkingSecondsForDistance(d, getConfig().routing.walkingSpeedKmh),
    geometry: [[origin.latitude, origin.longitude], [destination.latitude, destination.longitude]],
    provider: 'demo',
    isDemo: true,
  };
}

// ── Safety annotation ──────────────────────────────────────────────────────
function safeSpotsNear(lines, places) {
  const radius = getConfig().routing.safetyRadiusMeters;
  const safePlaces = places.filter((p) => SAFE_SPOT_CATEGORIES.includes(p.category));
  const near = safePlaces.filter((p) => lines.some((g) => distanceToPolylineMeters(p, g) <= radius));
  const byCategory = {};
  for (const p of near) byCategory[p.category] = (byCategory[p.category] || 0) + 1;
  return { safeSpots: near.length, byCategory, nearbyPlaceIds: near.map((p) => p.id), radiusMeters: radius };
}

/** Annotate walking routes with safety figures, a score, labels and badges. */
export function annotateRoutes(routes, places = getPlacesSync()) {
  const annotated = routes.map((r) => ({
    ...r,
    kind: r.isDemo ? 'estimate' : 'walk',
    legs: [{ type: 'walk', distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds, geometry: r.geometry, isEstimate: r.isDemo }],
    walkSeconds: r.durationSeconds,
    walkMeters: r.distanceMeters,
    rideSeconds: 0,
    waitSeconds: 0,
    transfers: 0,
    safety: r.isDemo ? { safeSpots: 0, byCategory: {}, nearbyPlaceIds: [], radiusMeters: getConfig().routing.safetyRadiusMeters } : { ...safeSpotsNear([r.geometry], places), mainStreetShare: r.mainStreetShare ?? null },
    badges: [],
  }));

  const real = annotated.filter((r) => !r.isDemo);
  if (real.length) {
    const fastest = Math.min(...real.map((r) => r.durationSeconds));
    for (const r of real) {
      const km = Math.max(0.3, r.distanceMeters / 1000);
      const detour = r.durationSeconds / fastest - 1;
      r.safetyScore = r.safety.safeSpots / km + 2 * (r.safety.mainStreetShare ?? 0) - 4 * Math.max(0, detour - 0.1);
    }
    const byFast = real.reduce((a, b) => (b.durationSeconds < a.durationSeconds ? b : a));
    const bySafe = real.reduce((a, b) => (b.safety.safeSpots > a.safety.safeSpots ? b : a));
    const byMain = real.reduce((a, b) => ((b.safety.mainStreetShare ?? 0) > (a.safety.mainStreetShare ?? 0) ? b : a));
    const best = real.reduce((a, b) => (b.safetyScore > a.safetyScore ? b : a));
    best.badges.push('recommended');
    byFast.badges.push('fastest');
    if (bySafe.safety.safeSpots > 0 && (bySafe !== byFast || real.length === 1)) bySafe.badges.push('safest');
    if ((byMain.safety.mainStreetShare ?? 0) >= 0.4 && real.length > 1) byMain.badges.push('mainStreets');
    // recommended first, then by score
    annotated.sort((a, b) => (b.safetyScore ?? -99) - (a.safetyScore ?? -99));
  }
  let alt = 0;
  for (const r of annotated) {
    if (r.isDemo) r.labelKey = { key: 'route.label.estimate' };
    else r.labelKey = alt++ === 0 ? { key: 'route.label.walk' } : { key: 'route.label.walkAlt', params: { n: alt - 1 } };
  }
  return annotated;
}

/**
 * Walking routes only (kept for compatibility and tests).
 * @returns {Promise<{ routes, provider, isDemo, noticeKey, error }>} error = { key, params } | null
 */
export async function getWalkingRoutes(origin, destination, { signal } = {}) {
  const { provider } = getConfig().routing;
  if (!origin || !destination) return { routes: [], provider, isDemo: false, noticeKey: null, error: { key: 'route.chooseEndpoints' } };
  if (distanceMeters(origin, destination) < 15) return { routes: [], provider, isDemo: false, noticeKey: null, error: { key: 'route.samePlace' } };

  if (provider === 'demo') {
    return { routes: annotateRoutes([straightLineEstimate(origin, destination)]), provider, isDemo: true, noticeKey: 'route.demoNotConfigured', error: null };
  }
  try {
    const routes = await walkingProvider()(origin, destination, { signal });
    return { routes: annotateRoutes(routes), provider, isDemo: false, noticeKey: null, error: null };
  } catch (e) {
    if (isAbortError(e)) throw e;
    return {
      routes: annotateRoutes([straightLineEstimate(origin, destination)]),
      provider,
      isDemo: true,
      noticeKey: 'route.estimateOnlyNotice',
      error: { key: 'route.unavailable', params: { reason: e.message } },
    };
  }
}

/** One real pedestrian leg (falls back to a labelled straight-line estimate). */
async function walkLeg(from, to, signal) {
  const d = distanceMeters(from, to);
  if (d < 40) return { type: 'walk', distanceMeters: d, durationSeconds: walkingSecondsForDistance(d), geometry: [[from.latitude, from.longitude], [to.latitude, to.longitude]], isEstimate: false };
  if (getConfig().routing.provider !== 'demo') {
    try {
      const [r] = await walkingProvider()(from, to, { signal, alternatives: false });
      return { type: 'walk', distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds, geometry: r.geometry, isEstimate: false, mainStreetShare: r.mainStreetShare };
    } catch (e) {
      if (isAbortError(e)) throw e;
    }
  }
  const est = straightLineEstimate(from, to);
  return { type: 'walk', distanceMeters: est.distanceMeters * getConfig().transit.walkDetourFactor, durationSeconds: est.durationSeconds * getConfig().transit.walkDetourFactor, geometry: est.geometry, isEstimate: true };
}

async function buildLrtOption(c, origin, destination, signal, places) {
  const [access, egress] = await Promise.all([walkLeg(origin, c.fromStop, signal), walkLeg(c.toStop, destination, signal)]);
  const ride = {
    type: 'ride', mode: 'lrt', line: c.line.ref || 'LRT', lineName: c.line.name,
    fromStop: { id: c.fromStop.id, name: c.fromStop.name, latitude: c.fromStop.latitude, longitude: c.fromStop.longitude },
    toStop: { id: c.toStop.id, name: c.toStop.name, latitude: c.toStop.latitude, longitude: c.toStop.longitude },
    stops: c.stops, distanceMeters: c.rideMeters, durationSeconds: c.rideSeconds, waitSeconds: c.waitSeconds,
    geometry: c.geometry, isEstimate: true,
  };
  const walkSeconds = access.durationSeconds + egress.durationSeconds;
  const walkMeters = access.distanceMeters + egress.distanceMeters;
  return {
    id: `lrt-${c.fromStop.id}-${c.toStop.id}`,
    kind: 'transit',
    modes: ['walk', 'lrt'],
    labelKey: { key: 'route.label.transit', params: { mode: 'LRT', line: '' } },
    legs: [access, ride, egress],
    geometry: [...access.geometry, ...c.geometry, ...egress.geometry],
    distanceMeters: walkMeters + c.rideMeters,
    durationSeconds: walkSeconds + c.waitSeconds + c.rideSeconds,
    walkSeconds, walkMeters, rideSeconds: c.rideSeconds, waitSeconds: c.waitSeconds, transfers: 0,
    safety: safeSpotsNear([access.geometry, egress.geometry], places),
    provider: 'osm-lrt',
    isDemo: false,
    isEstimate: true,
    badges: [],
  };
}

/**
 * Full trip planning used by the route planner: walking options + public transport.
 * @returns {Promise<{ routes, busInfo, walkingSeconds, longWalk, provider, isDemo, noticeKey, error }>}
 */
export async function planTrip(origin, destination, { signal } = {}) {
  const places = getPlacesSync();
  const walking = await getWalkingRoutes(origin, destination, { signal });
  const cfg = getConfig().transit;
  if (!walking.routes.length) return { ...walking, busInfo: null, walkingSeconds: null, longWalk: false };

  const realWalks = walking.routes.filter((r) => !r.isDemo);
  const walkingSeconds = Math.min(...walking.routes.map((r) => r.durationSeconds));
  const longWalk = walkingSeconds > cfg.longWalkMinutes * 60;
  let transitOptions = [];
  let busInfo = null;

  if (cfg.enabled && walkingSeconds > cfg.minWalkMinutesForTransit * 60) {
    const candidates = findLrtCandidates(origin, destination);
    const built = await Promise.all(candidates.map((c) => buildLrtOption(c, origin, destination, signal, places)));
    // Only offer transit when it saves real time over walking.
    transitOptions = built.filter((o) => o.durationSeconds < walkingSeconds - 180);
    if (transitOptions.length) {
      const fastestTransit = transitOptions.reduce((a, b) => (b.durationSeconds < a.durationSeconds ? b : a));
      fastestTransit.badges.push('fastest');
      const leastWalk = transitOptions.reduce((a, b) => (b.walkSeconds < a.walkSeconds ? b : a));
      if (leastWalk !== fastestTransit) leastWalk.badges.push('lessWalking');
      for (const r of realWalks) r.badges = r.badges.filter((b) => b !== 'fastest' || r.durationSeconds <= fastestTransit.durationSeconds);
    }
    busInfo = busSuggestion(origin, destination);
  }

  let routes;
  if (longWalk && transitOptions.length) {
    transitOptions[0].badges.unshift('recommended');
    for (const r of walking.routes) r.badges = r.badges.filter((b) => b !== 'recommended');
    routes = [...transitOptions, ...walking.routes];
  } else {
    routes = [...walking.routes, ...transitOptions];
  }
  return { ...walking, routes, busInfo, walkingSeconds, longWalk };
}
