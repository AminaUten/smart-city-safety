#!/usr/bin/env node
/**
 * Regenerates packages/shared/data/transit.json from OpenStreetMap:
 *   - every bus stop in Astana (position, name, and the bus numbers listed at the stop via `route_ref`)
 *   - LRT lines (route=light_rail relations): ordered stations and line geometry
 *   - any bus route relations that exist (ordered stops) — at the time of writing OSM has none for Astana
 *
 * Usage (repo root):  npm run data:transit
 * Data © OpenStreetMap contributors, ODbL 1.0.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../data/transit.json');
const UA = 'LumiereSmartCitySafety/0.1 (hackathon data generator)';
const BBOX = '50.98,71.20,51.32,71.75';
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query, attempts = 10) {
  let wait = 5000;
  for (let i = 0; i < attempts; i++) {
    const url = SERVERS[i % SERVERS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(120000),
      });
      const text = await res.text();
      if (res.ok && text.startsWith('{')) return JSON.parse(text).elements;
      console.warn(`  ${res.status} from ${new URL(url).host}, retrying in ${wait / 1000}s`);
    } catch (e) {
      console.warn(`  ${e.name} from ${new URL(url).host}, retrying in ${wait / 1000}s`);
    }
    await sleep(wait);
    wait = Math.min(wait * 2, 60000);
  }
  throw new Error('Overpass unavailable');
}

const round = (n) => Number(n.toFixed(6));
const pickName = (t = {}) => t['name:en'] || t.name || t['name:ru'] || t['name:kk'] || null;
const splitRefs = (s) => (s ? s.split(/[;,]/).map((x) => x.trim()).filter(Boolean) : []);

async function main() {
  console.log('bus stops …');
  const stopEls = await overpass(`[out:json][timeout:90];(node["highway"="bus_stop"](${BBOX});node["public_transport"="platform"]["bus"="yes"](${BBOX}););out;`);
  const busStops = [];
  const seen = new Set();
  for (const e of stopEls) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const t = e.tags || {};
    busStops.push({
      id: `bus-${e.id}`,
      name: pickName(t),
      nameLocal: t.name || null,
      lat: round(e.lat),
      lon: round(e.lon),
      routes: splitRefs(t.route_ref),
      shelter: t.shelter === 'yes',
      lit: t.lit === 'yes' ? true : t.lit === 'no' ? false : null,
    });
  }
  console.log(`  ${busStops.length} stops, ${busStops.filter((s) => s.routes.length).length} with route numbers`);

  await sleep(4000);
  console.log('LRT lines …');
  const lrtEls = await overpass(`[out:json][timeout:90];rel["route"="light_rail"](${BBOX})->.r;.r out body;node(r.r)->.n;.n out;way(r.r)->.w;.w out geom;`);
  const nodes = new Map(lrtEls.filter((e) => e.type === 'node').map((n) => [n.id, n]));
  const ways = new Map(lrtEls.filter((e) => e.type === 'way').map((w) => [w.id, w]));
  const lrtStations = new Map();
  const lines = [];
  for (const rel of lrtEls.filter((e) => e.type === 'relation')) {
    const stationIds = [];
    for (const m of rel.members) {
      if (m.type !== 'node' || !/stop|platform/.test(m.role)) continue;
      const n = nodes.get(m.ref);
      if (!n) continue;
      const name = pickName(n.tags);
      // merge stop/platform nodes of the same station by name
      const key = name || `n${n.id}`;
      if (!lrtStations.has(key)) {
        lrtStations.set(key, { id: `lrt-${n.id}`, name: name || 'LRT station', nameLocal: n.tags?.name || null, lat: round(n.lat), lon: round(n.lon) });
      }
      const id = lrtStations.get(key).id;
      if (stationIds[stationIds.length - 1] !== id) stationIds.push(id);
    }
    const geometry = [];
    for (const m of rel.members) {
      if (m.type !== 'way' || m.role) continue;
      const w = ways.get(m.ref);
      if (w?.geometry) geometry.push(w.geometry.map((g) => [round(g.lat), round(g.lon)]));
    }
    lines.push({ id: `lrt-line-${rel.id}`, mode: 'lrt', ref: rel.tags.ref || 'LRT', name: rel.tags.name || 'Astana LRT', stations: stationIds, geometry });
    console.log(`  ${rel.tags.name}: ${stationIds.length} stations`);
  }

  await sleep(4000);
  console.log('bus route relations …');
  let busRoutes = [];
  try {
    const relEls = await overpass(`[out:json][timeout:90];rel["route"~"^(bus|trolleybus)$"](${BBOX});out body;`);
    busRoutes = relEls.map((r) => ({
      id: `bus-route-${r.id}`,
      mode: 'bus',
      ref: r.tags.ref || '',
      name: r.tags.name || '',
      stops: r.members.filter((m) => m.type === 'node' && /stop|platform/.test(m.role)).map((m) => `bus-${m.ref}`),
    })).filter((r) => r.stops.length > 1);
    console.log(`  ${busRoutes.length} relations`);
  } catch (e) {
    console.log(`  skipped: ${e.message}`);
  }

  const out = {
    meta: {
      generatedAt: new Date().toISOString(),
      attribution: 'Data © OpenStreetMap contributors, ODbL 1.0',
      note: 'Bus stops and their route numbers come from OpenStreetMap. No timetable or live data is included.',
    },
    busStops,
    lrtStations: [...lrtStations.values()],
    lrtLines: lines,
    busRoutes,
  };
  await fs.writeFile(OUT, JSON.stringify(out) + '\n');
  console.log(`Wrote ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
