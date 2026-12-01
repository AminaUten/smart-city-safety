/**
 * SOS alerts on the Lumière API.
 *   POST /sos { idempotencyKey, location?, language } → { event }   (same key → same event, never a second SMS)
 *   GET  /sos/:id → { event }   GET /sos → { events }
 *
 * event.status:             submitted | failed
 * event.notificationStatus: accepted | sent | delivered | partial | failed | not_configured
 * "accepted" means the SMS provider queued the messages — not that they were delivered.
 */
import { apiRequest } from './core/http.js';

export const sendSos = ({ idempotencyKey, location, language }) =>
  apiRequest('/sos', { method: 'POST', body: { idempotencyKey, location: location || null, language }, timeoutMs: 25000 });

export const getSosEvent = (id) => apiRequest(`/sos/${encodeURIComponent(id)}`);

export const listSosEvents = (limit = 10) => apiRequest(`/sos?limit=${limit}`);

/** Final delivery state: nothing more will change. */
export const isFinalSosStatus = (s) => ['delivered', 'failed', 'not_configured'].includes(s);
