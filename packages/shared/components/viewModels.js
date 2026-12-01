/**
 * Presentation models shared by the web and mobile UI components.
 *
 * DOM and React Native render with different primitives, so the visual components live in
 * each app (styled from the shared design-system recipes). What they display is computed
 * here once — translated with the current language — so a route card, place card or chat
 * message says exactly the same thing on every platform.
 */
import { getCategory, categoryLabel, categoryPlural, CATEGORIES } from '../constants/categories.js';
import { AI_QUICK_ACTIONS } from '../constants/assistant.js';
import { formatDistance, formatDuration, distanceMeters } from '../utils/geo.js';
import { t, getLanguage, hasKey } from '../i18n/index.js';

export function placeCardModel(place, { from } = {}) {
  const cat = getCategory(place.category);
  const dist = from ? distanceMeters(from, place) : place.distanceMeters;
  const live = place.resultSource === 'live' || place.source === 'nominatim';
  return {
    title: place.name || categoryLabel(place.category),
    categoryLabel: categoryLabel(place.category),
    icon: cat.icon,
    colorKey: cat.colorKey,
    tier: cat.tier,
    address: place.address && place.address !== 'Astana, Kazakhstan' ? place.address : null,
    distanceLabel: dist != null ? formatDistance(dist) : null,
    hoursLabel: place.open24h ? t('common.open247') : place.openingHours || null,
    isOpen24h: Boolean(place.open24h),
    sourceLabel: live ? t('place.sourceLive') : t('place.sourceDataset'),
    isLiveResult: live,
    localName: (place.aliases || []).find((a) => a && a !== place.name && /[Ѐ-ӿ]/.test(a)) || null,
  };
}

const BADGES = {
  recommended: { tone: 'pink', icon: 'star2' },
  fastest: { tone: 'info', icon: 'clock' },
  safest: { tone: 'accent', icon: 'shieldCheck' },
  lessWalking: { tone: 'info', icon: 'footprints' },
  mainStreets: { tone: 'neutral', icon: 'route' },
};

const modeName = (mode) => t(`route.mode.${mode}`);

