/**
 * Centralized localization for both apps (Kazakh, Russian, English).
 *
 *   t('nav.explore')                       → "Explore" / "Обзор" / "Шолу"
 *   t('search.results', { count: 3 })      → plural-aware
 *   errorText(error)                       → translated ServiceError by its code
 *
 * Components use the useT() hook (packages/shared/hooks) so they re-render when the language changes.
 * Add a language: create xx.js with the same keys as en.js and register it in DICTS + LANGUAGES.
 * Place names are never translated here; localized names come from the data (aliases).
 */
import en from './en.js';
import ru from './ru.js';
import kk from './kk.js';

const DICTS = { en, ru, kk };

export const LANGUAGES = [
  { id: 'kk', label: 'Қазақша', short: 'ҚАЗ', locale: 'kk-KZ' },
  { id: 'ru', label: 'Русский', short: 'РУС', locale: 'ru-RU' },
  { id: 'en', label: 'English', short: 'ENG', locale: 'en-GB' },
];

let current = 'en';

export function setI18nLanguage(lang) {
  current = DICTS[lang] ? lang : 'en';
}

export const getLanguage = () => current;
export const getLocale = (lang = current) => LANGUAGES.find((l) => l.id === lang)?.locale || 'en-GB';

/** Pick kk / ru from the device or browser locale, otherwise English. */
export function detectLanguage() {
  try {
    const loc = (typeof navigator !== 'undefined' && navigator.language) || Intl.DateTimeFormat().resolvedOptions().locale || 'en';
    const code = loc.slice(0, 2).toLowerCase();
    return DICTS[code] ? code : 'en';
  } catch {
    return 'en';
  }
}

function lookup(dict, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);
}

const pluralRules = {};
function pluralCategory(lang, count) {
  try {
    pluralRules[lang] ||= new Intl.PluralRules(getLocale(lang));
    return pluralRules[lang].select(count);
  } catch {
    return count === 1 ? 'one' : 'other';
  }
}

function interpolate(str, params) {
  if (!params) return str;
  return str.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : m));
}

export function t(key, params, lang = current) {
  let value = lookup(DICTS[lang], key);
  if (value === undefined) value = lookup(en, key);
  if (value === undefined) return key;
  if (typeof value === 'object') {
    if (params && typeof params.count === 'number') {
      if (params.count === 0 && value.zero) value = value.zero;
      else value = value[pluralCategory(lang, params.count)] ?? value.other ?? value.one;
    } else {
      return key;
    }
  }
  return interpolate(String(value), params);
}

/** true if the key exists in English (the reference dictionary). */
export const hasKey = (key) => lookup(en, key) !== undefined;

/** Translate a ServiceError (or any error) by its code, falling back to its message. */
export function errorText(error, lang = current) {
  if (!error) return '';
  if (error.code && hasKey(`errors.${error.code}`)) return t(`errors.${error.code}`, undefined, lang);
  if (error.key) return t(error.key, error.params, lang);
  return error.message || t('errors.generic', undefined, lang);
}
