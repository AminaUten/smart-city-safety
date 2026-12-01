/**
 * Reviews of places (public, night-safety focused).
 *   local   → seeded demo reviews (data/demoReviews.json, flagged isDemo) + the user's
 *             own reviews stored in LocalDb
 *   backend → GET {apiBaseUrl}/places/:id/reviews, POST {apiBaseUrl}/places/:id/reviews
 */
import demoReviews from '../data/demoReviews.json';
import { getConfig, getDb } from './core/registry.js';
import { apiRequest, ServiceError } from './core/http.js';

const C = 'reviews';
const isBackend = () => getConfig().data.provider === 'backend';

export async function listReviews(placeId) {
  if (isBackend()) return (await apiRequest(`/places/${encodeURIComponent(placeId)}/reviews`)).reviews || [];
  const own = await getDb().list(C, (r) => r.placeId === placeId);
  const seeded = demoReviews.reviews.filter((r) => r.placeId === placeId).map((r) => ({ ...r, isDemo: true }));
  return [...own, ...seeded].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listMyReviews(userId) {
  if (isBackend()) return (await apiRequest('/me/reviews')).reviews || [];
  return getDb().list(C, (r) => r.authorId === userId);
}

export async function createReview({ placeId, placeName, rating, text, tags = [], author }) {
  const r = Number(rating);
  if (!(r >= 1 && r <= 5)) throw new ServiceError('Choose a rating from 1 to 5.', { code: 'invalid-rating' });
  const body = {
    placeId,
    placeName,
    rating: r,
    text: (text || '').trim().slice(0, 600),
    tags,
    authorId: author?.id || 'guest',
    authorName: author?.name || 'Guest',
    isDemo: false,
    isOwn: true,
  };
  if (isBackend()) return apiRequest(`/places/${encodeURIComponent(placeId)}/reviews`, { method: 'POST', body });
  return getDb().insert(C, body);
}

export async function deleteReview(id) {
  if (isBackend()) return apiRequest(`/reviews/${id}`, { method: 'DELETE' });
  return getDb().remove(C, id);
}

export function summarizeReviews(reviews) {
  if (!reviews.length) return { count: 0, average: null, topTags: [] };
  const average = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  const tagCounts = {};
  for (const r of reviews) for (const t of r.tags || []) tagCounts[t] = (tagCounts[t] || 0) + 1;
  const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
  return { count: reviews.length, average: Math.round(average * 10) / 10, topTags };
}
