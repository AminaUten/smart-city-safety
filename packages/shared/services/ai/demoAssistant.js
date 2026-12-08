/**
 * Local demo assistant: keyword intents + real nearby-place lookups.
 * Answers are templates in data/assistantResponses.json, rendered in every supported
 * language so the conversation follows the UI language. No network, no model.
 */
import responses from '../../data/assistantResponses.json';
import { normalizeText } from '../../utils/text.js';
import { distanceMeters } from '../../utils/geo.js';
import { getNearbyPlaces } from '../locationsService.js';
import { getConfig } from '../core/registry.js';
import { t } from '../../i18n/index.js';

const LANGS = ['en', 'ru', 'kk'];

export const welcomeTexts = responses.welcome.text;

function findIntent(message) {
  const text = ` ${normalizeText(message)} `;
  let best = null;
  for (const intent of responses.intents) {
    const hit = intent.keywords.some((k) => {
      const nk = normalizeText(k);
      // short keywords must match a whole word; longer ones may match a word start
      return nk.length <= 3 ? text.includes(` ${nk} `) : text.includes(` ${nk}`);
    });
    if (hit && (!best || intent.priority > best.priority)) best = intent;
  }
  return best;
}

function render(template, vars) {
  return template.replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
    const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), vars);
    return v == null ? '' : String(v);
  });
}

function formatDistanceIn(meters, lang) {
  if (meters < 1000) return t('time.m', { count: Math.max(10, Math.round(meters / 10) * 10) }, lang);
  return t('time.km', { count: (meters / 1000).toFixed(1) }, lang);
}

const shortName = (n) => (n && n.length > 22 ? `${n.slice(0, 21)}…` : n);

/** Actions carry i18n keys so their labels follow the UI language. */
function buildActions(specs, { places, context }) {
  const actions = [];
  const first = places[0];
  for (const spec of specs || []) {
    const [type, arg] = spec.split(':');
    if (type === 'call') actions.push({ type: 'call', number: arg, labelKey: 'assistant.action.call', labelParams: { number: arg } });
    if (type === 'select-first' && first) actions.push({ type: 'select-place', placeId: first.id, labelKey: 'assistant.action.showOnMap' });
    if (type === 'route-first' && first) actions.push({ type: 'route-to', placeId: first.id, labelKey: 'assistant.action.walkTo', labelParams: { name: shortName(first.name) } });
    if (type === 'route-selected' && context.selectedPlace) {
      actions.push({ type: 'route-to', placeId: context.selectedPlace.id, labelKey: 'assistant.action.walkTo', labelParams: { name: shortName(context.selectedPlace.name) } });
    }
    if (type === 'open-planner') actions.push({ type: 'open-planner', labelKey: 'assistant.action.openPlanner' });
    if (type === 'filter') {
      actions.push({ type: 'show-filter', filterId: arg, labelKey: arg === 'transport' ? 'assistant.action.showTransport' : 'assistant.action.showSafeSpots' });
    }
  }
  return actions;
}

/** @returns {{ text, i18n: {en,ru,kk}, actions, quickReplies, intent }} */
export async function demoReply(message, history, context = {}) {
  const lang = LANGS.includes(context.language) ? context.language : 'en';
  const intent = findIntent(message);
  if (!intent) {
    return { text: responses.fallback.text[lang], i18n: responses.fallback.text, actions: [], quickReplies: responses.fallback.quickReplies, intent: 'fallback' };
  }

  const origin = context.location || getConfig().demoLocation;
  let places = [];
  if (intent.lookup) places = await getNearbyPlaces(origin, intent.lookup);

  if (intent.lookup && places.length === 0) {
    return { text: responses.noResults[lang], i18n: responses.noResults, actions: [], quickReplies: responses.fallback.quickReplies, intent: intent.id };
  }

  const originKey = context.location?.isDemo || !context.location ? 'demo' : 'real';
  const i18n = {};
  for (const l of LANGS) {
    const dist = (p) => formatDistanceIn(p.distanceMeters ?? distanceMeters(origin, p), l);
    const first = places[0] ? { name: places[0].name, distance: dist(places[0]) } : {};
    const bullet = (p) => `• ${p.name} — ${dist(p)}`;
    // {{list}}: the places after the nearest one; {{all}}: every place found, nearest first.
    const list = places.slice(1).map(bullet).join('\n') || '•';
    const all = places.map(bullet).join('\n');
    i18n[l] = render(intent.text[l] || intent.text.en, {
      origin: responses.origin[originKey][l],
      first,
      list,
      all,
      radius: getConfig().routing.safetyRadiusMeters,
    }).trim();
  }

  return {
    text: i18n[lang],
    i18n,
    actions: buildActions(intent.actions, { places, context }),
    quickReplies: intent.quickReplies || [],
    intent: intent.id,
    referencedPlaceIds: places.map((p) => p.id),
  };
}
