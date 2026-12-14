// Gemeinsamer Bedienzustand und Aktionen, die Raum, Tafel und Seitenleisten nutzen.
import { store, commit, update } from './store.js';
import * as M from './model.js';
import { todayKey, fmtShort, dateKey } from './util.js';
import { toast, vibrate } from './ui.js';
import * as S from './store.js';

export const ui = {
  // Was der Raum gerade tut: normal | select (Auswahl) | round (Runde) | tally (Strichliste) | arrange (Plätze umsetzen)
  mode: 'normal',
  capture: { mode: 'today' }, // today | date | none
  selected: new Set(),
  search: '',
  searchOpen: false,
  focus: false,
  lens: false, // Raum zeigt Auswertungszahlen (solange die Auswertung offen ist)
  stats: { period: 'h1', custom: {}, sort: 'name' },
  tally: null, // { date, type, counts: { sid: { key: n } } }
  arrangePick: null, // { seat } | { tray }
  fx: null, // { ids, sym, cls, at }
};

// Verweise auf Seitenleisten, die app.js einträgt (vermeidet Kreis-Importe)
export const nav = {
  openPerson: () => {},
  openCourseEditor: () => {},
  openBackfill: () => {},
  refreshBoard: () => {},
};

let renderFn = () => {};
export const setRender = (fn) => { renderFn = fn; };
export const render = () => renderFn();

export const state = () => store.state;

export function activeCourses() {
  return store.state.courses.filter((c) => !c.archived);
}

export function course() {
  const s = store.state;
  let c = s.courses.find((x) => x.id === s.ui.courseId && !x.archived);
  if (!c) {
    c = activeCourses()[0] || null;
    if (c && s.ui.courseId !== c.id) s.ui.courseId = c.id;
  }
  return c;
}

export function setMode(mode) {
  ui.mode = mode;
  if (mode !== 'select') ui.selected.clear();
  if (mode !== 'tally') ui.tally = null;
  if (mode !== 'arrange') ui.arrangePick = null;
  render();
}

export function selectCourse(id) {
  update((s) => { s.ui.courseId = id; });
  ui.selected.clear();
  ui.mode = 'normal';
  ui.tally = null;
  ui.arrangePick = null;
  ui.search = '';
  ui.searchOpen = false;
}

/** Datum für neue Einträge: heute, ein gewähltes Datum oder null (ohne Datum) */
export function captureDate() {
  if (ui.capture.mode === 'date') return ui.capture.date;
  if (ui.capture.mode === 'none') return null;
  return todayKey();
}

export function captureLabel() {
  if (ui.capture.mode === 'none') return 'ohne Datum';
  if (ui.capture.mode === 'date' && ui.capture.date !== todayKey()) return `Nachtrag ${fmtShort(ui.capture.date)}`;
  return `Heute, ${fmtShort(todayKey())}`;
}

export const isPastCapture = () => ui.capture.mode === 'none' || (ui.capture.mode === 'date' && ui.capture.date !== todayKey());

export function setCapture(cap) {
  ui.capture = cap.mode === 'date' && cap.date === todayKey() ? { mode: 'today' } : cap;
  render();
}

export function nameMap(c = course()) {
  return M.displayNames(c.students, c.view.names);
}

/** Einträge eines Erfassungstags (ohne Datum: die heute ohne Datum angelegten) */
export function entriesOfCapture(c, date = captureDate()) {
  const today = todayKey();
  return store.state.entries.filter((e) => e.courseId === c.id && (date ? e.date === date : e.date === null && dateKey(new Date(e.t)) === today));
}

const personLabel = (c, ids) => (ids.length === 1 ? nameMap(c)[ids[0]] : `${ids.length} Personen`);

/* ---------- Aktionen ---------- */

function fx(ids, sym, cls) {
  ui.fx = { ids, sym, cls, at: Date.now() };
}

export const vcls = (v) => 'v' + String(v).replace('-', 'm');

export function rate(ids, v, { date = captureDate(), extra = {} } = {}) {
  const c = course();
  const r = M.ratingByV(v);
  fx(ids, r.sym, vcls(v));
  commit(`${r.sym} für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'rating', v, date, extra));
  });
  vibrate(store.state.settings.vibrate);
  undoToast(`${r.sym} für ${personLabel(c, ids)}${date ? '' : ' (ohne Datum)'}`);
}

export function jokerPoint(ids, reason = '') {
  const c = course();
  const date = captureDate();
  fx(ids, '★', 'jp');
  commit(`Joker-Punkt für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'joker', 1, date, reason ? { reason } : {}));
  });
  vibrate(store.state.settings.vibrate);
  if (ids.length === 1) {
    const js = M.jokerState(store.state.entries.filter((e) => e.courseId === c.id && e.studentId === ids[0]), c.jokerPoints);
    if (js.progress === 0 && js.points > 0) { undoToast(`${personLabel(c, ids)} hat einen neuen Joker`); return; }
  }
  undoToast(`Joker-Punkt für ${personLabel(c, ids)}`);
}

export function redeemJoker(id) {
  const c = course();
  commit(`Joker eingelöst (${personLabel(c, [id])})`, (s) => {
    M.addEntry(s, M.makeEntry(c.id, id, 'redeem', 1, captureDate()));
  });
  undoToast(`Joker von ${personLabel(c, [id])} eingelöst`);
}

export function addMarker(ids, markerId) {
  const c = course();
  const m = store.state.settings.markers.find((x) => x.id === markerId);
  fx(ids, m?.short || '', 'mk');
  commit(`${m?.short} für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'marker', markerId, captureDate()));
  });
  vibrate(store.state.settings.vibrate);
  undoToast(`${m?.short} für ${personLabel(c, ids)}`);
}

export function addNote(id, text) {
  const c = course();
  commit(`Bemerkung für ${personLabel(c, [id])}`, (s) => {
    M.addEntry(s, M.makeEntry(c.id, id, 'note', text, captureDate()));
  });
  undoToast('Bemerkung gespeichert');
}

export function toggleAbsent(ids, onoff, date = captureDate() || todayKey()) {
  const c = course();
  commit(`${personLabel(c, ids)} ${onoff ? 'abwesend' : 'anwesend'}`, (s) => {
    for (const id of ids) M.setAbsent(s, c.id, id, date, onoff);
  });
  undoToast(`${personLabel(c, ids)} ${onoff ? 'abwesend' : 'wieder anwesend'}`);
}

export function deleteEntry(entryId) {
  commit('Eintrag gelöscht', (s) => { s.entries = s.entries.filter((e) => e.id !== entryId); });
  undoToast('Eintrag gelöscht');
}

export function changeEntryDate(entryId, date) {
  commit('Datum geändert', (s) => {
    const e = s.entries.find((x) => x.id === entryId);
    if (e) e.date = date || null;
  });
}

export function undoToast(text) {
  toast(text, { action: 'Rückgängig', onAction: () => doUndo() });
}

export function doUndo() {
  const l = S.undo();
  if (l) toast(`Rückgängig: ${l}`);
}

export function doRedo() {
  const l = S.redo();
  if (l) toast(`Wiederholt: ${l}`);
}

export const isAbsent = (id, date = captureDate() || todayKey()) => M.isAbsent(store.state, course().id, id, date);

/** Aktuelles Halbjahr (für Detailangaben auf den Pulten) */
export function termOf(key) {
  const tr = store.state.settings.terms;
  if (key >= tr.h1.start && key <= tr.h1.end) return 'h1';
  if (key >= tr.h2.start && key <= tr.h2.end) return 'h2';
  return 'all';
}
