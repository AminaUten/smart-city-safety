#!/usr/bin/env node
/**
 * Regenerates the bundled demo datasets from OpenStreetMap:
 *   packages/shared/data/places.json   — real Astana places with real coordinates
 *   packages/shared/data/streets.json  — major Astana streets (for search by street)
 *
 * Usage (from the repo root):  npm run data:fetch
 *                              npm run data:fetch -- --only=streets      (landmarks | safety | streets)
 *
 * Sources:
 *   - Overpass API (safety points: police, hospitals, 24/7 pharmacies & shops, stations)
 *   - Nominatim (landmarks and streets by name)
 * Data © OpenStreetMap contributors, ODbL 1.0 — attribution is shown in both apps.
 *
 * Be polite to the public servers: this script waits between requests and retries
 * with exponential backoff. Run it rarely; the output is committed to the repo.
 *
 * To add a landmark: append to LANDMARKS below and re-run, or edit places.json by hand.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(here, '../data');
const UA = 'JaryqSmartCitySafety/0.1 (hackathon data generator)';
const BBOX = { south: 50.98, west: 71.2, north: 51.32, east: 71.75 };
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(urlOrFn, opts = {}, attempts = 6) {
  let wait = 4000;
  for (let i = 0; i < attempts; i++) {
    const url = typeof urlOrFn === 'function' ? urlOrFn(i) : urlOrFn;
    try {
      const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(90000) });
      const text = await res.text();
      if (res.ok && (text.startsWith('{') || text.startsWith('['))) return JSON.parse(text);
      console.warn(`  ${res.status} from ${new URL(url).host}, retrying in ${wait / 1000}s`);
    } catch (e) {
      console.warn(`  ${e.name} from ${new URL(url).host}, retrying in ${wait / 1000}s`);
    }
    await sleep(wait);
    wait = Math.min(wait * 2, 60000);
  }
  throw new Error(`Failed after ${attempts} attempts`);
}

async function overpass(selector) {
  const b = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
  const q = `[out:json][timeout:60];(${selector.replaceAll('{{bbox}}', b)});out center tags;`;
  const body = new URLSearchParams({ data: q }).toString();
  const data = await fetchWithRetry((i) => OVERPASS[i % OVERPASS.length], {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return data.elements || [];
}

async function nominatim(params) {
  const qs = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    namedetails: '1',
    'accept-language': 'en',
    viewbox: `${BBOX.west},${BBOX.north},${BBOX.east},${BBOX.south}`,
    bounded: '1',
    ...params,
  });
  await sleep(1100); // Nominatim policy: max 1 request / second
  return fetchWithRetry(`https://nominatim.openstreetmap.org/search?${qs}`);
}

const SAFETY_QUERIES = [
  { category: 'police', selector: 'nwr["amenity"="police"]({{bbox}});', limit: 60 },
  { category: 'medical', selector: 'nwr["amenity"="hospital"]["name"]({{bbox}});', limit: 50 },
  { category: 'pharmacy', selector: 'nwr["amenity"="pharmacy"]["opening_hours"="24/7"]({{bbox}});', limit: 50 },
  // Split into small queries — one big regex query regularly times out on the public servers.
  { category: 'open24', selector: 'nwr["amenity"="fuel"]["opening_hours"="24/7"]({{bbox}});', limit: 25 },
  { category: 'open24', selector: 'nwr["amenity"="cafe"]["opening_hours"="24/7"]["name"]({{bbox}});', limit: 20 },
  { category: 'open24', selector: 'nwr["amenity"="fast_food"]["opening_hours"="24/7"]["name"]({{bbox}});', limit: 20 },
  { category: 'open24', selector: 'nwr["shop"="convenience"]["opening_hours"="24/7"]["name"]({{bbox}});', limit: 20 },
  { category: 'open24', selector: 'nwr["shop"="supermarket"]["opening_hours"="24/7"]["name"]({{bbox}});', limit: 15 },
  { category: 'transport', selector: 'nwr["railway"="station"]["name"]({{bbox}});nwr["amenity"="bus_station"]["name"]({{bbox}});', limit: 25 },
];

/** Real landmarks, looked up by name. `match` filters the Nominatim result. */
const LANDMARKS = [
  { id: 'baiterek', q: ['Bayterek monument', 'Байтерек'], category: 'landmark', match: (r) => r.category !== 'railway' && r.category !== 'highway' },
  { id: 'khan-shatyr', q: 'Khan Shatyr', category: 'shopping' },
  { id: 'palace-of-peace', q: 'Palace of Peace and Reconciliation', category: 'landmark' },
  { id: 'ak-orda', q: 'Ak Orda Presidential Palace', category: 'landmark' },
  { id: 'astana-opera', q: 'Astana Opera', category: 'landmark' },
  { id: 'hazrat-sultan', q: 'Hazrat Sultan Mosque', category: 'landmark' },
  { id: 'national-museum', q: 'National Museum of the Republic of Kazakhstan', category: 'landmark' },
  { id: 'nur-alem', q: 'Nur Alem', category: 'landmark', aliases: ['Nur Alem', 'Expo 2017 sphere'] },
  { id: 'astana-arena', q: 'Astana Arena', category: 'landmark' },
  { id: 'mega-silk-way', q: 'Mega Silk Way', category: 'shopping' },
  { id: 'keruen', q: 'Keruen', category: 'shopping', match: (r) => r.type === 'mall' || r.category === 'shop' },
  { id: 'central-park', q: ['Центральный парк культуры и отдыха', 'Central Park of Culture and Leisure'], category: 'park', match: (r) => r.category === 'leisure' },
  { id: 'presidential-park', q: 'Presidential Park', category: 'park' },
  { id: 'lovers-park', q: "Lovers' Park", category: 'park' },
  { id: 'nurly-zhol', q: 'Nurly Zhol railway station', category: 'transport' },
  { id: 'astana-1', q: 'Astana-1 railway station', category: 'transport' },
  { id: 'airport', q: 'Nursultan Nazarbayev International Airport', category: 'transport' },
  { id: 'nazarbayev-university', q: 'Nazarbayev University', category: 'education' },
  { id: 'kazakh-eli', q: ['Kazakh Eli', 'Қазақ Елі'], category: 'landmark' },
  { id: 'barys-arena', q: 'Barys Arena', category: 'landmark' },
  { id: 'botanical-garden', q: 'Botanical Garden Astana', category: 'park' },
  { id: 'abu-dhabi-plaza', q: 'Abu Dhabi Plaza', category: 'shopping' },
  { id: 'atameken', q: 'Atameken', category: 'park' },
  { id: 'eurasian-national-university', q: ['Eurasian National University', 'Евразийский национальный университет'], category: 'education' },
  { id: 'expo', q: ['Expo Astana', 'EXPO'], category: 'landmark', match: (r) => r.type === 'exhibition_centre' || r.type === 'quarter', aliases: ['EXPO 2017', 'ЭКСПО', 'Expo area'] },
  { id: 'asia-park', q: 'Asia Park', category: 'shopping', match: (r) => r.type === 'mall' },
  { id: 'triathlon-park', q: 'Triathlon Park', category: 'park', match: (r) => r.category === 'leisure' },
  { id: 'nurzhol-boulevard', q: 'Nurzhol Boulevard', category: 'landmark', aliases: ['Нуржол бульвар', 'Нұржол бульвары'] },
  { id: 'mangilik-el-avenue', q: 'Mangilik El Avenue', category: 'street', match: (r) => r.category === 'highway', aliases: ['Мәңгілік Ел даңғылы', 'проспект Мангилик Ел'] },
];

