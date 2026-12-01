/**
 * Locations service — the catalogue of places shown on the map.
 *
 * local   → bundled OpenStreetMap snapshot (data/places.json) + LRT stations (data/transit.json)
 * backend → GET {apiBaseUrl}/locations  (expects { places: Location[] })
 *
 * Small businesses (24/7 cafés, corner shops) are left out so the map stays clean.
 * Bus stops are not in the catalogue (1,000+); the map draws them per viewport and
 * getPlaceById() still resolves them for cards, favorites and routes.
 * Places found through live geocoding are "remembered" so details pages and deep links keep working.
 */
import placesData from '../data/places.json';
import streetsData from '../data/streets.json';
import { getConfig, getDb } from './core/registry.js';
import { apiRequest } from './core/http.js';
import { getLrtStations, getStopById, stopToPlace, getBusStops } from './transitService.js';
import { HIDDEN_KINDS } from '../constants/categories.js';
import { sortByDistance, distanceMeters } from '../utils/geo.js';

let catalogue = null;
const remembered = new Map();

export const datasetMeta = placesData.meta;

function buildLocalCatalogue() {
  const lrt = getLrtStations().map(stopToPlace);
  return placesData.places.filter((p) => {
    if (HIDDEN_KINDS[p.category]?.includes(p.kind)) return false;
    // railway "station" entries that are really LRT stations are replaced by the LRT data
    if (p.category === 'transport' && lrt.some((s) => distanceMeters(s, p) < 200)) return false;
    return true;
  }).concat(lrt);
}

export async function getPlaces() {
  if (catalogue) return catalogue;
  if (getConfig().data.provider === 'backend') {
    const res = await apiRequest('/locations');
    catalogue = res.places || [];
  } else {
    catalogue = buildLocalCatalogue();
  }
  const cached = await getDb().getValue('placeCache', []);
  for (const p of cached) if (!remembered.has(p.id)) remembered.set(p.id, p);
  return catalogue;
}

/** Synchronous access once getPlaces() has resolved (search ranking and route analysis). */
export function getPlacesSync() {
  if (!catalogue) catalogue = buildLocalCatalogue();
  return catalogue;
}

export function getStreets() {
  return streetsData.streets;
}

/** Bus stops as searchable places (only named ones). */
let namedStops = null;
export function getSearchableStops() {
  if (!namedStops) namedStops = getBusStops().filter((s) => s.name).map(stopToPlace);
  return namedStops;
}

export async function getPlaceById(id) {
  const all = await getPlaces();
  const found = all.find((p) => p.id === id) || streetsData.streets.find((s) => s.id === id) || remembered.get(id);
  if (found) return found;
  const stop = getStopById(id);
  return stop ? stopToPlace(stop) : null;
}

export async function rememberPlace(place) {
  if (!place?.id || getPlacesSync().some((p) => p.id === place.id) || place.isTransitStop) return;
  remembered.set(place.id, place);
  const list = [...remembered.values()].slice(-100);
  await getDb().setValue('placeCache', list);
}

export async function getPlacesByCategories(categories) {
  const set = categories instanceof Set ? categories : new Set(categories);
  return (await getPlaces()).filter((p) => set.has(p.category));
}

/** Nearest places to a point, optionally filtered by categories, with distanceMeters attached. */
export async function getNearbyPlaces(point, { categories, limit = 5, maxDistance = Infinity, includeBusStops = false } = {}) {
  let list = await getPlaces();
  if (includeBusStops) list = [...list, ...getBusStops().map(stopToPlace)];
  if (categories) {
    const set = new Set(categories);
    list = list.filter((p) => set.has(p.category));
  }
  return sortByDistance(list, point).filter((p) => p.distanceMeters <= maxDistance).slice(0, limit);
}
