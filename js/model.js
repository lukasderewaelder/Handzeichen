// Fachlogik ohne DOM: Wertungen, Joker, Statistik, Runde, Sitzplan, Namen, Import.
import {
  uid, todayKey, addDays, weekday, daysBetween, collator, norm, shuffle, median, parseKey, dateKey, pad2,
} from './util.js';

export const SCHEMA = 1;

/* ---------- Wertungen ---------- */

export const RATINGS = [
  { v: 2, sym: '++', pdf: '++', key: '1', label: 'sehr gut' },
  { v: 1, sym: '+', pdf: '+', key: '2', label: 'gut' },
  { v: 0, sym: '○', pdf: 'o', key: '3', label: 'mittel' },
  { v: -1, sym: '−', pdf: '-', key: '4', label: 'schwach' },
  { v: -2, sym: '−−', pdf: '--', key: '5', label: 'sehr schwach' },
];
export const ratingByV = (v) => RATINGS.find((r) => r.v === v);
export const gradeOf = (v) => 3 - v; // ++ = 1 … −− = 5

/* ---------- Grundzustand ---------- */

export function schoolYearTerms(today = todayKey()) {
  const d = parseKey(today);
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; // ab 1. August
  return {
    h1: { start: `${y}-08-01`, end: `${y + 1}-01-31` },
    h2: { start: `${y + 1}-02-01`, end: `${y + 1}-07-31` },
  };
}

export function defaultSettings() {
  return {
    theme: 'system',
    closeAfterAction: true,
    vibrate: true,
    wakeLock: false,
    showCourseAvg: false,
    jokerReasons: ['Hausaufgabe vorgestellt', 'Tafelanschrieb', 'Hilfe für andere'],
    markers: [
      { id: 'm-ha', name: 'Hausaufgabe fehlt', short: 'HA' },
      { id: 'm-mat', name: 'Material fehlt', short: 'MAT' },
    ],
    terms: schoolYearTerms(),
    lastFileBackup: null,
    backupReminderSnoozed: null,
  };
}

export function emptyState() {
  return {
    schema: SCHEMA,
    settings: defaultSettings(),
    courses: [],
    entries: [],
    absences: {}, // courseId → { 'YYYY-MM-DD': [studentId] }
    rounds: {}, // courseId → { date, order: [studentId] }
    ui: { courseId: null },
  };
}

/** Fehlende Felder nach Laden/Import ergänzen */
export function migrate(s) {
  const base = emptyState();
  const out = { ...base, ...s };
  out.settings = { ...base.settings, ...(s.settings || {}) };
  out.settings.terms = { ...base.settings.terms, ...(s.settings?.terms || {}) };
  out.courses = (s.courses || []).map(normalizeCourse);
  out.entries = s.entries || [];
  out.absences = s.absences || {};
  out.rounds = s.rounds || {};
  out.ui = { ...base.ui, ...(s.ui || {}) };
  out.schema = SCHEMA;
  return out;
}

export const COURSE_COLORS = ['#2E6F95', '#3E7D5A', '#8A5A9E', '#B4632D', '#A23B4F', '#5B6B7C', '#9A7B1C', '#2F8C8C'];

export function normalizeCourse(c) {
  return {
    id: c.id || uid(),
    name: c.name || 'Kurs',
    subject: c.subject || '',
    color: c.color || COURSE_COLORS[0],
    days: c.days || [],
    jokerPoints: c.jokerPoints || 5,
    archived: !!c.archived,
    students: (c.students || []).map((p) => ({ id: p.id || uid(), first: p.first || '', last: p.last || '' })),
    seat: { on: false, rows: 4, benches: 3, map: {}, ...(c.seat || {}) },
    view: { mode: 'list', sort: 'last', size: 'standard', names: 'first', ...(c.view || {}) },
  };
}

export function newCourse(name, extra = {}) {
  return normalizeCourse({ name, ...extra });
}

/* ---------- Namen ---------- */

export const fullName = (p) => [p.first, p.last].filter(Boolean).join(' ');
export const sortName = (p) => `${p.last} ${p.first}`;