/** [English name, Russian name] — the Russian name is tried when the English one is not in OSM. */
const STREETS = [
  ['Kabanbay Batyr Avenue', 'проспект Кабанбай батыра'], ['Turan Avenue', 'проспект Туран'], ['Mangilik El Avenue', 'проспект Мангилик Ел'],
  ['Respublika Avenue', 'проспект Республики'], ['Kenesary Street', 'улица Кенесары'], ['Dostyk Street', 'улица Достык'],
  ['Kunayev Street', 'улица Кунаева'], ['Abay Avenue', 'проспект Абая'], ['Saryarka Avenue', 'проспект Сарыарка'],
  ['Bogenbay Batyr Avenue', 'проспект Богенбай батыра'], ['Beibitshilik Street', 'улица Бейбитшилик'], ['Syganak Street', 'улица Сыганак'],
  ['Akmeshit Street', 'улица Акмешит'], ['Orynbor Street', 'улица Орынбор'], ['Tauelsizdik Avenue', 'проспект Тауелсиздик'],
  ['Kordai Street', 'улица Кордай'], ['Sauran Street', 'улица Сауран'], ['Pushkin Street', 'улица Пушкина'],
  ['Seifullin Street', 'улица Сейфуллина'], ['Imanov Street', 'улица Иманова'], ['Zheltoksan Street', 'улица Желтоксан'],
  ['Kosshygululy Street', 'улица Шаймердена Косшыгулулы'], ['Uly Dala Avenue', 'проспект Улы Дала'], ['Hussein bin Talal Street', 'улица Хусейн бен Талал'],
];

