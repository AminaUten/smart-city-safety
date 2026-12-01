import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAppConfig, configureServices, createMemoryAdapter, createLocalDb, geocodingService, routingService, authService,
  aiService, favoritesService, notesService, reviewsService, locationsService, normalizeText, matchScore,
  isValidKzPhone, toE164, toE164Intl, isValidE164, parseE164, formatE164, maskE164, buildSosMessage, NAV_ITEMS, distanceMeters, distanceToPolylineMeters, CATEGORIES, t, setI18nLanguage,
  categoriesForFilters, MAP_FILTERS, getLrtStations, routeCardModel,
} from '../index.js';
import placesData from '../data/places.json';

function setup(overrides = {}) {
  const config = createAppConfig({}, { geocoding: { provider: 'demo' }, routing: { provider: 'demo' }, ai: { typingDelayMs: 0 }, ...overrides });
  configureServices({ config, storage: createMemoryAdapter(), platform: 'test' });
  return config;
}

describe('dataset', () => {
  it('has real Astana coordinates and known categories', () => {
    expect(placesData.places.length).toBeGreaterThan(50);
    for (const p of placesData.places) {
      expect(p.latitude).toBeGreaterThan(50.9);
      expect(p.latitude).toBeLessThan(51.35);
      expect(p.longitude).toBeGreaterThan(71.15);
      expect(p.longitude).toBeLessThan(71.8);
      expect(CATEGORIES[p.category]).toBeDefined();
    }
  });
  it('has unique ids', () => {
    const ids = placesData.places.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('config', () => {
  it('reads VITE_ and EXPO_PUBLIC_ variables', () => {
    expect(createAppConfig({ VITE_ROUTING_PROVIDER: 'demo' }).routing.provider).toBe('demo');
    expect(createAppConfig({ EXPO_PUBLIC_AI_PROVIDER: 'backend' }).ai.provider).toBe('backend');
  });
  it('production mode switches unset providers to backend', () => {
    const c = createAppConfig({ VITE_APP_MODE: 'production', VITE_ROUTING_PROVIDER: 'osrm' });
    expect(c.isDemo).toBe(false);
    expect(c.auth.provider).toBe('backend');
    expect(c.routing.provider).toBe('osrm');
  });
});

describe('text search helpers', () => {
  it('matches across Cyrillic and Latin spellings', () => {
    expect(normalizeText('Байтерек')).toBe(normalizeText('Baiterek'));
    expect(matchScore('kabanbai', 'Kabanbay Batyr Avenue')).toBeGreaterThan(0);
    expect(matchScore('xyz', 'Kabanbay Batyr Avenue')).toBe(0);
  });
});

describe('geocodingService (demo)', () => {
  beforeEach(() => setup());
  it('finds places by name and reports counts and sources', async () => {
    const res = await geocodingService.searchLocations('Khan Shatyr');
    expect(res.count).toBeGreaterThan(0);
    expect(res.results[0].name).toMatch(/Khan Shatyr/);
    expect(res.results.every((r) => r.resultSource === 'demo')).toBe(true);
    expect(res.sources.demo).toBe(res.count);
  });
  it('finds streets', async () => {
    const res = await geocodingService.searchLocations('Turan');
    expect(res.results.some((r) => r.category === 'street')).toBe(true);
  });
  it('ignores queries that are too short', async () => {
    expect((await geocodingService.searchLocations('a')).count).toBe(0);
  });
});

describe('routingService', () => {
  beforeEach(() => setup());
  const a = { latitude: 51.1283, longitude: 71.4305 };
  const b = { latitude: 51.1324, longitude: 71.4036 };

  it('demo provider returns a labelled straight-line estimate, never a route', async () => {
    const res = await routingService.getWalkingRoutes(a, b);
    expect(res.isDemo).toBe(true);
    expect(res.noticeKey).toBe('route.demoNotConfigured');
    expect(t(res.noticeKey)).toMatch(/not a walkable route/);
    expect(res.routes).toHaveLength(1);
    expect(res.routes[0].isDemo).toBe(true);
    expect(res.routes[0].geometry).toHaveLength(2);
    expect(res.routes[0].labelKey.key).toBe('route.label.estimate');
  });

  it('falls back to a labelled estimate when the real router fails', async () => {
    setup({ routing: { provider: 'osrm', osrmUrl: 'https://example.invalid' } });
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    const res = await routingService.getWalkingRoutes(a, b);
    expect(res.error.key).toBe('route.unavailable');
    expect(res.routes[0].isDemo).toBe(true);
    spy.mockRestore();
  });

  it('parses OSRM responses and counts safe spots near each route', async () => {
    setup({ routing: { provider: 'osrm' } });
    const police = placesData.places.find((p) => p.category === 'police');
    const line = [[police.latitude - 0.003, police.longitude], [police.latitude + 0.003, police.longitude]];
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      code: 'Ok',
      routes: [
        { distance: 700, duration: 520, geometry: { coordinates: line.map(([la, lo]) => [lo, la]) }, legs: [{ steps: [{ name: 'Kabanbay Batyr Avenue', distance: 600 }, { name: '', distance: 100 }] }] },
        { distance: 650, duration: 480, geometry: { coordinates: [[71.0, 51.0], [71.001, 51.001]] }, legs: [{ steps: [{ name: '', distance: 650 }] }] },
      ],
    })));
    const res = await routingService.getWalkingRoutes({ latitude: line[0][0], longitude: line[0][1] }, { latitude: line[1][0], longitude: line[1][1] });
    expect(res.isDemo).toBe(false);
    expect(res.routes).toHaveLength(2);
    const nearPolice = res.routes.find((r) => r.safety.safeSpots > 0);
    const fast = res.routes.find((r) => r.durationSeconds === 480);
    expect(nearPolice.badges).toContain('safest');
    expect(nearPolice.badges).toContain('recommended');
    expect(nearPolice.safety.mainStreetShare).toBeGreaterThan(0.8);
    expect(fast.badges).toContain('fastest');
    expect(res.routes[0]).toBe(nearPolice); // recommended first
    spy.mockRestore();
  });

  it('distance helpers are sane', () => {
    expect(distanceMeters(a, b)).toBeGreaterThan(1800);
    expect(distanceMeters(a, b)).toBeLessThan(2100);
    expect(distanceToPolylineMeters(a, [[a.latitude, a.longitude], [b.latitude, b.longitude]])).toBeLessThan(1);
  });
});

