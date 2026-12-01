import { t, getLocale } from '../i18n/index.js';

const R = 6371008.8; // mean Earth radius, metres
const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in metres between two {latitude, longitude} points. */
export function distanceMeters(a, b) {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Project to a local planar frame (metres) around `origin` — accurate at city scale. */
function project(p, origin) {
  const x = toRad(p.longitude - origin.longitude) * R * Math.cos(toRad(origin.latitude));
  const y = toRad(p.latitude - origin.latitude) * R;
  return { x, y };
}

/** Shortest distance in metres from a point to a polyline given as [[lat, lng], ...]. */
export function distanceToPolylineMeters(point, line) {
  if (!line || line.length === 0) return Infinity;
  if (line.length === 1) return distanceMeters(point, { latitude: line[0][0], longitude: line[0][1] });
  const p = { x: 0, y: 0 };
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = project({ latitude: line[i][0], longitude: line[i][1] }, point);
    const b = project({ latitude: line[i + 1][0], longitude: line[i + 1][1] }, point);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + t * dx;
    const cy = a.y + t * dy;
    const d = Math.hypot(cx, cy);
    if (d < best) best = d;
  }
  return best;
}

export function isInsideBounds(point, bounds) {
  return (
    point &&
    point.latitude >= bounds.south &&
    point.latitude <= bounds.north &&
    point.longitude >= bounds.west &&
    point.longitude <= bounds.east
  );
}

/** Bounding box of a list of [lat, lng] pairs. */
export function boundsOfLine(line) {
  let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
  for (const [lat, lng] of line) {
    if (lat < south) south = lat;
    if (lat > north) north = lat;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
  }
  return { south, west, north, east };
}

/** Sort places by distance from a point and attach `distanceMeters`. */
export function sortByDistance(places, from) {
  return places
    .map((p) => ({ ...p, distanceMeters: distanceMeters(from, p) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export function formatDistance(meters) {
  if (meters == null || !Number.isFinite(meters)) return '—';
  if (meters < 1000) return t('time.m', { count: Math.max(10, Math.round(meters / 10) * 10) });
  const km = (meters / 1000).toLocaleString(getLocale(), { maximumFractionDigits: meters < 10000 ? 1 : 0 });
  return t('time.km', { count: km });
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return t('time.min', { count: mins });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? t('time.hMin', { h, m }) : t('time.h', { h });
}

export function walkingSecondsForDistance(meters, speedKmh = 4.8) {
  return meters / ((speedKmh * 1000) / 3600);
}

export function formatCoordinates(p) {
  return `${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`;
}