/** `--only=landmarks,safety,streets` refreshes just those sections and merges into the existing files. */
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = (section) => ONLY.length === 0 || ONLY.includes(section);

const pickName = (t) => t['name:en'] || t.name || t['name:ru'] || t['name:kk'];
const unique = (arr) => [...new Set(arr.filter(Boolean))];

function addressFromTags(t) {
  const street = t['addr:street'];
  const house = t['addr:housenumber'];
  if (street) return { street, houseNumber: house || null, address: `${street}${house ? ` ${house}` : ''}, Astana` };
  return { street: null, houseNumber: null, address: 'Astana, Kazakhstan' };
}

function fromOverpass(e, category) {
  const t = e.tags || {};
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  const name = pickName(t);
  if (!lat || !lon) return null;
  const addr = addressFromTags(t);
  return {
    id: `osm-${e.type}-${e.id}`,
    name: name || defaultName(category, t),
    aliases: unique([t.name, t['name:ru'], t['name:kk'], t['name:en'], t.brand, t.operator]),
    category,
    address: addr.address,
    street: addr.street,
    houseNumber: addr.houseNumber,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lon.toFixed(6)),
    openingHours: t.opening_hours || null,
    open24h: t.opening_hours === '24/7',
    phone: t.phone || t['contact:phone'] || null,
    website: t.website || t['contact:website'] || null,
    kind: t.amenity || t.shop || t.railway || null,
    source: 'osm',
    osm: { type: e.type, id: e.id },
  };
}

function defaultName(category, t) {
  if (category === 'police') return 'Police station';
  if (category === 'pharmacy') return '24/7 Pharmacy';
  if (category === 'transport') return t.amenity === 'bus_station' ? 'Bus station' : 'Railway station';
  return 'Unnamed place';
}

function fromNominatim(r, lm) {
  const a = r.address || {};
  const street = a.road || a.pedestrian || null;
  const nd = r.namedetails || {};
  return {
    id: `landmark-${lm.id}`,
    name: r.name || nd['name:en'] || [].concat(lm.q)[0],
    aliases: unique([...[].concat(lm.q), ...(lm.aliases || []), nd.name, nd['name:ru'], nd['name:kk'], nd['name:en'], nd['alt_name'], nd['old_name']]),
    category: lm.category,
    address: [street && `${street}${a.house_number ? ` ${a.house_number}` : ''}`, a.suburb || a.city_district, 'Astana'].filter(Boolean).join(', '),
    street,
    houseNumber: a.house_number || null,
    district: a.city_district || null,
    latitude: Number(Number(r.lat).toFixed(6)),
    longitude: Number(Number(r.lon).toFixed(6)),
    openingHours: null,
    open24h: false,
    phone: null,
    website: null,
    kind: r.type,
    source: 'osm',
    osm: { type: r.osm_type, id: r.osm_id },
  };
}

async function readExisting(file, key) {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA_DIR, file), 'utf8'))[key] || [];
  } catch {
    return [];
  }
}