describe('local database + user data services', () => {
  beforeEach(() => setup());
  it('LocalDb persists through the adapter', async () => {
    const adapter = createMemoryAdapter();
    const db1 = createLocalDb(adapter);
    const doc = await db1.insert('things', { name: 'x' });
    const db2 = createLocalDb(adapter); // simulates an app restart
    expect((await db2.get('things', doc.id)).name).toBe('x');
  });
  it('favorites add/list/remove', async () => {
    const place = (await locationsService.getPlaces())[0];
    await favoritesService.addFavorite(place);
    expect((await favoritesService.listFavorites()).map((f) => f.placeId)).toContain(place.id);
    await favoritesService.removeFavorite(place.id);
    expect(await favoritesService.listFavorites()).toHaveLength(0);
  });
  it('notes create/update/delete with validation', async () => {
    const n = await notesService.createNote({ placeId: 'p1', placeName: 'P', text: 'lit entrance' });
    const u = await notesService.updateNote(n.id, { text: 'side door' });
    expect(u.text).toBe('side door');
    await expect(notesService.createNote({ placeId: 'p1', text: '  ' })).rejects.toThrow(/empty/);
    await notesService.deleteNote(n.id);
    expect(await notesService.listNotes()).toHaveLength(0);
  });
  it('reviews merge demo seeds with own reviews', async () => {
    await reviewsService.createReview({ placeId: 'landmark-khan-shatyr', rating: 4, text: 'ok', author: { id: 'u', name: 'U' } });
    const list = await reviewsService.listReviews('landmark-khan-shatyr');
    expect(list.some((r) => r.isDemo)).toBe(true);
    expect(list.some((r) => r.isOwn)).toBe(true);
    await expect(reviewsService.createReview({ placeId: 'x', rating: 9 })).rejects.toThrow();
  });
});

