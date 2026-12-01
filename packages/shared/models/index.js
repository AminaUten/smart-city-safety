/**
 * Data models shared by both apps and every service.
 * A future backend should return exactly these shapes (see docs/BACKEND_INTEGRATION.md).
 *
 * @typedef {Object} Location
 * @property {string} id            Stable id, e.g. "landmark-baiterek" or "osm-node-123"
 * @property {string} name
 * @property {string[]} [aliases]   Other names (Kazakh, Russian, brand) used by search
 * @property {string} category      Key of CATEGORIES (packages/shared/constants/categories.js)
 * @property {string} address
 * @property {string|null} [street]
 * @property {number} latitude      WGS84
 * @property {number} longitude     WGS84
 * @property {string|null} [openingHours]  OSM opening_hours syntax
 * @property {boolean} [open24h]
 * @property {string|null} [phone]
 * @property {string|null} [website]
 * @property {'osm'|'demo'|'nominatim'|'backend'} source
 *
 * @typedef {Object} Route
 * @property {string} id
 * @property {string} label
 * @property {number} distanceMeters
 * @property {number} durationSeconds
 * @property {Array<[number, number]>} geometry   [[lat, lng], ...]
 * @property {boolean} isDemo        true → straight-line estimate, NOT navigation
 * @property {string} provider       "osrm" | "openrouteservice" | "backend" | "demo"
 * @property {{ safeSpots: number, byCategory: Object<string, number>, nearbyPlaceIds: string[] }} safety
 * @property {string[]} badges       e.g. ["fastest", "most-safe-spots"]
 *
 * @typedef {Object} Favorite  { id, placeId, place: Location, createdAt }
 * @typedef {Object} Note      { id, placeId, placeName, text, createdAt, updatedAt }
 * @typedef {Object} Review    { id, placeId, authorName, rating (1-5), text, tags: string[], isDemo, createdAt }
 * @typedef {Object} User      { id, name, phone, createdAt }
 * @typedef {Object} ChatMessage { id, role: 'user'|'assistant', text, actions?, quickReplies?, source?, createdAt }
 */

import { createId, nowIso } from '../utils/time.js';

export function createLocation(input) {
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('Location needs real coordinates');
  return {
    id: input.id || createId('location'),
    name: input.name || 'Unnamed place',
    aliases: input.aliases || [],
    category: input.category || 'address',
    address: input.address || 'Astana, Kazakhstan',
    street: input.street || null,
    latitude,
    longitude,
    openingHours: input.openingHours || null,
    open24h: Boolean(input.open24h),
    phone: input.phone || null,
    website: input.website || null,
    source: input.source || 'demo',
  };
}

export function createChatMessage(role, text, extra = {}) {
  return { id: createId('msg'), role, text, createdAt: nowIso(), ...extra };
}

/** Review tags users can attach — night-safety specific. */
export const REVIEW_TAGS = [
  { id: 'well-lit', label: 'Well lit' },
  { id: 'busy', label: 'People around' },
  { id: 'staff', label: 'Staff / security' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'dark', label: 'Poor lighting' },
  { id: 'isolated', label: 'Isolated' },
];
