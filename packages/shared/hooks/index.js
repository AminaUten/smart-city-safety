/**
 * Shared React hooks — used unchanged by the web app (react-dom) and the mobile app (React Native).
 * They contain no DOM or native code; platform specifics (geolocation, storage) are injected at startup.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { appStore } from '../stores/appStore.js';
import { authStore, contactsStore, loadContacts } from '../stores/authStore.js';
import { sendSos, getSosEvent, isFinalSosStatus } from '../services/sosService.js';
import { MIN_TRUSTED_CONTACTS, SOS_COUNTDOWN_SECONDS } from '../constants/sos.js';
import { favoritesStore, notesStore } from '../stores/userDataStore.js';
import { plannerStore } from '../stores/plannerStore.js';
import { assistantStore } from '../stores/assistantStore.js';
import { searchLocations } from '../services/geocodingService.js';
import { getPlaces } from '../services/locationsService.js';
import { getCategory } from '../constants/categories.js';
import { listReviews, createReview, deleteReview, summarizeReviews } from '../services/reviewsService.js';
import { categoriesForFilters } from '../constants/mapLayers.js';
import { t as translate } from '../i18n/index.js';
import { isAbortError } from '../services/core/http.js';
import { getConfig } from '../services/core/registry.js';

/** Subscribe to a store. `selector` must return a stable value (a field, not a new object). */
export function useStore(store, selector = (s) => s) {
  const get = () => selector(store.getState());
  return useSyncExternalStore(store.subscribe, get, get);
}

export const useAppState = (selector) => useStore(appStore, selector);

/**
 * Translation hook: const t = useT(); t('nav.explore').
 * Re-renders the component when the language changes.
 */
export function useT() {
  const lang = useStore(appStore, (s) => s.language);
  return useCallback((key, params) => translate(key, params, lang), [lang]);
}
export const useAuth = () => useStore(authStore);
export const usePlanner = () => useStore(plannerStore);
export const useAssistant = () => useStore(assistantStore);

export function useDebouncedValue(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

/** All catalogue places + the subset visible under the current layer toggles. */
export function usePlaces() {
  const [places, setPlaces] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const visibleFilters = useAppState((s) => s.visibleFilters);

  const load = useCallback(() => {
    setStatus('loading');
    setError(null);
    getPlaces()
      .then((p) => { setPlaces(p); setStatus('ready'); })
      .catch((e) => { setError(e.message || 'Could not load places.'); setStatus('error'); });
  }, []);

  useEffect(load, [load]);

  // Landmarks are always visible; the five filters control everything else.
  const visiblePlaces = useMemo(() => {
    const cats = categoriesForFilters(visibleFilters);
    return places.filter((p) => cats.has(p.category) || getCategory(p.category).tier === 'landmark');
  }, [places, visibleFilters]);

  return { places, visiblePlaces, visibleFilters, status, error, reload: load };
}

/** Debounced, cancellable search with suggestions while typing. */
export function useSearch() {
  const { debounceMs, minQueryLength } = getConfig().geocoding;
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ status: 'idle', results: [], count: 0, sources: { demo: 0, live: 0 }, liveError: null, error: null });
  const debounced = useDebouncedValue(query, debounceMs);
  const reqId = useRef(0);

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < minQueryLength) {
      setState({ status: 'idle', results: [], count: 0, sources: { demo: 0, live: 0 }, liveError: null, error: null });
      return undefined;
    }
    const id = ++reqId.current;
    const controller = new AbortController();
    setState((s) => ({ ...s, status: 'loading', error: null }));
    searchLocations(q, { signal: controller.signal })
      .then((res) => {
        if (id !== reqId.current) return;
        setState({ status: 'success', results: res.results, count: res.count, sources: res.sources, liveError: res.liveError, error: null });
      })
      .catch((e) => {
        if (isAbortError(e) || id !== reqId.current) return;
        setState({ status: 'error', results: [], count: 0, sources: { demo: 0, live: 0 }, liveError: null, error: e.code ? `errors.${e.code}` : 'errors.generic' });
      });
    return () => controller.abort();
  }, [debounced, minQueryLength]);

  const isTyping = query.trim() !== debounced.trim() && query.trim().length >= minQueryLength;
  const clear = useCallback(() => setQuery(''), []);
  return { query, setQuery, clear, ...state, status: isTyping && state.status !== 'success' ? 'loading' : state.status, isTyping };
}