/** Anzeigenamen: Vorname, bei Gleichheit „Tom M.“, „Tom Mü.“ … */
export function displayNames(students, mode = 'first') {
  const out = {};
  if (mode === 'full') {
    for (const p of students) out[p.id] = fullName(p);
    return out;
  }
  const groups = new Map();
  for (const p of students) {
    const k = norm(p.first) || norm(p.last);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  for (const list of groups.values()) {
    if (list.length === 1) {
      const p = list[0];
      out[p.id] = p.first || p.last;
      continue;
    }
    let len = 1;
    const maxLen = Math.max(...list.map((p) => p.last.length));
    while (len <= maxLen) {
      const tags = list.map((p) => p.last.slice(0, len).toLowerCase());
      if (new Set(tags).size === tags.length) break;
      len++;
    }
    const seen = new Map();
    for (const p of list) {
      let tag = p.last ? `${p.first} ${p.last.slice(0, len)}${len < p.last.length ? '.' : ''}` : p.first;
      const n = (seen.get(tag) || 0) + 1;
      seen.set(tag, n);
      if (n > 1) tag += ` (${n})`;
      out[p.id] = tag;
    }
  }
  return out;
}

const PARTICLES = new Set(['von', 'van', 'de', 'der', 'den', 'zu', 'zur', 'di', 'da', 'del', 'le', 'la', 'ten', 'ter', 'vom', 'al', 'el', 'bin', 'ibn']);

/** „Vorname Nachname“ → {first,last}; Namenszusätze wie „von“ gehören zum Nachnamen */
export function splitName(str) {
  const t = str.trim().split(/\s+/).filter(Boolean);
  if (t.length <= 1) return { first: t[0] || '', last: '' };
  let i = t.length - 1;
  while (i - 1 > 0 && PARTICLES.has(t[i - 1].toLowerCase())) i--;
  return { first: t.slice(0, i).join(' '), last: t.slice(i).join(' ') };
}

/**
 * Eingefügte Schülerliste lesen.
 * Erkennt „Vorname Nachname“, „Nachname, Vorname“ und zwei Spalten (Tab/Semikolon).
 * Ohne Kopfzeile gilt bei zwei Spalten: 1. Spalte Nachname, 2. Spalte Vorname.
 */
export function parseStudentList(text, { swapColumns = false } = {}) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  let colOrder = null; // 'last-first' | 'first-last'
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const cols = line.includes('\t') ? line.split('\t') : line.includes(';') ? line.split(';') : null;
    if (cols && cols.filter((c) => c.trim()).length >= 2) {
      const [a, b] = cols.map((c) => c.trim()).filter(Boolean);
      const na = norm(a), nb = norm(b);
      if (idx === 0 && /name/.test(na) && /name/.test(nb)) {
        colOrder = /vor/.test(na) ? 'first-last' : 'last-first';
        continue;
      }
      let order = colOrder || 'last-first';
      if (swapColumns) order = order === 'last-first' ? 'first-last' : 'last-first';
      out.push(order === 'last-first' ? { first: b, last: a } : { first: a, last: b });
      continue;
    }
    if (/^(vorname|nachname|name)\b/i.test(line) && idx === 0) continue;
    if (line.includes(',')) {
      const [last, first] = line.split(',').map((s) => s.trim());
      const p = { first: first || '', last: last || '' };
      out.push(swapColumns ? { first: p.last, last: p.first } : p);
      continue;
    }
    const p = splitName(line.replace(/^\d+[.)]\s*/, ''));
    out.push(swapColumns ? { first: p.last, last: p.first } : p);
  }
  return out.filter((p) => p.first || p.last);
}

export function sortStudents(students) {
  return students.slice().sort((a, b) => collator.compare(sortName(a), sortName(b)));
}

/** Namen eines Textes einer Person zuordnen */
export function matchStudent(name, students) {
  const n = norm(name.replace(/:$/, ''));
  if (!n) return null;
  const hits = (fn) => students.filter(fn);
  const tries = [
    (p) => norm(fullName(p)) === n,
    (p) => norm(`${p.last} ${p.first}`) === n,
    (p) => norm(p.first) === n,
    (p) => norm(p.last) === n,
    (p) => p.last && norm(`${p.first} ${p.last[0]}`) === n,
    (p) => norm(p.first) === n.split(' ')[0] && p.last && n.split(' ')[1] && norm(p.last).startsWith(n.split(' ')[1]),
  ];
  for (const t of tries) {
    const h = hits(t);
    if (h.length === 1) return h[0];
    if (h.length > 1) return null;
  }
  return null;
}

/* ---------- Einträge ---------- */

export function makeEntry(courseId, studentId, type, value, date, extra = {}) {
  return { id: uid(), courseId, studentId, type, value, date: date ?? null, t: Date.now(), ...extra };
}

/** Zeitraum → {from,to} (inklusive) oder null für „Alles“ */
export function periodRange(period, settings, today = todayKey(), custom = {}) {
  switch (period) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: addDays(today, -6), to: today };
    case '30d': return { from: addDays(today, -29), to: today };
    case 'h1': return { from: settings.terms.h1.start, to: settings.terms.h1.end };
    case 'h2': return { from: settings.terms.h2.start, to: settings.terms.h2.end };
    case 'custom': return { from: custom.from || '0000-01-01', to: custom.to || '9999-12-31' };
    default: return null;
  }
}

export function inRange(e, range) {
  if (!range) return true;
  if (!e.date) return false;
  return e.date >= range.from && e.date <= range.to;
}

