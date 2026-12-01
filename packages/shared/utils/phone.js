/**
 * Kazakhstan phone helpers. Mobile numbers are +7 7XX XXX XX XX.
 */
export function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Returns the 10 national digits (7XXXXXXXXX), stripping +7 / 8 prefixes. */
export function nationalDigits(value) {
  let d = digitsOnly(value);
  if (d.length === 11 && (d.startsWith('7') || d.startsWith('8'))) d = d.slice(1);
  return d.slice(0, 10);
}

export function isValidKzPhone(value) {
  const d = nationalDigits(value);
  return d.length === 10 && d.startsWith('7');
}

/** E.164 form: +77011234567 */
export function toE164(value) {
  return `+7${nationalDigits(value)}`;
}

/** Display form while typing: 701 123 45 67 */
export function formatNationalInput(value) {
  const d = nationalDigits(value);
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean);
  return parts.join(' ');
}

/** Display form: +7 701 123 45 67 */
export function formatPhone(value) {
  const n = formatNationalInput(value);
  return n ? `+7 ${n}` : '';
}

/** Masked form for privacy: +7 701 *** ** 67 */
export function maskPhone(value) {
  const d = nationalDigits(value);
  if (d.length < 10) return formatPhone(value);
  return `+7 ${d.slice(0, 3)} *** ** ${d.slice(8)}`;
}

/* ── International numbers (registration and trusted contacts) ─────────────────────────────
 * Numbers are stored in E.164 (+77011234567). The UI picks a country and types the national part.
 */

/** Countries offered in the phone field. `pattern` checks the national number (digits only). */
export const PHONE_COUNTRIES = [
  { id: 'KZ', dial: '+7', flag: '🇰🇿', name: 'Kazakhstan', example: '701 234 56 78', pattern: /^7\d{9}$/ },
  { id: 'RU', dial: '+7', flag: '🇷🇺', name: 'Russia', example: '912 345 67 89', pattern: /^[3489]\d{9}$/ },
  { id: 'KG', dial: '+996', flag: '🇰🇬', name: 'Kyrgyzstan', example: '555 123 456', pattern: /^\d{9}$/ },
  { id: 'UZ', dial: '+998', flag: '🇺🇿', name: 'Uzbekistan', example: '90 123 45 67', pattern: /^\d{9}$/ },
  { id: 'TJ', dial: '+992', flag: '🇹🇯', name: 'Tajikistan', example: '91 123 4567', pattern: /^\d{9}$/ },
  { id: 'TR', dial: '+90', flag: '🇹🇷', name: 'Türkiye', example: '532 123 45 67', pattern: /^5\d{9}$/ },
  { id: 'AE', dial: '+971', flag: '🇦🇪', name: 'UAE', example: '50 123 4567', pattern: /^5\d{8}$/ },
  { id: 'CN', dial: '+86', flag: '🇨🇳', name: 'China', example: '131 2345 6789', pattern: /^1\d{10}$/ },
  { id: 'KR', dial: '+82', flag: '🇰🇷', name: 'South Korea', example: '10 1234 5678', pattern: /^1\d{8,9}$/ },
  { id: 'DE', dial: '+49', flag: '🇩🇪', name: 'Germany', example: '151 23456789', pattern: /^1\d{9,10}$/ },
  { id: 'GB', dial: '+44', flag: '🇬🇧', name: 'United Kingdom', example: '7400 123456', pattern: /^7\d{9}$/ },
  { id: 'US', dial: '+1', flag: '🇺🇸', name: 'USA / Canada', example: '201 555 0123', pattern: /^[2-9]\d{9}$/ },
];

export const DEFAULT_PHONE_COUNTRY = 'KZ';

export const getPhoneCountry = (id) => PHONE_COUNTRIES.find((c) => c.id === id) || PHONE_COUNTRIES[0];

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Build E.164 from a country and what the user typed. Accepts pasted full numbers
 * ("+7 701…", "8 701…" for KZ/RU) and drops a national trunk "0" (UK, Germany, Türkiye…).
 */
export function toE164Intl(countryId, input) {
  const raw = String(input || '').trim();
  if (raw.startsWith('+')) return `+${digitsOnly(raw)}`;
  const c = getPhoneCountry(countryId);
  const dial = c.dial.slice(1);
  let d = digitsOnly(raw);
  if (dial === '7' && d.length === 11 && (d.startsWith('8') || d.startsWith('7'))) d = d.slice(1);
  else if (d.startsWith('00')) return `+${d.slice(2)}`;
  else if (d.length > 1 && d.startsWith('0')) d = d.slice(1);
  return `+${dial}${d}`;
}

/** Split an E.164 number into { country, national }. +7 numbers starting with 7 are Kazakhstan. */
export function parseE164(e164) {
  const d = digitsOnly(e164);
  if (d.startsWith('7')) {
    const national = d.slice(1);
    return { country: getPhoneCountry(national.startsWith('7') ? 'KZ' : 'RU'), national };
  }
  const match = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => d.startsWith(c.dial.slice(1)));
  return match ? { country: match, national: d.slice(match.dial.length - 1) } : { country: null, national: d };
}

/** Valid E.164 and, for listed countries, a plausible national number. */
export function isValidE164(e164) {
  const v = String(e164 || '');
  if (!E164.test(v)) return false;
  const { country, national } = parseE164(v);
  return country ? country.pattern.test(national) : true;
}

/** Display form: "+7 701 234 56 78", "+44 7400 123 456". */
export function formatE164(e164) {
  const { country, national } = parseE164(e164);
  if (!national) return '';
  if (country?.dial === '+7' && national.length === 10) {
    return `+7 ${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6, 8)} ${national.slice(8)}`;
  }
  const groups = national.match(/.{1,3}/g) || [];
  return `${country ? country.dial : '+'} ${groups.join(' ')}`.replace('+ ', '+');
}

/** Masked display for privacy: "+7 701 *** ** 78". */
export function maskE164(e164) {
  const formatted = formatE164(e164);
  const parts = formatted.split(' ');
  if (parts.length < 4) return formatted;
  return parts.map((p, i) => (i === 0 || i === 1 || i === parts.length - 1 ? p : '*'.repeat(p.length))).join(' ');
}
