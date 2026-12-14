// Allgemeine Hilfsfunktionen ohne DOM-Bezug (auch in Node testbar).

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const pad2 = (n) => String(n).padStart(2, '0');

/** Datum → 'YYYY-MM-DD' (lokale Zeit) */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = () => dateKey(new Date());

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** Wochentag 1 (Mo) … 7 (So) */
export function weekday(key) {
  const w = parseKey(key).getDay();
  return w === 0 ? 7 : w;
}

export function daysBetween(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}

export const WD_SHORT = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** 'Mo 14.12.' */
export function fmtShort(key) {
  if (!key) return 'ohne Datum';
  const d = parseKey(key);
  return `${WD_SHORT[weekday(key)]} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** '14.12.2026' */
export function fmtDate(key) {
  if (!key) return 'ohne Datum';
  const d = parseKey(key);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function fmtNum(x, digits = 1) {
  if (x == null || Number.isNaN(x)) return '–';
  return x.toFixed(digits).replace('.', ',');
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** Vergleich für deutsche Namen (Umlaute richtig einsortiert) */
export const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

/** Kleinbuchstaben, ohne Akzente, ä→ae usw. – für Namensvergleiche */
export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function median(nums) {
  if (!nums.length) return 0;
  const s = nums.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** '1 Eintrag' / '3 Einträge' */
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const clone = (o) => JSON.parse(JSON.stringify(o));

/** Weiche Trennstellen (U+00AD) in längere Namen setzen, nach einfachen deutschen Silbenregeln:
 *  vor einem Konsonanten zwischen zwei Vokalen (Ma-xi-mi-li-an) und zwischen zwei Konsonanten vor einem Vokal (An-na).
 *  Mindestens drei Buchstaben vorn, zwei hinten; ch, ck, sch, ph, th, qu bleiben zusammen. */
export function softHyphenate(name) {
  return String(name).split(/(\s+|-)/).map((w) => {
    if (w.length < 7 || /\s|-/.test(w)) return w;
    const V = /[aeiouyäöüéèáàâêîôûAEIOUYÄÖÜÉ]/;
    const isV = (ch) => V.test(ch);
    const keep = ['ch', 'ck', 'ph', 'th', 'qu', 'sc'];
    const cuts = [];
    for (let i = 3; i <= w.length - 2; i++) {
      const a = w[i - 1], b = w[i], c = w[i + 1];
      if (!c) continue;
      const pair = (w[i - 1] + w[i]).toLowerCase();
      if (keep.includes(pair) || (w.slice(i - 2, i + 1).toLowerCase() === 'sch')) continue;
      if (isV(a) && !isV(b) && isV(c)) cuts.push(i); // Vokal | Konsonant Vokal
      else if (!isV(a) && !isV(b) && isV(c) && i >= 2 && isV(w[i - 2]) && !keep.includes((b + c).toLowerCase())) cuts.push(i); // VK | KV
    }
    let out = '', last = 0;
    for (const i of cuts) { if (i - last >= 2) { out += w.slice(last, i) + '­'; last = i; } }
    return out + w.slice(last);
  }).join('');
}
