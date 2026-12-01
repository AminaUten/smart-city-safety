/**
 * Public transport data and journey options (OpenStreetMap snapshot in data/transit.json).
 *
 * What the open data supports (regenerate with `npm run data:transit`):
 *   - LRT: ordered stations per line → real station-to-station journeys with ESTIMATED times
 *   - Bus stops: real positions (1,000+). Very few list their bus numbers and OSM has no bus route
 *     relations for Astana, so Lumière does NOT invent bus connections. It shows the nearest real
 *     stops and links to an external transit planner instead.
 *
 * A real transit backend (e.g. OpenTripPlanner on a GTFS feed) can replace this:
 *   config.transit.provider = 'backend' → POST {apiBaseUrl}/routes/transit (see docs/BACKEND_INTEGRATION.md)
 */
import transit from '../data/transit.json';
import { getConfig } from './core/registry.js';
import { distanceMeters } from '../utils/geo.js';

export const transitMeta = transit.meta;

const busStops = transit.busStops.map((s) => ({ ...s, latitude: s.lat, longitude: s.lon, kind: 'bus' }));
const lrtStations = transit.lrtStations.map((s) => ({ ...s, latitude: s.lat, longitude: s.lon, kind: 'lrt' }));
const lrtById = new Map(lrtStations.map((s) => [s.id, s]));
const lrtLines = transit.lrtLines.filter((l) => l.stations.length > 1);

export const getBusStops = () => busStops;
export const getLrtStations = () => lrtStations;
export const getLrtLines = () => lrtLines;
export const hasLrt = () => lrtLines.length > 0;

/** Convert a stop into the shared Location model so cards, favorites and routes work with it. */
export function stopToPlace(stop) {
  return {
    id: stop.id,
    name: stop.name || (stop.kind === 'lrt' ? 'LRT' : stop.routes?.length ? `№ ${stop.routes.join(', ')}` : ''),
    aliases: [stop.nameLocal].filter(Boolean),
    category: stop.kind,
    address: '',
    latitude: stop.latitude,
    longitude: stop.longitude,
    routes: stop.routes || [],
    shelter: stop.shelter || false,
    openingHours: null,
    open24h: false,
    source: 'osm',
    isTransitStop: true,
  };
}

export function getStopById(id) {
  if (id?.startsWith('lrt-')) return lrtById.get(id) || null;
  if (id?.startsWith('bus-')) return busStops.find((s) => s.id === id) || null;
  return null;
}

/** Stops inside a bounding box (used to draw bus stops only for the visible area when zoomed in). */
export function busStopsInBounds(b, limit = 600) {
  const out = [];
  for (const s of busStops) {
    if (s.latitude >= b.south && s.latitude <= b.north && s.longitude >= b.west && s.longitude <= b.east) {
      out.push(s);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function nearestStops(point, { kind = 'bus', limit = 3, maxMeters = 800 } = {}) {
  const list = kind === 'lrt' ? lrtStations : busStops;
  return list
    .map((s) => ({ ...s, distanceMeters: distanceMeters(point, s) }))
    .filter((s) => s.distanceMeters <= maxMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

/** Documented Google Maps URL for public-transport directions (opens the app or website). */
export function externalTransitUrl(origin, destination) {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${destination.latitude},${destination.longitude}&travelmode=transit`;
}

export function externalWalkingUrl(destination, origin) {
  const o = origin ? `&origin=${origin.latitude},${origin.longitude}` : '';
  return `https://www.google.com/maps/dir/?api=1${o}&destination=${destination.latitude},${destination.longitude}&travelmode=walking`;
}

/** Geometry of an LRT line between two station indexes (station-to-station polyline). */
function lineGeometry(line, i, j) {
  return line.stations.slice(i, j + 1).map((id) => {
    const s = lrtById.get(id);
    return [s.latitude, s.longitude];
  });
}

/**
 * Candidate LRT journeys: walk → LRT → walk. Returns raw candidates with straight-line walking
 * estimates; the routing service replaces the walking legs with real pedestrian routes.
 */
export function findLrtCandidates(origin, destination) {
  const cfg = getConfig().transit;
  const near = (p) => lrtStations
    .map((s) => ({ s, d: distanceMeters(p, s) }))
    .filter((x) => x.d <= cfg.maxWalkToStationMeters)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  const starts = near(origin);
  const ends = near(destination);
  const candidates = [];
  for (const line of lrtLines) {
    for (const a of starts) {
      const i = line.stations.indexOf(a.s.id);
      if (i < 0) continue;
      for (const b of ends) {
        const j = line.stations.indexOf(b.s.id);
        if (j <= i) continue;
        const geometry = lineGeometry(line, i, j);
        let rideMeters = 0;
        for (let k = 0; k < geometry.length - 1; k++) {
          rideMeters += distanceMeters({ latitude: geometry[k][0], longitude: geometry[k][1] }, { latitude: geometry[k + 1][0], longitude: geometry[k + 1][1] });
        }
        const stops = j - i;
        const rideSeconds = rideMeters / (cfg.lrtSpeedKmh / 3.6) + stops * cfg.lrtDwellSeconds;
        const walkMeters = (a.d + b.d) * cfg.walkDetourFactor;
        const walkSeconds = walkMeters / (getConfig().routing.walkingSpeedKmh / 3.6);
        candidates.push({
          line, fromStop: a.s, toStop: b.s, stops, rideMeters, rideSeconds, geometry,
          waitSeconds: cfg.lrtWaitSeconds, walkMeters, walkSeconds,
          totalSeconds: walkSeconds + cfg.lrtWaitSeconds + rideSeconds,
        });
      }
    }
  }
  candidates.sort((x, y) => x.totalSeconds - y.totalSeconds);
  // keep distinct station pairs
  const seen = new Set();
  return candidates.filter((c) => {
    const k = `${c.fromStop.id}-${c.toStop.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 2);
}

/** Nearest real bus stops at both ends, for the "bus" suggestion card. */
export function busSuggestion(origin, destination) {
  const from = nearestStops(origin, { kind: 'bus', limit: 1, maxMeters: 700 })[0];
  const to = nearestStops(destination, { kind: 'bus', limit: 1, maxMeters: 700 })[0];
  if (!from || !to || from.id === to.id) return null;
  return { fromStop: from, toStop: to, externalUrl: externalTransitUrl(origin, destination) };
}
