/**
 * Trusted contacts (1–2 per account), stored on the Lumière API.
 *   GET /contacts · POST /contacts · PATCH /contacts/:id · DELETE /contacts/:id
 * Every call returns the full list: { contacts, min, max }.
 */
import { apiRequest } from './core/http.js';

export const listContacts = () => apiRequest('/contacts');

export const createContact = ({ name, phone, relationship }) =>
  apiRequest('/contacts', { method: 'POST', body: { name, phone, relationship } });

export const updateContact = (id, { name, phone, relationship }) =>
  apiRequest(`/contacts/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name, phone, relationship } });

export const deleteContact = (id) => apiRequest(`/contacts/${encodeURIComponent(id)}`, { method: 'DELETE' });