/** Joker-Stand: Punkte zählen immer über alle Zeit (Punktzahl gilt rückwirkend) */
export function jokerState(entries, perJoker) {
  let points = 0, redeemed = 0;
  for (const e of entries) {
    if (e.type === 'joker') points += e.value || 1;
    else if (e.type === 'redeem') redeemed += 1;
  }
  const earned = Math.floor(points / perJoker);
  return { points, earned, redeemed, available: Math.max(0, earned - redeemed), progress: points % perJoker, perJoker };
}

export function studentStats(entries, { markers = [], perJoker = 5, allEntries = entries } = {}) {
  const dist = { 2: 0, 1: 0, 0: 0, '-1': 0, '-2': 0 };
  const ratings = [];
  const markerCounts = Object.fromEntries(markers.map((m) => [m.id, 0]));
  const notes = [];
  let jokerPointsInRange = 0;
  for (const e of entries) {
    if (e.type === 'rating') { dist[e.value]++; ratings.push(e); }
    else if (e.type === 'marker') markerCounts[e.value] = (markerCounts[e.value] || 0) + 1;
    else if (e.type === 'note') notes.push(e);
    else if (e.type === 'joker') jokerPointsInRange += e.value || 1;
  }
  const n = ratings.length;
  const avg = n ? ratings.reduce((s, e) => s + gradeOf(e.value), 0) / n : null;
  return { n, avg, dist, ratings: sortEntries(ratings), markerCounts, notes: sortEntries(notes), jokerPointsInRange, joker: jokerState(allEntries, perJoker) };
}

/** Chronologisch, Einträge ohne Datum zuerst */
export function sortEntries(list) {
  return list.slice().sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.t - b.t);
}

export function courseStats(state, course, range) {
  const per = {};
  const byStudent = new Map(course.students.map((p) => [p.id, []]));
  const allByStudent = new Map(course.students.map((p) => [p.id, []]));
  for (const e of state.entries) {
    if (e.courseId !== course.id || !allByStudent.has(e.studentId)) continue;
    allByStudent.get(e.studentId).push(e);
    if (inRange(e, range)) byStudent.get(e.studentId).push(e);
  }
  let total = 0, sum = 0, rated = 0;
  for (const p of course.students) {
    const st = studentStats(byStudent.get(p.id), { markers: state.settings.markers, perJoker: course.jokerPoints, allEntries: allByStudent.get(p.id) });
    per[p.id] = st;
    total += st.n;
    if (st.n) { rated++; sum += st.avg * st.n; }
  }
  return { per, total, avg: total ? sum / total : null, rated, count: course.students.length };
}

/** „Beobachten“: ohne Bewertung oder deutlich weniger als der Kurs (unter halbem Median) */
export function watchList(course, stats) {
  const counts = course.students.map((p) => stats.per[p.id].n);
  const med = median(counts);
  const out = [];
  for (const p of course.students) {
    const n = stats.per[p.id].n;
    if (n === 0) out.push({ id: p.id, n, reason: 'none', median: med });
    else if (med >= 4 && n <= med / 2) out.push({ id: p.id, n, reason: 'few', median: med });
  }
  return out;
}

/** Letztes Bewertungsdatum je Person (für „Länger nicht bewertet“) */
export function lastRated(state, courseId) {
  const m = {};
  for (const e of state.entries) {
    if (e.courseId !== courseId || e.type !== 'rating') continue;
    const k = e.date || '0000-00-00';
    if (!m[e.studentId] || k > m[e.studentId].date || (k === m[e.studentId].date && e.t > m[e.studentId].t)) m[e.studentId] = { date: k, t: e.t };
  }
  return m;
}

export function orderStudents(state, course, sort) {
  const list = course.students.slice();
  if (sort === 'first') return list.sort((a, b) => collator.compare(`${a.first} ${a.last}`, `${b.first} ${b.last}`));
  if (sort === 'stale') {
    const lr = lastRated(state, course.id);
    return list.sort((a, b) => {
      const A = lr[a.id], B = lr[b.id];
      if (!A && !B) return collator.compare(sortName(a), sortName(b));
      if (!A) return -1;
      if (!B) return 1;
      return A.date.localeCompare(B.date) || A.t - B.t;
    });
  }
  return sortStudents(list);
}

/* ---------- Abwesenheit ---------- */

export function isAbsent(state, courseId, studentId, date) {
  return !!date && (state.absences[courseId]?.[date] || []).includes(studentId);
}

export function setAbsent(state, courseId, studentId, date, on) {
  if (!date) return;
  const c = (state.absences[courseId] ||= {});
  const list = new Set(c[date] || []);
  if (on) list.add(studentId); else list.delete(studentId);
  if (list.size) c[date] = [...list]; else delete c[date];
}