describe('phone numbers', () => {
  it('validates Kazakhstan numbers', () => {
    expect(isValidKzPhone('+7 701 234 56 78')).toBe(true);
    expect(isValidKzPhone('87012345678')).toBe(true);
    expect(isValidKzPhone('+7 495 123 45 67')).toBe(false);
    expect(toE164('8 701 234 56 78')).toBe('+77012345678');
  });
  it('builds and validates international E.164 numbers', () => {
    expect(toE164Intl('KZ', '701 234 56 78')).toBe('+77012345678');
    expect(toE164Intl('KZ', '8 701 234 56 78')).toBe('+77012345678');
    expect(toE164Intl('GB', '07400 123456')).toBe('+447400123456');
    expect(toE164Intl('US', '+1 (201) 555-0123')).toBe('+12015550123');
    expect(isValidE164('+77012345678')).toBe(true);
    expect(isValidE164('+79123456789')).toBe(true);
    expect(isValidE164('+7701')).toBe(false);
    expect(isValidE164('+447400123456')).toBe(true);
    expect(isValidE164('77012345678')).toBe(false);
    expect(parseE164('+77012345678').country.id).toBe('KZ');
    expect(parseE164('+79123456789').country.id).toBe('RU');
    expect(formatE164('+77012345678')).toBe('+7 701 234 56 78');
    expect(maskE164('+77012345678')).toBe('+7 701 *** ** 78');
  });
});

describe('SOS message', () => {
  it('matches the required wording and adds a map link only with a location', () => {
    const plain = buildSosMessage({ name: 'Aigerim Nurlanova' });
    expect(plain.startsWith('EMERGENCY ALERT!\n\nAigerim Nurlanova has activated the SOS function.\n\nPlease contact them as soon as possible.')).toBe(true);
    expect(plain).not.toMatch(/maps\.google/);
    const withLoc = buildSosMessage({ name: 'A B', location: { latitude: 51.1, longitude: 71.4, accuracy: 20 }, language: 'kk' });
    expect(withLoc).toMatch(/ШҰҒЫЛ ХАБАРЛАМА!/);
    expect(withLoc).toMatch(/maps\.google\.com\/\?q=51\.100000,71\.400000/);
  });
});

describe('authService', () => {
  beforeEach(() => setup());
  it('never signs in without the API', async () => {
    expect(authService.describeAuth().isDemo).toBe(false);
    await expect(authService.login('a@b.kz', 'Password1')).rejects.toMatchObject({ code: 'no-backend' });
    expect(await authService.getSession()).toBeNull();
  });
});

describe('aiService (demo)', () => {
  beforeEach(() => setup());
  it('answers police questions with a real nearby place and actions', async () => {
    const reply = await aiService.sendMessage('Where is the nearest police station?', [], {});
    expect(reply.role).toBe('assistant');
    expect(reply.intent).toBe('police');
    expect(reply.actions.some((a) => a.type === 'route-to')).toBe(true);
    expect(reply.actions.some((a) => a.type === 'call' && a.number === '102')).toBe(true);
  });
  it('understands Russian and Kazakh and answers in all languages', async () => {
    const ru = await aiService.sendMessage('Где ближайшая аптека?', [], { language: 'ru' });
    expect(ru.intent).toBe('pharmacy');
    expect(ru.text).toMatch(/аптек/i);
    expect(ru.i18n.kk).toMatch(/дәрі/i);
    expect((await aiService.sendMessage('Ең жақын полиция қайда?', [], { language: 'kk' })).intent).toBe('police');
    expect((await aiService.sendMessage('Where is the nearest LRT station?', [], {})).intent).toBe('transport');
  });
  it('prioritises feeling unsafe', async () => {
    expect((await aiService.sendMessage('I feel unsafe, someone may be following me', [], {})).intent).toBe('followed');
  });
  it('falls back politely', async () => {
    expect((await aiService.sendMessage('qwerty', [], {})).intent).toBe('fallback');
  });
});

