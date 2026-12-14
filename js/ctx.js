// Gemeinsamer Bedienzustand und Aktionen, die mehrere Ansichten nutzen.
import { store, commit, update } from './store.js';
import * as M from './model.js';
import { todayKey, fmtShort } from './util.js';
import { toast, vibrate } from './ui.js';
import * as S from './store.js';

export const ui = {
  tab: 'lesson', // lesson | round | stats | settings
  capture: { mode: 'today' }, // today | date | none
  selecting: false,
  selected: new Set(),
  search: '',
  searchOpen: false,
  focus: false,
  seatEdit: false,
  seatPick: null,
  stats: { period: 'h1', custom: {}, person: null, sort: 'name' },
  lastStamp: null, // { ids, sym, cls }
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

export function selectCourse(id) {
  update((s) => { s.ui.courseId = id; });
  ui.selected.clear();
  ui.selecting = false;
  ui.seatEdit = false;
  ui.stats.person = null;
}

/** Datum für neue Einträge: heute, ein gewähltes Datum oder null (ohne Datum) */
export function captureDate() {
  if (ui.capture.mode === 'date') return ui.capture.date;
  if (ui.capture.mode === 'none') return null;
  return todayKey();
}

export function captureLabel() {
  if (ui.capture.mode === 'none') return 'Ohne Datum';
  if (ui.capture.mode === 'date' && ui.capture.date !== todayKey()) return `Nachtrag ${fmtShort(ui.capture.date)}`;
  return `Heute, ${fmtShort(todayKey())}`;
}

/** Kurzform für schmale Bildschirme */
export function captureShort() {
  if (ui.capture.mode === 'none') return 'ohne Datum';
  if (ui.capture.mode === 'date' && ui.capture.date !== todayKey()) return fmtShort(ui.capture.date);
  return 'Heute';
}

export const isPastCapture = () => ui.capture.mode === 'none' || (ui.capture.mode === 'date' && ui.capture.date !== todayKey());

export function nameMap(c = course()) {
  return M.displayNames(c.students, c.view.names);
}

const personLabel = (c, ids) => {
  if (ids.length === 1) return nameMap(c)[ids[0]];
  return `${ids.length} Personen`;
};

/* ---------- Aktionen ---------- */

function stampFx(ids, sym, cls) {
  ui.lastStamp = { ids, sym, cls, at: Date.now() };
}

export function rate(ids, v, { date = captureDate(), label } = {}) {
  const c = course();
  const r = M.ratingByV(v);
  commit(label || `${r.sym} für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'rating', v, date));
  });
  vibrate(store.state.settings.vibrate);
  stampFx(ids, r.sym, 'v' + String(v).replace('-', 'm'));
  undoToast(`${r.sym} für ${personLabel(c, ids)}${date ? '' : ' (ohne Datum)'}`);
}

export function jokerPoint(ids, reason = '') {
  const c = course();
  const date = captureDate();
  commit(`Joker-Punkt für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'joker', 1, date, reason ? { reason } : {}));
  });
  vibrate(store.state.settings.vibrate);
  stampFx(ids, '★', 'jp');
  // Neuer Joker erreicht?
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
  commit(`${m?.short} für ${personLabel(c, ids)}`, (s) => {
    for (const id of ids) M.addEntry(s, M.makeEntry(c.id, id, 'marker', markerId, captureDate()));
  });
  vibrate(store.state.settings.vibrate);
  stampFx(ids, m?.short || '', 'mk');
  undoToast(`${m?.short} für ${personLabel(c, ids)}`);
}

export function addNote(id, text) {
  const c = course();
  commit(`Bemerkung für ${personLabel(c, [id])}`, (s) => {
    M.addEntry(s, M.makeEntry(c.id, id, 'note', text, captureDate()));
  });
  undoToast('Bemerkung gespeichert');
}

export function toggleAbsent(ids, on, date = captureDate() || todayKey()) {
  const c = course();
  commit(`${personLabel(c, ids)} ${on ? 'abwesend' : 'anwesend'}`, (s) => {
    for (const id of ids) M.setAbsent(s, c.id, id, date, on);
  });
  undoToast(`${personLabel(c, ids)} ${on ? 'abwesend' : 'wieder anwesend'}`);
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

export const isAbsent = (id, date = captureDate()) => M.isAbsent(store.state, course().id, id, date);