/** Alte Abwesenheiten (älter als 60 Tage) entfernen */
export function pruneAbsences(state, today = todayKey()) {
  const limit = addDays(today, -60);
  for (const cid of Object.keys(state.absences)) {
    for (const d of Object.keys(state.absences[cid])) if (d < limit) delete state.absences[cid][d];
    if (!Object.keys(state.absences[cid]).length) delete state.absences[cid];
  }
}

/** Neuen Eintrag hinzufügen; hebt die Abwesenheit an diesem Tag auf */
export function addEntry(state, entry) {
  state.entries.push(entry);
  if (entry.date) setAbsent(state, entry.courseId, entry.studentId, entry.date, false);
  return entry;
}

/* ---------- Bewertungsrunde ---------- */

export function ratedOn(state, courseId, date) {
  const s = new Set();
  for (const e of state.entries) if (e.courseId === courseId && e.type === 'rating' && e.date === date) s.add(e.studentId);
  return s;
}

/** Reihenfolge des Tages sicherstellen (neuer Tag → neue Runde, neue Personen hinten angehängt) */
export function ensureRound(state, course, date, rnd = Math.random) {
  let r = state.rounds[course.id];
  if (!r || r.date !== date) {
    r = state.rounds[course.id] = { date, order: shuffle(course.students.map((p) => p.id), rnd) };
  }
  const ids = new Set(course.students.map((p) => p.id));
  r.order = r.order.filter((id) => ids.has(id));
  const missing = shuffle(course.students.map((p) => p.id).filter((id) => !r.order.includes(id)), rnd);
  r.order.push(...missing);
  return r;
}

/** Wer in der Runde noch dran ist */
export function roundQueue(state, course, date) {
  const r = state.rounds[course.id];
  if (!r || r.date !== date) return course.students.map((p) => p.id);
  const rated = ratedOn(state, course.id, date);
  return r.order.filter((id) => !rated.has(id) && !isAbsent(state, course.id, id, date));
}

export function skipInRound(state, courseId, studentId) {
  const r = state.rounds[courseId];
  if (!r) return;
  r.order = r.order.filter((id) => id !== studentId).concat(studentId);
}

/* ---------- Kurstage / Nachtragen ---------- */

/** Letzte Kurstage (ohne heute), neueste zuerst */
export function recentCourseDays(course, today = todayKey(), count = 6) {
  const days = course.days?.length ? course.days : [1, 2, 3, 4, 5];
  const out = [];
  let k = addDays(today, -1);
  for (let i = 0; i < 70 && out.length < count; i++, k = addDays(k, -1)) {
    if (days.includes(weekday(k))) out.push(k);
  }
  return out;
}

export function datesWithEntries(state, courseId) {
  const s = new Set();
  for (const e of state.entries) if (e.courseId === courseId && e.date) s.add(e.date);
  return s;
}

/** Strichliste → Einträge. counts: { studentId: { 'r2': n, 'r-1': n, 'm-ha': n } } */
export function tallyToEntries(counts, courseId, date, importId) {
  const out = [];
  for (const [sid, row] of Object.entries(counts)) {
    for (const [key, n] of Object.entries(row)) {
      for (let i = 0; i < n; i++) {
        if (key.startsWith('r')) out.push(makeEntry(courseId, sid, 'rating', Number(key.slice(1)), date, { batch: importId }));
        else if (key === 'joker') out.push(makeEntry(courseId, sid, 'joker', 1, date, { batch: importId }));
        else out.push(makeEntry(courseId, sid, 'marker', key, date, { batch: importId }));
      }
    }
  }
  return out;
}

/* ---------- Sitzplan ---------- */

export const seatKey = (row, bench, side) => `${row}-${bench}-${side}`;
export function parseSeat(k) {
  const [row, bench, side] = k.split('-').map(Number);
  return { row, bench, side };
}

/** Alphabetisch verteilen: Reihe 1 (an der Tafel) zuerst, Bank für Bank, links vor rechts */
export function autoSeat(course) {
  const map = {};
  const keys = [];
  for (let r = 1; r <= course.seat.rows; r++)
    for (let b = 1; b <= course.seat.benches; b++)
      for (let s = 0; s < 2; s++) keys.push(seatKey(r, b, s));
  sortStudents(course.students).forEach((p, i) => { if (i < keys.length) map[keys[i]] = p.id; });
  return map;
}

/** Nach Änderung von Reihen/Bänken: vorhandene Plätze bleiben, was außerhalb liegt, kommt in die Ablage */
export function resizeSeats(map, rows, benches, studentIds) {
  const ids = new Set(studentIds);
  const out = {};
  for (const [k, id] of Object.entries(map)) {
    const { row, bench } = parseSeat(k);
    if (row <= rows && bench <= benches && ids.has(id)) out[k] = id;
  }
  return out;
}

export function unseated(course) {
  const placed = new Set(Object.values(course.seat.map));
  return sortStudents(course.students.filter((p) => !placed.has(p.id)));
}

