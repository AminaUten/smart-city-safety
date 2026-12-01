/**
 * LocalDb — a tiny document database on top of any key/value storage adapter.
 *
 *   const db = createLocalDb(adapter);
 *   await db.insert('notes', { placeId, text });     // → document with id/createdAt/updatedAt
 *   await db.list('notes', (n) => n.placeId === id);
 *   await db.update('notes', noteId, { text });
 *   await db.remove('notes', noteId);
 *   await db.getValue('session'); await db.setValue('session', {...});
 *
 * Each collection is stored as one JSON array under "<namespace>:<collection>".
 * The API is async and document-shaped on purpose, so it maps 1:1 onto a remote
 * backend (Supabase table, Firestore collection, REST resource) later.
 */
import { createId, nowIso } from '../../utils/time.js';

export function createLocalDb(adapter, { namespace = 'jaryq' } = {}) {
  const cache = new Map();
  const key = (name) => `${namespace}:${name}`;

  async function readCollection(name) {
    if (cache.has(name)) return cache.get(name);
    let docs = [];
    try {
      const raw = await adapter.getItem(key(name));
      docs = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(docs)) docs = [];
    } catch {
      docs = [];
    }
    cache.set(name, docs);
    return docs;
  }

  async function writeCollection(name, docs) {
    cache.set(name, docs);
    await adapter.setItem(key(name), JSON.stringify(docs));
  }

  return {
    adapterKind: adapter.kind || 'custom',

    async list(name, filter) {
      const docs = await readCollection(name);
      return filter ? docs.filter(filter) : [...docs];
    },

    async get(name, id) {
      const docs = await readCollection(name);
      return docs.find((d) => d.id === id) || null;
    },

    async insert(name, data) {
      const docs = await readCollection(name);
      const ts = nowIso();
      const doc = { id: data.id || createId(name.replace(/s$/, '')), createdAt: ts, updatedAt: ts, ...data };
      await writeCollection(name, [...docs.filter((d) => d.id !== doc.id), doc]);
      return doc;
    },

    async update(name, id, patch) {
      const docs = await readCollection(name);
      const idx = docs.findIndex((d) => d.id === id);
      if (idx === -1) throw new Error(`${name}/${id} not found`);
      const doc = { ...docs[idx], ...patch, id, updatedAt: nowIso() };
      const next = [...docs];
      next[idx] = doc;
      await writeCollection(name, next);
      return doc;
    },

    async remove(name, id) {
      const docs = await readCollection(name);
      await writeCollection(name, docs.filter((d) => d.id !== id));
    },

    async clear(name) {
      cache.delete(name);
      await adapter.removeItem(key(name));
    },

    async getValue(name, fallback = null) {
      try {
        const raw = await adapter.getItem(key(name));
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },

    async setValue(name, value) {
      if (value === null || value === undefined) await adapter.removeItem(key(name));
      else await adapter.setItem(key(name), JSON.stringify(value));
    },
  };
}
