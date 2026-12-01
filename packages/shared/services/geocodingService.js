/**
 * Geocoding / search service — restricted to Astana.
 *
 * Providers (config.geocoding.provider):
 *   demo      → bundled JSON dataset (places + streets), works offline
 *   nominatim → OpenStreetMap Nominatim, bounded to the Astana box
 *   hybrid    → both, merged; each result says where it came from
 *   backend   → GET {apiBaseUrl}/geocode?q=…
 *
 * Every result carries `resultSource`: "demo" (bundled sample data) or "live" (real geocoder),
 * so the UI can clearly distinguish demo results from real geocoding results.
 */
import { getConfig } from './core/registry.js';
import { fetchJson, apiRequest, isAbortError } from './core/http.js';
import { getPlaces, getStreets, getSearchableStops } from './locationsService.js';
import { matchScore, normalizeText } from '../utils/text.js';
import { distanceMeters } from '../utils/geo.js';

const cache = new Map();

export function describeGeocoder() {
  const p = getConfig().geocoding.provider;
  return {
    provider: p,
    labelKey: { demo: 'search.providerDemo', nominatim: 'search.providerNominatim', hybrid: 'search.providerHybrid', backend: 'search.providerBackend' }[p] || 'search.providerDemo',
    isLive: p !== 'demo',
  };
}

function scorePlace(query, place) {
  let best = matchScore(query, place.name);
  for (const a of place.aliases || []) best = Math.max(best, matchScore(query, a) - 2);
  const addrScore = Math.max(matchScore(query, place.address), matchScore(query, place.street || '')) - 10;
  return Math.max(best, addrScore);
}

/** Search the bundled dataset. */
export async function searchDemo(query, { limit = 8 } = {}) {
  const places = await getPlaces();
  const scored = [];
  for (const p of [...places, ...getStreets(), ...getSearchableStops()]) {
    const s = scorePlace(query, p);
    if (s > 0) scored.push({ ...p, score: s + (p.category === 'landmark' ? 3 : 0) - (p.category === 'bus' ? 4 : 0), resultSource: 'demo', provider: 'demo' });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { results: scored.slice(0, limit), total: scored.length };
}

const NOMINATIM_CATEGORY = {
  police: 'police', hospital: 'medical', clinic: 'medical', pharmacy: 'pharmacy', station: 'transport',
  bus_station: 'transport', park: 'park', mall: 'shopping', university: 'education', college: 'education',
  attraction: 'landmark', monument: 'landmark', museum: 'landmark', theatre: 'landmark', place_of_worship: 'landmark',
  residential: 'street', primary: 'street', secondary: 'street', tertiary: 'street', pedestrian: 'street', living_street: 'street',
};

function fromNominatim(r) {
  const a = r.address || {};
  const road = a.road || a.pedestrian || a.footway || null;
  const line1 = [road, a.house_number].filter(Boolean).join(' ');
  const district = a.suburb || a.city_district || a.neighbourhood;
  const isAddress = r.addresstype === 'building' || r.category === 'building' || r.category === 'place';
  return {
    id: `nominatim-${r.osm_type}-${r.osm_id}`,
    name: r.name || line1 || r.display_name.split(',')[0],
    aliases: [],
    category: NOMINATIM_CATEGORY[r.type] || (r.category === 'highway' ? 'street' : isAddress ? 'address' : 'address'),
    address: [line1, district, 'Astana'].filter(Boolean).join(', '),
    street: road,
    latitude: Number(r.lat),
    longitude: Number(r.lon),
    openingHours: r.extratags?.opening_hours || null,
    open24h: r.extratags?.opening_hours === '24/7',
    phone: r.extratags?.phone || null,
    website: r.extratags?.website || null,
    source: 'nominatim',
    resultSource: 'live',
    provider: 'nominatim',
  };
}

export async function searchNominatim(query, { limit = 8, signal } = {}) {
  const { geocoding, map } = getConfig();
  const b = map.bounds;
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
    limit: String(limit),
    countrycodes: 'kz',
    viewbox: `${b.west},${b.north},${b.east},${b.south}`,
    bounded: '1',
    'accept-language': 'en',
  });
  const data = await fetchJson(`${geocoding.nominatimUrl}/search?${params}`, { signal, timeoutMs: 9000 });
  return (data || []).map(fromNominatim);
}