/**
 * Person oder Platz verschieben. from/to: { seat: key } oder { tray: studentId }.
 * Ein besetzter Zielplatz tauscht mit der Herkunft (oder geht in die Ablage).
 */
export function moveSeat(map, from, to) {
  const m = { ...map };
  const fromId = from.seat ? m[from.seat] : from.tray;
  if (!fromId) return m;
  if (to.seat) {
    const targetId = m[to.seat];
    if (from.seat) {
      if (targetId) m[from.seat] = targetId; else delete m[from.seat];
    }
    m[to.seat] = fromId;
  } else if (from.seat) {
    delete m[from.seat];
  }
  return m;
}

/* ---------- Sicherungen ---------- */

/** Behalten: die letzten 20 plus je Tag der letzten 14 Tage den neuesten Stand */
export function backupsToKeep(list, now = Date.now()) {
  const sorted = list.slice().sort((a, b) => b.t - a.t);
  const keep = new Set(sorted.slice(0, 20).map((b) => b.id));
  const byDay = new Map();
  const limit = now - 14 * 86400000;
  for (const b of sorted) {
    if (b.t < limit) continue;
    const d = dateKey(new Date(b.t));
    if (!byDay.has(d)) byDay.set(d, b.id);
  }
  for (const id of byDay.values()) keep.add(id);
  return keep;
}

/** Erinnerung, wenn 7 Tage lang keine Sicherungsdatei gespeichert wurde. since: Tag der ersten Daten */
export function needsBackupReminder(settings, today = todayKey(), since = null) {
  if (!since) return false;
  if (settings.backupReminderSnoozed === today) return false;
  const ref = settings.lastFileBackup ? settings.lastFileBackup.slice(0, 10) : since;
  return daysBetween(ref, today) >= 7;
}

export function firstDataDay(state) {
  let t = Infinity;
  for (const e of state.entries) if (!e.demo && e.t < t) t = e.t;
  return t === Infinity ? null : dateKey(new Date(t));
}

/* ---------- Text-Import ---------- */

const WORDS = [
  [/^sehr\s*gut$/, 2], [/^gut$/, 1], [/^(befriedigend|mittel|ok|okay|neutral)$/, 0],
  [/^(ausreichend|schwach|wenig)$/, -1], [/^(mangelhaft|ungenuegend|schlecht|sehr schwach)$/, -2],
];

const SYMBOL_RE = /^(\+\+|--|−−|––|\+|-|−|–|o|○|0)/i;
const symValue = { '++': 2, '+': 1, 'o': 0, '○': 0, '0': 0, '-': -1, '−': -1, '–': -1, '--': -2, '−−': -2, '––': -2 };

/** Reine Symbolfolge wie „++-“ oder „+,+,-“ zerlegen */
function symbolSeq(tok) {
  const out = [];
  let s = tok.replace(/[,;/|]/g, '');
  if (!s) return null;
  while (s.length) {
    const m = s.match(SYMBOL_RE);
    if (!m) return null;
    out.push(symValue[m[1].toLowerCase()]);
    s = s.slice(m[1].length);
  }
  return out;
}

/** Datum in einer Zeile? „8.12.2026“, „08.12.“, „2026-12-08“, „Montag, 8.12.“ */
export function parseDateLine(line, today = todayKey()) {
  const t = line.trim().replace(/^(mo|di|mi|do|fr|sa|so)[a-z]*\.?,?\s*/i, '');
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2}):?$/);
  if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?:?$/);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
  if (m[3]) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  }
  const ty = Number(today.slice(0, 4));
  let k = `${ty}-${pad2(mo)}-${pad2(d)}`;
  if (k > today) k = `${ty - 1}-${pad2(mo)}-${pad2(d)}`;
  return k;
}

/** Ein Wertungs-Token lesen → Liste von {type,value} oder null */
export function parseToken(tok, markers) {
  let t = tok.trim();
  if (!t) return [];
  let mult = 1;
  const mm = t.match(/^(\d+)\s*[x×*]\s*(.+)$/i);
  if (mm) { mult = Number(mm[1]); t = mm[2]; }
  const one = (() => {
    const n = norm(t);
    if (/^(j|joker|★|\*)$/i.test(t) || n === 'joker') return [{ type: 'joker', value: 1 }];
    const mk = markers.find((m) => norm(m.short) === n || norm(m.name) === n);
    if (mk && n) return [{ type: 'marker', value: mk.id }];
    if (/^[1-5]$/.test(t)) return [{ type: 'rating', value: 3 - Number(t) }];
    for (const [re, v] of WORDS) if (re.test(n)) return [{ type: 'rating', value: v }];
    const seq = symbolSeq(t);
    if (seq) return seq.map((v) => ({ type: 'rating', value: v }));
    return null;
  })();
  if (!one) return null;
  const out = [];
  for (let i = 0; i < mult; i++) out.push(...one);
  return out;
}