async function fetchLandmarks(seen) {
  const out = [];
  for (const lm of LANDMARKS) {
    process.stdout.write(`landmark ${lm.id} … `);
    try {
      let r = null;
      for (const q of [].concat(lm.q)) {
        const results = await nominatim({ q, limit: '5' });
        r = results.find((x) => (lm.match ? lm.match(x) : true));
        if (r) break;
      }
      if (!r) { console.log('not found'); continue; }
      const p = fromNominatim(r, lm);
      seen.add(`${p.osm.type}-${p.osm.id}`);
      out.push(p);
      console.log(`${p.name} (${p.latitude}, ${p.longitude})`);
    } catch (e) {
      console.log(`failed: ${e.message}`);
    }
  }
  return out;
}

async function fetchSafety(seen, existing) {
  const out = [];
  const failed = new Set();
  for (const sq of SAFETY_QUERIES) {
    console.log(`overpass ${sq.category} …`);
    try {
      const els = await overpass(sq.selector);
      let n = 0;
      for (const e of els) {
        const key = `${e.type}-${e.id}`;
        if (seen.has(key)) continue;
        const p = fromOverpass(e, sq.category);
        if (!p) continue;
        seen.add(key);
        out.push(p);
        if (++n >= sq.limit) break;
      }
      console.log(`  +${n}`);
    } catch (e) {
      failed.add(sq.category);
      console.log(`  failed: ${e.message}`);
    }
    await sleep(3000);
  }
  // keep previously fetched places for categories that failed this time
  for (const p of existing) {
    if (failed.has(p.category) && !seen.has(`${p.osm.type}-${p.osm.id}`)) { seen.add(`${p.osm.type}-${p.osm.id}`); out.push(p); }
  }
  return out;
}

async function fetchStreets() {
  const streets = [];
  for (const [en, ru] of STREETS) {
    process.stdout.write(`street ${en} … `);
    try {
      let r = (await nominatim({ street: en, city: 'Astana', limit: '1' }))[0];
      if (!r) r = (await nominatim({ street: ru, city: 'Астана', limit: '1' }))[0];
      if (!r) { console.log('not found'); continue; }
      const nd = r.namedetails || {};
      const name = nd['name:en'] || en;
      streets.push({
        id: `street-${en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}`,
        name,
        aliases: unique([en, ru, nd.name, nd['name:ru'], nd['name:kk'], nd['name:en']]),
        category: 'street',
        address: `${name}, Astana`,
        street: name,
        latitude: Number(Number(r.lat).toFixed(6)),
        longitude: Number(Number(r.lon).toFixed(6)),
        source: 'osm',
        osm: { type: r.osm_type, id: r.osm_id },
      });
      console.log(r.name);
    } catch (e) {
      console.log(`failed: ${e.message}`);
    }
  }
  return streets;
}

async function main() {
  const existingPlaces = await readExisting('places.json', 'places');
  const existingStreets = await readExisting('streets.json', 'streets');
  const isLandmark = (p) => p.id.startsWith('landmark-');
  const seen = new Set();

  let landmarks = existingPlaces.filter(isLandmark);
  if (want('landmarks')) {
    const fresh = await fetchLandmarks(seen);
    const freshIds = new Set(fresh.map((p) => p.id));
    // keep landmarks that could not be refreshed this time
    const listed = new Set(LANDMARKS.map((l) => `landmark-${l.id}`));
    landmarks = [...fresh, ...landmarks.filter((p) => !freshIds.has(p.id) && listed.has(p.id))];
  }
  landmarks.forEach((p) => seen.add(`${p.osm.type}-${p.osm.id}`));

  let safety = existingPlaces.filter((p) => !isLandmark(p));
  if (want('safety')) safety = await fetchSafety(seen, safety);

  const streets = want('streets') ? await fetchStreets() : existingStreets;
  const places = [...landmarks, ...safety];

  const meta = {
    generatedAt: new Date().toISOString(),
    attribution: 'Data © OpenStreetMap contributors, ODbL 1.0',
    bbox: BBOX,
  };
  await fs.writeFile(path.join(DATA_DIR, 'places.json'), JSON.stringify({ meta, places }, null, 2) + '\n');
  await fs.writeFile(path.join(DATA_DIR, 'streets.json'), JSON.stringify({ meta, streets }, null, 2) + '\n');
  const counts = places.reduce((acc, p) => ((acc[p.category] = (acc[p.category] || 0) + 1), acc), {});
  console.log(`\nWrote ${places.length} places`, counts, `and ${streets.length} streets.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