function dedupe(results) {
  const out = [];
  for (const r of results) {
    const dup = out.find(
      (o) => normalizeText(o.name) === normalizeText(r.name) && distanceMeters(o, r) < 250,
    );
    if (!dup) out.push(r);
  }
  return out;
}

/**
 * Main entry point used by the shared useSearch hook.
 * @returns {Promise<{ query, results, count, provider, sources: {demo:number, live:number}, liveError: string|null }>}
 */
export async function searchLocations(query, { signal, limit } = {}) {
  const cfg = getConfig().geocoding;
  const max = limit || cfg.limit;
  const q = query.trim();
  const empty = { query: q, results: [], count: 0, provider: cfg.provider, sources: { demo: 0, live: 0 }, liveError: null };
  if (q.length < cfg.minQueryLength) return empty;

  const cacheKey = `${cfg.provider}:${normalizeText(q)}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  let demo = { results: [], total: 0 };
  let live = [];
  let liveError = null;

  if (cfg.provider === 'demo' || cfg.provider === 'hybrid') demo = await searchDemo(q, { limit: max });

  if (cfg.provider === 'nominatim' || cfg.provider === 'hybrid' || cfg.provider === 'backend') {
    try {
      live =
        cfg.provider === 'backend'
          ? ((await apiRequest(`/geocode?q=${encodeURIComponent(q)}`, { signal })).results || []).map((r) => ({ ...r, resultSource: 'live', provider: 'backend' }))
          : await searchNominatim(q, { limit: max, signal });
    } catch (e) {
      if (isAbortError(e)) throw e;
      liveError = cfg.provider === 'hybrid' ? 'search.liveUnavailable' : e.code ? `errors.${e.code}` : 'errors.generic';
    }
  }

  // Keep room for live results so the dataset never hides real geocoder matches.
  const liveSlots = Math.min(live.length, Math.ceil(max / 2));
  const results = dedupe([...demo.results.slice(0, max - liveSlots), ...live, ...demo.results.slice(max - liveSlots)]).slice(0, max);
  const out = {
    query: q,
    results,
    count: results.length,
    totalMatches: Math.max(results.length, demo.total + live.length),
    provider: cfg.provider,
    sources: {
      demo: results.filter((r) => r.resultSource === 'demo').length,
      live: results.filter((r) => r.resultSource === 'live').length,
    },
    liveError,
  };
  if (!liveError) cache.set(cacheKey, out);
  return out;
}

const reverseCache = new Map();

/**
 * Full address for a coordinate (OpenStreetMap Nominatim reverse geocoding).
 * Used by place cards when the dataset only knows "Astana". Returns null when unavailable
 * (demo-only geocoding, offline, or rate-limited) — the UI then shows what it has.
 */
export async function reverseGeocode(point, { signal } = {}) {
  const cfg = getConfig().geocoding;
  if (cfg.provider === 'demo') return null;
  const key = `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`;
  if (reverseCache.has(key)) return reverseCache.get(key);
  try {
    let address;
    if (cfg.provider === 'backend') {
      address = (await apiRequest(`/geocode/reverse?lat=${point.latitude}&lon=${point.longitude}`, { signal })).address || null;
    } else {
      const params = new URLSearchParams({ lat: point.latitude, lon: point.longitude, format: 'jsonv2', zoom: '18', addressdetails: '1', 'accept-language': 'en' });
      const r = await fetchJson(`${cfg.nominatimUrl}/reverse?${params}`, { signal, timeoutMs: 8000 });
      const a = r?.address || {};
      const line1 = [a.road || a.pedestrian || a.footway, a.house_number].filter(Boolean).join(' ');
      const district = a.city_district || a.suburb || a.neighbourhood;
      address = [line1, district, a.city || 'Astana'].filter(Boolean).join(', ') || null;
    }
    reverseCache.set(key, address);
    return address;
  } catch (e) {
    if (isAbortError(e)) throw e;
    return null;
  }
}
