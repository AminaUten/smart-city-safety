/**
 * Favourite places.
 *   local   → "favorites" collection in LocalDb (this device)
 *   backend → GET/POST/DELETE {apiBaseUrl}/favorites
 * A favourite stores a snapshot of the place so it can be shown even if the place
 * came from live geocoding and is not in the bundled dataset.
 */
import { getConfig, getDb } from './core/registry.js';
import { apiRequest } from './core/http.js';

const C = 'favorites';
const isBackend = () => getConfig().data.provider === 'backend';

const snapshot = (p) => ({
  id: p.id, name: p.name, category: p.category, address: p.address,
  latitude: p.latitude, longitude: p.longitude, source: p.source, open24h: p.open24h || false,
});

export async function listFavorites() {
  if (isBackend()) return (await apiRequest('/favorites')).favorites || [];
  const list = await getDb().list(C);
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addFavorite(place) {
  if (isBackend()) return apiRequest('/favorites', { method: 'POST', body: { placeId: place.id, place: snapshot(place) } });
  return getDb().insert(C, { id: `fav-${place.id}`, placeId: place.id, place: snapshot(place) });
}

export async function removeFavorite(placeId) {
  if (isBackend()) return apiRequest(`/favorites/${encodeURIComponent(placeId)}`, { method: 'DELETE' });
  return getDb().remove(C, `fav-${placeId}`);
}
