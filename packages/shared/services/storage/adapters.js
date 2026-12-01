/**
 * Storage adapters share one async key/value interface:
 *   getItem(key) → Promise<string|null>
 *   setItem(key, value) → Promise<void>
 *   removeItem(key) → Promise<void>
 *
 * AsyncStorage (mobile) already implements it. localStorage (web) is wrapped below.
 * To use IndexedDB, Supabase, etc. write another adapter with the same three methods.
 */
export function createMemoryAdapter() {
  const map = new Map();
  return {
    kind: 'memory',
    async getItem(k) { return map.has(k) ? map.get(k) : null; },
    async setItem(k, v) { map.set(k, v); },
    async removeItem(k) { map.delete(k); },
  };
}

/** Wraps window.localStorage; falls back to memory when storage is blocked (private mode, etc). */
export function createWebStorageAdapter(webStorage) {
  const memory = createMemoryAdapter();
  let ok = false;
  try {
    const probe = '__jaryq_probe__';
    webStorage.setItem(probe, '1');
    webStorage.removeItem(probe);
    ok = true;
  } catch {
    ok = false;
  }
  if (!ok) return { ...memory, kind: 'memory (storage blocked)' };
  return {
    kind: 'localStorage',
    async getItem(k) { try { return webStorage.getItem(k); } catch { return memory.getItem(k); } },
    async setItem(k, v) { try { webStorage.setItem(k, v); } catch { await memory.setItem(k, v); } },
    async removeItem(k) { try { webStorage.removeItem(k); } catch { await memory.removeItem(k); } },
  };
}
