import { t, getLocale } from '../i18n/index.js';

export function createId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function nowIso() {
  return new Date().toISOString();
}

/** "Night" for the app's purposes: 21:00–06:00 local time. */
export function isNightTime(date = new Date()) {
  const h = date.getHours();
  return h >= 21 || h < 6;
}

export function greetingForTime(date = new Date()) {
  const h = date.getHours();
  if (h < 6) return t('greeting.night');
  if (h < 12) return t('greeting.morning');
  if (h < 18) return t('greeting.afternoon');
  if (h < 21) return t('greeting.evening');
  return t('greeting.night');
}

export function formatRelativeTime(iso, now = Date.now()) {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const s = Math.round((now - ts) / 1000);
  if (s < 45) return t('time.justNow');
  const m = Math.round(s / 60);
  if (m < 60) return t('time.minAgo', { count: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('time.hAgo', { count: h });
  const d = Math.round(h / 24);
  if (d < 30) return t('time.dAgo', { count: d });
  return new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatTime(iso) {
  return new Date(iso).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