export function useFavorites() {
  const { items, loaded } = useStore(favoritesStore);
  const ids = useMemo(() => new Set(items.map((f) => f.placeId)), [items]);
  return { favorites: items, loaded, isFavorite: (id) => ids.has(id) };
}

export function useNotes(placeId) {
  const items = useStore(notesStore, (s) => s.items);
  const notes = useMemo(() => (placeId ? items.filter((n) => n.placeId === placeId) : items), [items, placeId]);
  return { notes };
}

export function useReviews(placeId) {
  const [reviews, setReviews] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const user = useStore(authStore, (s) => s.user);

  const load = useCallback(async () => {
    if (!placeId) return;
    setStatus('loading');
    try {
      setReviews(await listReviews(placeId));
      setStatus('ready');
    } catch (e) {
      setError(e.message);
      setStatus('error');
    }
  }, [placeId]);

  useEffect(() => { load(); }, [load]);

  const add = useCallback(async ({ rating, text, tags, placeName }) => {
    const r = await createReview({ placeId, placeName, rating, text, tags, author: user });
    setReviews((prev) => [r, ...prev]);
    return r;
  }, [placeId, user]);

  const remove = useCallback(async (id) => {
    await deleteReview(id);
    setReviews((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const summary = useMemo(() => summarizeReviews(reviews), [reviews]);
  return { reviews, summary, status, error, add, remove, reload: load };
}

/** The route currently selected in the planner (or null). */
export function useSelectedRoute() {
  const { routes, selectedRouteId } = usePlanner();
  return useMemo(() => routes.find((r) => r.id === selectedRouteId) || null, [routes, selectedRouteId]);
}

/** Trusted contacts of the signed-in user: { status, items, min, max, error, ready } */
export function useTrustedContacts() {
  const state = useStore(contactsStore);
  return { ...state, ready: state.items.length >= state.min };
}

const newSosKey = () => `sos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const RETRYABLE = new Set(['network', 'timeout', 'server']);

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

/**
 * The SOS flow as a state machine, shared by web and mobile:
 *
 *   idle → countdown (confirmation screen, 5…1, cancellable) → sending → submitted | failed
 *        ↘ blocked (no trusted contacts)           countdown → cancelled → idle
 *
 * - One idempotency key per activation: retrying after a network error can never send twice.
 * - Location is read only if the user chose to share it, and only during this activation.
 * - "submitted" is shown only after the API accepted the request; delivery receipts are polled.
 *
 * `getLocation` is platform code: () => Promise<{ latitude, longitude, accuracy } | null>.
 */
export function useSosController({ getLocation, onPhase } = {}) {
  const contacts = useStore(contactsStore, (s) => s.items);
  const language = useAppState((s) => s.language);
  const sharePref = useAppState((s) => s.sosShareLocation);
  const [s, setS] = useState({ phase: 'idle', secondsLeft: SOS_COUNTDOWN_SECONDS, event: null, error: null, includeLocation: false, locationMissing: false, recent: false });
  const keyRef = useRef(null);
  const locRef = useRef(null);
  const sendingRef = useRef(false);
  const phaseRef = useRef('idle');

  const set = useCallback((patch) => setS((prev) => {
    const next = { ...prev, ...patch };
    if (next.phase !== phaseRef.current) {
      phaseRef.current = next.phase;
      onPhase?.(next.phase);
    }
    return next;
  }), [onPhase]);

  const requestLocation = useCallback(() => {
    if (!getLocation) return null;
    locRef.current = Promise.resolve().then(getLocation).catch(() => null);
    return locRef.current;
  }, [getLocation]);

  const checkingRef = useRef(false);
  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'cancelled') return;
    if (checkingRef.current) return;
    let count = contacts.length;
    if (count < MIN_TRUSTED_CONTACTS && contactsStore.getState().status !== 'ready') {
      // Right after the app opens the contacts may still be loading: wait for them instead of saying there are none.
      checkingRef.current = true;
      try {
        count = (await loadContacts()).length;
      } catch {
        count = contactsStore.getState().items.length;
      } finally {
        checkingRef.current = false;
      }
    }
    if (count < MIN_TRUSTED_CONTACTS) {
      set({ phase: 'blocked', error: null, event: null });
      return;
    }
    keyRef.current = newSosKey();
    locRef.current = null;
    if (sharePref) requestLocation();
    set({ phase: 'countdown', secondsLeft: SOS_COUNTDOWN_SECONDS, event: null, error: null, includeLocation: sharePref, locationMissing: false, recent: false });
  }, [contacts.length, sharePref, requestLocation, set]);

  const send = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    set({ phase: 'sending', error: null });
    try {
      let location = null;
      let locationMissing = false;
      if (s.includeLocation) {
        location = await withTimeout(locRef.current || requestLocation() || Promise.resolve(null), 6000);
        locationMissing = !location;
      }
      try {
        const { event } = await sendSos({ idempotencyKey: keyRef.current, location, language });
        set({ phase: event.status === 'submitted' ? 'submitted' : 'failed', event, error: null, locationMissing });
      } catch (e) {
        if (e.code === 'sos-cooldown' && e.data?.event) {
          set({ phase: 'submitted', event: e.data.event, error: null, recent: true, locationMissing });
        } else {
          set({ phase: 'failed', event: null, error: e, locationMissing });
        }
      }
    } finally {
      sendingRef.current = false;
    }
  }, [s.includeLocation, language, requestLocation, set]);

  // Countdown tick
  useEffect(() => {
    if (s.phase !== 'countdown') return undefined;
    if (s.secondsLeft <= 0) {
      send();
      return undefined;
    }
    const tm = setTimeout(() => setS((p) => (p.phase === 'countdown' ? { ...p, secondsLeft: p.secondsLeft - 1 } : p)), 1000);
    return () => clearTimeout(tm);
  }, [s.phase, s.secondsLeft, send]);

  // After "cancelled", return to idle
  useEffect(() => {
    if (s.phase !== 'cancelled') return undefined;
    const tm = setTimeout(() => set({ phase: 'idle' }), 1800);
    return () => clearTimeout(tm);
  }, [s.phase, set]);

  // Poll delivery receipts while the confirmation is on screen
  const eventId = s.event?.id;
  const notifStatus = s.event?.notificationStatus;
  useEffect(() => {
    if (s.phase !== 'submitted' || !eventId || isFinalSosStatus(notifStatus)) return undefined;
    let n = 0;
    let alive = true;
    const iv = setInterval(async () => {
      n += 1;
      if (n > 24) { clearInterval(iv); return; }
      try {
        const { event } = await getSosEvent(eventId);
        if (alive) setS((p) => (p.event?.id === event.id ? { ...p, event } : p));
        if (isFinalSosStatus(event.notificationStatus)) clearInterval(iv);
      } catch { /* keep the last known status */ }
    }, 5000);
    return () => { alive = false; clearInterval(iv); };
  }, [s.phase, eventId, notifStatus]);

  const cancel = useCallback(() => {
    if (phaseRef.current !== 'countdown') return;
    keyRef.current = null;
    locRef.current = null;
    set({ phase: 'cancelled' });
  }, [set]);

  const sendNow = useCallback(() => {
    if (phaseRef.current === 'countdown') send();
  }, [send]);

  /** Retry after a failure. Network errors reuse the key (the first attempt may have reached the server). */
  const retry = useCallback(() => {
    if (phaseRef.current !== 'failed') return;
    if (!(s.error && RETRYABLE.has(s.error.code))) keyRef.current = newSosKey();
    send();
  }, [s.error, send]);

  const close = useCallback(() => {
    if (phaseRef.current === 'sending') return;
    if (phaseRef.current === 'countdown') { cancel(); return; }
    set({ phase: 'idle', event: null, error: null });
  }, [cancel, set]);

  const setIncludeLocation = useCallback((on) => {
    if (on && !locRef.current) requestLocation();
    set({ includeLocation: on });
  }, [requestLocation, set]);

  return { ...s, contacts, start, cancel, sendNow, retry, close, setIncludeLocation, total: SOS_COUNTDOWN_SECONDS };
}