const RATING_HEAD = {
  '++': 2, '+': 1, 'o': 0, '○': 0, '0': 0, '-': -1, '−': -1, '--': -2, '−−': -2,
  'sehr gut': 2, 'gut': 1, 'mittel': 0, 'schwach': -1, 'sehr schwach': -2,
};

function splitCols(line) {
  if (line.includes('\t')) return line.split('\t');
  if (line.includes(';')) return line.split(';');
  return null;
}

/** Kopfzeile einer Summen-Tabelle erkennen */
function headerMap(cols, markers) {
  if (cols.filter((c) => /^\s*\d+\s*$/.test(c)).length >= 2) return null; // Datenzeile, keine Kopfzeile
  const map = [];
  let ratingCols = 0;
  cols.forEach((c, i) => {
    const raw = c.trim().toLowerCase().replace(/^"|"$/g, '');
    const n = norm(raw);
    if (raw in RATING_HEAD) { map[i] = { type: 'rating', value: RATING_HEAD[raw] }; ratingCols++; return; }
    if (n in RATING_HEAD) { map[i] = { type: 'rating', value: RATING_HEAD[n] }; ratingCols++; return; }
    if (/^(joker|j|★)/.test(raw) || n.startsWith('joker')) { map[i] = { type: 'joker' }; return; }
    const mk = markers.find((m) => norm(m.short) === n || norm(m.name) === n);
    if (mk) { map[i] = { type: 'marker', value: mk.id }; return; }
    if (n === 'vorname') { map[i] = { type: 'first' }; return; }
    if (n === 'nachname') { map[i] = { type: 'last' }; return; }
    if (/name|schueler|person/.test(n)) { map[i] = { type: 'name' }; return; }
  });
  return ratingCols >= 2 || map.some((m) => m?.type === 'joker' || m?.type === 'marker') ? map : null;
}

/**
 * Text alter Daten lesen.
 * Liefert { mode, rows:[{ lineNo, raw, name, student, date, items:[{type,value}], error }] }
 */
export function parseImport(text, { students = [], markers = [], today = todayKey(), sumsDate = null } = {}) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  const firstCols = splitCols(lines.find((l) => l.trim()) || '');
  const head = firstCols ? headerMap(firstCols, markers) : null;
  const numericRows = lines.filter((l) => {
    const c = splitCols(l);
    return c && c.length >= 6 && c.slice(-5).every((x) => /^\s*\d*\s*$/.test(x));
  }).length;

  // Summen je Person (Excel/CSV)
  if (head || numericRows >= 2) {
    let map = head;
    let start = head ? lines.findIndex((l) => l.trim()) + 1 : 0;
    for (let i = start; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;
      const cols = splitCols(line);
      if (!cols) { rows.push({ lineNo: i + 1, raw: line, error: 'Zeile ohne Spalten' }); continue; }
      let m = map;
      if (!m) {
        // ohne Kopfzeile: Name(n) vorne, dann ++ + ○ − −−
        m = [];
        const k = cols.length - 5;
        for (let j = 0; j < k; j++) m[j] = { type: k === 2 ? (j === 0 ? 'last' : 'first') : 'name' };
        [2, 1, 0, -1, -2].forEach((v, j) => { m[k + j] = { type: 'rating', value: v }; });
      }
      let name = '', first = '', last = '';
      const items = [];
      cols.forEach((c, j) => {
        const spec = m[j];
        const val = c.trim().replace(/^"|"$/g, '');
        if (!spec) return;
        if (spec.type === 'name') name = name ? `${name} ${val}` : val;
        else if (spec.type === 'first') first = val;
        else if (spec.type === 'last') last = val;
        else {
          const n = parseInt(val, 10) || 0;
          for (let x = 0; x < n; x++) items.push(spec.type === 'joker' ? { type: 'joker', value: 1 } : { type: spec.type, value: spec.value });
        }
      });
      if (!name) name = [first, last].filter(Boolean).join(' ');
      if (!name) continue;
      rows.push({ lineNo: i + 1, raw: line, name, student: matchStudent(name, students), date: sumsDate, items });
    }
    return { mode: 'sums', rows };
  }

  // Einzeleinträge
  let date = null;
  lines.forEach((line, i) => {
    const t = line.trim().replace(/(\d+)\s*[x×]\s+(?=\S)/gi, '$1x');
    if (!t) return;
    const d = parseDateLine(t, today);
    if (d) { date = d; return; }
    const colon = t.indexOf(':');
    let namePart, rest;
    if (colon > 0) { namePart = t.slice(0, colon); rest = t.slice(colon + 1); }
    else {
      const tokens = t.split(/\s+/);
      let k = 0;
      while (k < tokens.length && parseToken(tokens[k], markers) === null) k++;
      // zweiteilige Wortwertung „sehr gut“
      if (k > 0 && tokens[k - 1]?.toLowerCase() === 'sehr' && k < tokens.length) k--;
      namePart = tokens.slice(0, k).join(' ');
      rest = tokens.slice(k).join(' ');
    }
    const items = [];
    let bad = [];
    const toks = rest.replace(/sehr\s+gut/gi, 'sehr_gut').replace(/sehr\s+schwach/gi, 'sehr_schwach').split(/[\s,;]+/).filter(Boolean);
    for (const tok of toks) {
      const r = parseToken(tok.replace('_', ' '), markers);
      if (r === null) bad.push(tok); else items.push(...r);
    }
    const name = namePart.trim();
    rows.push({
      lineNo: i + 1, raw: line, name, student: name ? matchStudent(name, students) : null, date, items,
      error: !name ? 'Kein Name erkannt' : bad.length ? `Nicht erkannt: ${bad.join(' ')}` : (!items.length ? 'Keine Wertung erkannt' : null),
    });
  });
  return { mode: 'entries', rows };
}