describe('filters, catalogue and transit data', () => {
  beforeEach(() => setup());
  it('has exactly the five main filters', () => {
    expect(MAP_FILTERS.map((f) => f.id)).toEqual(['safeSpots', 'police', 'hospitals', 'pharmacies', 'transport']);
    expect([...categoriesForFilters(['transport'])].sort()).toEqual(['bus', 'lrt', 'transport']);
  });
  it('keeps small cafés and corner shops off the map, keeps key landmarks', async () => {
    const places = await locationsService.getPlaces();
    expect(places.some((p) => p.category === 'open24' && ['cafe', 'convenience'].includes(p.kind))).toBe(false);
    for (const id of ['landmark-expo', 'landmark-mega-silk-way', 'landmark-mangilik-el-avenue', 'landmark-baiterek']) {
      expect(places.find((p) => p.id === id), id).toBeTruthy();
    }
    expect(places.filter((p) => p.category === 'lrt').length).toBe(getLrtStations().length);
  });
  it('resolves bus stops by id for location cards', async () => {
    const stop = (await locationsService.getNearbyPlaces({ latitude: 51.128, longitude: 71.43 }, { categories: ['bus'], includeBusStops: true, limit: 1 }))[0];
    const place = await locationsService.getPlaceById(stop.id);
    expect(place.category).toBe('bus');
    expect(place.isTransitStop).toBe(true);
  });
});

describe('planTrip (walking + LRT)', () => {
  it('offers walk → LRT → walk for a long trip along the LRT line', async () => {
    setup({ routing: { provider: 'osrm' } });
    const stations = getLrtStations();
    const a = stations[0];
    const b = stations[stations.length - 1];
    const origin = { latitude: a.latitude + 0.002, longitude: a.longitude };
    const dest = { latitude: b.latitude + 0.002, longitude: b.longitude };
    // fake OSRM: walking takes as long as the crow-fly distance at 4.8 km/h
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const [p1, p2] = String(url).split('/foot/')[1].split('?')[0].split(';').map((s) => s.split(',').map(Number));
      const d = distanceMeters({ latitude: p1[1], longitude: p1[0] }, { latitude: p2[1], longitude: p2[0] }) * 1.3;
      return new Response(JSON.stringify({ code: 'Ok', routes: [{ distance: d, duration: d / 1.33, geometry: { coordinates: [p1, p2] }, legs: [{ steps: [] }] }] }));
    });
    const { routingService: rs } = await import('../index.js');
    const res = await rs.planTrip(origin, dest);
    spy.mockRestore();
    expect(res.longWalk).toBe(true);
    const transit = res.routes.find((r) => r.kind === 'transit');
    expect(transit).toBeTruthy();
    expect(transit.legs.map((l) => l.type)).toEqual(['walk', 'ride', 'walk']);
    expect(transit.legs[1].mode).toBe('lrt');
    expect(transit.durationSeconds).toBeLessThan(res.walkingSeconds);
    expect(res.routes[0].kind).toBe('transit'); // long walk → transit first
    const model = routeCardModel(transit);
    expect(model.segments).toHaveLength(3);
    expect(model.transfersLabel).toBe('No transfers');
  });
});

describe('i18n', () => {
  it('translates with plural rules and falls back to English', () => {
    setI18nLanguage('ru');
    expect(t('search.results', { count: 1 })).toBe('1 результат');
    expect(t('search.results', { count: 3 })).toBe('3 результата');
    expect(t('search.results', { count: 7 })).toBe('7 результатов');
    setI18nLanguage('kk');
    expect(t('nav.explore')).toBe('Шолу');
    expect(t('route.transfers', { count: 0 })).toBe('Ауысусыз');
    setI18nLanguage('en');
    expect(t('missing.key')).toBe('missing.key');
  });
  it('ru and kk have every key that en has', async () => {
    const [{ default: en }, { default: ru }, { default: kk }] = await Promise.all([import('../i18n/en.js'), import('../i18n/ru.js'), import('../i18n/kk.js')]);
    const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !('one' in v) && !('other' in v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    const enKeys = keys(en);
    const get = (o, k) => k.split('.').reduce((x, y) => x?.[y], o);
    expect(enKeys.filter((k) => get(ru, k) === undefined)).toEqual([]);
    expect(enKeys.filter((k) => get(kk, k) === undefined)).toEqual([]);
  });
});
