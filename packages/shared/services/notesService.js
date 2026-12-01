/**
 * Personal notes attached to places (private to the user).
 *   local   → "notes" collection in LocalDb
 *   backend → GET/POST/PATCH/DELETE {apiBaseUrl}/notes
 */
import { getConfig, getDb } from './core/registry.js';
import { apiRequest, ServiceError } from './core/http.js';

const C = 'notes';
const isBackend = () => getConfig().data.provider === 'backend';
const MAX = 1000;

function validate(text) {
  const t = (text || '').trim();
  if (!t) throw new ServiceError('A note cannot be empty.', { code: 'empty' });
  if (t.length > MAX) throw new ServiceError(`Notes are limited to ${MAX} characters.`, { code: 'too-long' });
  return t;
}

export async function listNotes({ placeId } = {}) {
  if (isBackend()) return (await apiRequest(`/notes${placeId ? `?placeId=${encodeURIComponent(placeId)}` : ''}`)).notes || [];
  const list = await getDb().list(C, placeId ? (n) => n.placeId === placeId : undefined);
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createNote({ placeId, placeName, text }) {
  const body = { placeId, placeName, text: validate(text) };
  if (isBackend()) return apiRequest('/notes', { method: 'POST', body });
  return getDb().insert(C, body);
}

export async function updateNote(id, { text }) {
  const body = { text: validate(text) };
  if (isBackend()) return apiRequest(`/notes/${id}`, { method: 'PATCH', body });
  return getDb().update(C, id, body);
}

export async function deleteNote(id) {
  if (isBackend()) return apiRequest(`/notes/${id}`, { method: 'DELETE' });
  return getDb().remove(C, id);
}
