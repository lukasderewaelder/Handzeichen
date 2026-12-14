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