/** Everything a route-option card shows: totals, badges, safety and step-by-step segments. */
export function routeCardModel(route) {
  const radius = route.safety?.radiusMeters ?? 120;
  const breakdown = Object.entries(route.safety?.byCategory || {})
    .map(([category, count]) => ({ category, count, label: categoryPlural(category), icon: CATEGORIES[category]?.icon, colorKey: CATEGORIES[category]?.colorKey }))
    .sort((a, b) => b.count - a.count);

  const rides = (route.legs || []).filter((l) => l.type === 'ride');
  const title = route.isDemo
    ? t('route.label.estimate')
    : rides.length
      ? rides.map((r) => `${modeName(r.mode)}${r.line && r.line !== 'LRT' ? ` ${r.line}` : ''}`).join(' → ')
      : route.labelKey ? t(route.labelKey.key, route.labelKey.params) : t('route.label.walk');

  const segments = (route.legs || []).map((leg, i, legs) => {
    if (leg.type === 'ride') {
      return {
        type: 'ride', mode: leg.mode, icon: leg.mode === 'lrt' ? 'tram' : 'bus', colorKey: leg.mode,
        title: `${modeName(leg.mode)}${leg.line && leg.line !== 'LRT' ? ` ${leg.line}` : ''} · ${t('route.stopsCount', { count: leg.stops })}`,
        lines: [
          t('route.board', { stop: leg.fromStop.name }),
          t('route.alight', { stop: leg.toStop.name }),
          t('route.waitEstimate', { time: formatDuration(leg.waitSeconds) }),
        ],
        duration: formatDuration(leg.durationSeconds),
        isEstimate: true,
      };
    }
    const next = legs[i + 1];
    const target = next?.type === 'ride' ? next.fromStop.name : t('route.destination');
    return {
      type: 'walk', mode: 'walk', icon: 'footprints', colorKey: 'walk',
      title: t('route.walkTo', { place: target }),
      lines: [formatDistance(leg.distanceMeters)],
      duration: formatDuration(leg.durationSeconds),
      isEstimate: leg.isEstimate,
    };
  });

  return {
    id: route.id,
    kind: route.kind,
    title,
    modes: route.kind === 'transit' ? ['walk', ...rides.map((r) => r.mode)] : ['walk'],
    duration: formatDuration(route.durationSeconds),
    distance: formatDistance(route.distanceMeters),
    walkingLabel: t('route.walkingTime', { time: formatDuration(route.walkSeconds ?? route.durationSeconds) }),
    walkDistanceLabel: t('route.walkDistance', { distance: formatDistance(route.walkMeters ?? route.distanceMeters) }),
    rideLabel: route.rideSeconds ? t('route.rideTime', { time: formatDuration(route.rideSeconds + (route.waitSeconds || 0)) }) : null,
    transfersLabel: route.kind === 'transit' ? t('route.transfers', { count: route.transfers || 0 }) : null,
    nearestStopLabel: rides[0] ? t('route.nearbyStops', { stop: rides[0].fromStop.name }) : null,
    isDemo: route.isDemo,
    isEstimate: Boolean(route.isEstimate),
    demoLabel: route.isDemo ? t('route.estimateOnly') : null,
    safeSpots: route.safety?.safeSpots ?? 0,
    safeSpotsLabel: route.isDemo ? t('route.safeSpotsNotAnalysed') : t('route.safeSpots', { count: route.safety?.safeSpots ?? 0, radius }),
    mainStreetsLabel: route.safety?.mainStreetShare != null && route.kind === 'walk' ? t('route.mainStreets', { percent: Math.round(route.safety.mainStreetShare * 100) }) : null,
    breakdown,
    badges: (route.badges || []).filter((b, i, a) => a.indexOf(b) === i).map((b) => ({ id: b, label: t(`route.badge.${b}`), ...BADGES[b] })).filter((b) => b.tone),
    segments,
  };
}

export function searchSummary({ count, sources, status, liveError }) {
  if (status === 'loading') return t('search.searching');
  if (status === 'idle') return '';
  if (!count) return t('search.none');
  const parts = [];
  if (sources.demo) parts.push(t('search.demoCount', { count: sources.demo }));
  if (sources.live) parts.push(t('search.liveCount', { count: sources.live }));
  return `${t('search.results', { count })}${parts.length ? ` · ${parts.join(', ')}` : ''}${liveError ? ` · ${t('search.liveOffline')}` : ''}`;
}

/** Assistant message text in the current language (demo replies carry all languages). */
export function messageText(message, lang = getLanguage()) {
  return message.i18n?.[lang] || message.text;
}

export function actionLabel(action) {
  return action.labelKey ? t(action.labelKey, action.labelParams) : action.label || '';
}

/** Quick replies are quick-action ids (demo) or plain strings (backend). */
export function quickReplyModel(reply) {
  if (AI_QUICK_ACTIONS.some((q) => q.id === reply)) {
    return { label: t(`assistant.quick.${reply}.label`), prompt: t(`assistant.quick.${reply}.prompt`) };
  }
  return { label: reply, prompt: reply };
}

export function quickActionModels() {
  return AI_QUICK_ACTIONS.map((q) => ({ ...q, label: t(`assistant.quick.${q.id}.label`), prompt: t(`assistant.quick.${q.id}.prompt`) }));
}

/** Translate a string or i18n key stored in state (e.g. 'search.liveUnavailable'). */
export function maybeT(value, params) {
  if (!value) return '';
  return hasKey(value) ? t(value, params) : value;
}

/**
 * Split assistant text with **bold** and line breaks into renderable segments.
 * @returns {Array<Array<{ text: string, bold: boolean }>>} lines of segments
 */
export function parseRichText(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part) => (
      part.startsWith('**') && part.endsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }
    )));
}