/* ---------- Demo ---------- */

export function demoCourse() {
  const names = [
    ['Amira', 'Aydin'], ['Ben', 'Brandt'], ['Clara', 'Christensen'], ['David', 'Demir'], ['Ella', 'Engel'],
    ['Finn', 'Fischer'], ['Greta', 'Graf'], ['Hannes', 'Hoffmann'], ['Ida', 'Ivanova'], ['Jonas', 'Jung'],
    ['Kira', 'Kraus'], ['Leon', 'Lindner'], ['Mia', 'Marx'], ['Noah', 'Nowak'], ['Olivia', 'Ott'],
    ['Paul', 'Peters'], ['Tom', 'Mertens'], ['Tom', 'Pohl'], ['Sophie', 'Schulz'], ['Yusuf', 'Yilmaz'],
  ];
  return newCourse('8b Beispiel', {
    subject: 'Mathematik', color: COURSE_COLORS[0], days: [1, 3, 4], jokerPoints: 5,
    students: names.map(([first, last]) => ({ id: uid(), first, last })),
    seat: { on: false, rows: 4, benches: 3, map: {} },
  });
}

/** Zufällige Beispieleinträge der letzten Wochen */
export function demoEntries(course, today = todayKey(), rnd = Math.random) {
  const out = [];
  const days = recentCourseDays(course, today, 14);
  for (const d of days) {
    for (const p of course.students) {
      if (rnd() < 0.45) {
        const r = rnd();
        const v = r < 0.2 ? 2 : r < 0.55 ? 1 : r < 0.8 ? 0 : r < 0.95 ? -1 : -2;
        out.push({ ...makeEntry(course.id, p.id, 'rating', v, d), t: parseKey(d).getTime() + 9 * 3600000, demo: true });
      }
      if (rnd() < 0.05) out.push({ ...makeEntry(course.id, p.id, 'joker', 1, d), t: parseKey(d).getTime() + 10 * 3600000, demo: true });
      if (rnd() < 0.04) out.push({ ...makeEntry(course.id, p.id, 'marker', 'm-ha', d), t: parseKey(d).getTime() + 8 * 3600000, demo: true });
    }
  }
  return out;
}

/* ---------- Sicherung aus LessonObserver übernehmen ---------- */

/** Erkennt eine Sicherungsdatei von LessonObserver (Wertungen in `events` statt `entries`) */
export const isLessonObserverBackup = (obj) =>
  !!obj && Array.isArray(obj.courses) && Array.isArray(obj.events) && !Array.isArray(obj.entries);

/**
 * Wandelt eine LessonObserver-Sicherung in einen Handzeichen-Stand um.
 * Übernimmt Kurse, Personen, Sitzplan (Reihe 0 = vorn → Reihe 1), Kurstage, Joker-Grenze, Fehltage,
 * Wertungen, Joker-Punkte (auch gesammelte mit Anzahl), eingelöste Joker, Marker, Bemerkungen und Einstellungen.
 * Gibt { state, report } zurück; report zählt, was übernommen und was ausgelassen wurde.
 */
