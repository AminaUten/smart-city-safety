/**
 * Search text normalisation. Astana place names appear in Kazakh, Russian and English,
 * so we compare a transliterated, lowercase, accent-free form of every string.
 */
const CYRILLIC_TO_LATIN = {
  а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i',
  к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ұ: 'u', ү: 'u', ф: 'f', х: 'kh', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', і: 'i', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
};

export function transliterate(str) {
  let out = '';
  for (const ch of str) out += CYRILLIC_TO_LATIN[ch] ?? ch;
  return out;
}

export function normalizeText(str) {
  if (!str) return '';
  return transliterate(String(str).toLowerCase())
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[''`"«»]/g, '')
    // common spelling variants: Baiterek / Bayterek, Kabanbai / Kabanbay
    .replace(/y/g, 'i')
    .replace(/kh/g, 'h')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Score how well `query` matches `text` (0 = no match). Higher is better.
 * Exact > prefix > word-prefix > substring; every query word must appear.
 */
export function matchScore(query, text) {
  const q = normalizeText(query);
  const t = normalizeText(text);
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const words = q.split(' ');
  const tWords = t.split(' ');
  let score = 0;
  for (const w of words) {
    if (tWords.some((tw) => tw.startsWith(w))) score += 12;
    else if (t.includes(w)) score += 6;
    else return 0;
  }
  return Math.min(70, 20 + score);
}

export function initials(name) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function truncate(str, n) {
  if (!str || str.length <= n) return str;
  return `${str.slice(0, n - 1)}…`;
}