export function fromLessonObserver(lo) {
  const base = emptyState();
  const ls = lo.settings || {};
  const markers = (Array.isArray(ls.tags) ? ls.tags : []).map((t) => ({
    id: String(t.id), name: String(t.name || t.short || 'Marker'), short: String(t.short || String(t.name || '').slice(0, 3) || 'M'),
  }));
  const settings = {
    ...base.settings,
    theme: ['light', 'dark', 'system'].includes(ls.theme) ? ls.theme : base.settings.theme,
    closeAfterAction: ls.closeAfter ?? base.settings.closeAfterAction,
    vibrate: ls.haptics ?? base.settings.vibrate,
    wakeLock: !!ls.wake,
    showCourseAvg: !!ls.courseAvg,
    jokerReasons: Array.isArray(ls.jokerReasons) ? ls.jokerReasons.map(String) : base.settings.jokerReasons,
    markers: markers.length ? markers : base.settings.markers,
    lastFileBackup: ls.lastBackup ? new Date(ls.lastBackup).toISOString() : null,
  };
  const size = ls.density === 'kompakt' || (!ls.density && ls.cols === 3) ? 'compact' : ls.density === 'detail' ? 'detail' : 'standard';
  const report = { courses: 0, students: 0, seated: 0, entries: 0, undated: 0, byType: {}, skipped: {}, absences: 0 };
  const absences = {};
  const courses = lo.courses.map((c, i) => {
    const students = (c.students || []).map((p) => ({ id: String(p.id), first: String(p.first || '').trim(), last: String(p.last || '').trim() }));
    const ids = new Set(students.map((p) => p.id));
    const plan = c.plan || {};
    const rows = Math.max(1, Math.min(12, parseInt(plan.rows, 10) || 4));
    const benches = Math.max(1, Math.min(8, parseInt(plan.desks, 10) || 3));
    const map = {};
    for (const [sid, n] of Object.entries(plan.pos || {})) {
      if (!ids.has(sid) || !Number.isInteger(n) || n < 0) continue;
      const r = Math.floor(n / (benches * 2)), k = n % (benches * 2);
      if (r >= rows) continue;
      const key = seatKey(r + 1, Math.floor(k / 2) + 1, k % 2);
      if (!map[key]) { map[key] = sid; report.seated++; }
    }
    const abs = {};
    for (const [d, list] of Object.entries(c.absent || {})) {
      const v = (Array.isArray(list) ? list : []).map(String).filter((id) => ids.has(id));
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && v.length) { abs[d] = v; report.absences += v.length; }
    }
    if (Object.keys(abs).length) absences[c.id] = abs;
    report.courses++;
    report.students += students.length;
    return normalizeCourse({
      id: String(c.id),
      name: c.name || `Kurs ${i + 1}`,
      subject: c.subject || '',
      color: c.color || COURSE_COLORS[i % COURSE_COLORS.length],
      days: (Array.isArray(c.days) ? c.days : []).map((d) => (Number(d) === 0 ? 7 : Number(d))).filter((d) => d >= 1 && d <= 7).sort(),
      jokerPoints: Math.max(1, parseInt(c.jokerEvery, 10) || 5),
      archived: !!c.archived,
      students,
      seat: { on: !!plan.on, rows, benches, map },
      view: { mode: plan.on ? 'seat' : 'list', sort: 'last', size, names: ls.firstOnly === false ? 'full' : 'first' },
    });
  });
  const known = new Map(courses.map((c) => [c.id, new Set(c.students.map((p) => p.id))]));
  const markerIds = new Set(settings.markers.map((m) => m.id));
  const entries = [];
  const skip = (why) => { report.skipped[why] = (report.skipped[why] || 0) + 1; };
  for (const e of lo.events) {
    if (!e || !known.get(String(e.cid))?.has(String(e.sid))) { skip('ohne passenden Kurs oder Person'); continue; }
    const date = typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null;
    const extra = {};
    let type, value;
    if (e.type === 'rate' && [2, 1, 0, -1, -2].includes(Number(e.val))) { type = 'rating'; value = Number(e.val); }
    else if (e.type === 'joker') { type = 'joker'; value = Math.max(1, parseInt(e.n, 10) || 1); if (e.reason) extra.reason = String(e.reason); }
    else if (e.type === 'redeem') { type = 'redeem'; value = 1; }
    else if (e.type === 'tag' && e.tag != null) {
      type = 'marker'; value = String(e.tag);
      if (!markerIds.has(value)) { // Marker wurde in LessonObserver später gelöscht: mit gespeichertem Namen wieder anlegen
        settings.markers.push({ id: value, name: String(e.tn || e.sh || 'Marker'), short: String(e.sh || String(e.tn || 'M').slice(0, 3)) });
        markerIds.add(value);
      }
    }
    else if (e.type === 'note' && String(e.note || '').trim()) { type = 'note'; value = String(e.note).trim(); }
    else { skip(`Typ ${e.type}`); continue; }
    entries.push({
      id: String(e.id || uid()), courseId: String(e.cid), studentId: String(e.sid), type, value, date,
      t: Number.isFinite(e.ts) && e.ts > 0 ? e.ts : (date ? parseKey(date).getTime() + 12 * 3600000 : Date.now()),
      ...extra,
    });
    report.entries++;
    report.byType[type] = (report.byType[type] || 0) + 1;
    if (!date) report.undated++;
  }
  const active = courses.find((c) => c.id === String(ls.activeCourse) && !c.archived) || courses.find((c) => !c.archived);
  const state = migrate({ ...base, settings, courses, entries, absences, ui: { courseId: active?.id || null } });
  return { state, report };
}
