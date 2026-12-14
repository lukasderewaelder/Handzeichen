// Bewertungsrunde: zufällige Reihenfolge durch alle, die am Tag noch nicht bewertet und nicht abwesend sind.
import * as M from './model.js';
import { store, commit, save } from './store.js';
import { course, captureDate, nameMap, undoToast, vcls, ui } from './ctx.js';
import { todayKey } from './util.js';
import { toast, vibrate } from './ui.js';

let last = null; // { courseId, date, studentId, entryId }

export const roundDate = () => captureDate() || todayKey();

export function prepareRound() {
  const c = course();
  if (!c) return;
  const date = roundDate();
  const r = store.state.rounds[c.id];
  if (!r || r.date !== date || r.order.length !== c.students.length) {
    M.ensureRound(store.state, c, date); // ohne Verlaufsschritt: nur Reihenfolge
    save();
  }
}

export function roundInfo() {
  const c = course();
  const s = store.state;
  const date = roundDate();
  const queue = M.roundQueue(s, c, date);
  const rated = M.ratedOn(s, c.id, date);
  const absent = (s.absences[c.id]?.[date] || []).filter((id) => c.students.some((p) => p.id === id));
  const lastEntry = last && last.courseId === c.id && last.date === date ? s.entries.find((e) => e.id === last.entryId) : null;
  return { date, queue, current: queue[0] || null, rated, absent, total: c.students.length, last: lastEntry ? { ...last, value: lastEntry.value } : null };
}

/** Noch offene Personen der laufenden Runde (für die Zahl an der Tafel) */
export function roundRemaining() {
  const c = course();
  if (!c || !c.students.length) return 0;
  const r = store.state.rounds[c.id];
  return r && r.date === roundDate() ? M.roundQueue(store.state, c, roundDate()).length : 0;
}

export function rateCurrent(v) {
  const c = course();
  const { current, date } = roundInfo();
  if (!current) return false;
  const names = nameMap(c);
  const e = M.makeEntry(c.id, current, 'rating', v, date, { round: true });
  last = { courseId: c.id, date, studentId: current, entryId: e.id }; // vor commit setzen, commit zeichnet neu
  ui.fx = { ids: [current], sym: M.ratingByV(v).sym, cls: vcls(v), at: Date.now() };
  commit(`Runde: ${M.ratingByV(v).sym} für ${names[current]}`, (st) => { M.addEntry(st, e); });
  vibrate(store.state.settings.vibrate);
  return true;
}

export function replaceLast(v) {
  if (!last) return;
  const c = course();
  const names = nameMap(c);
  commit(`Wertung für ${names[last.studentId]} ersetzt`, (st) => {
    const e = st.entries.find((x) => x.id === last.entryId);
    if (e) { e.value = v; e.t = Date.now(); }
  });
  toast(`Ersetzt: ${M.ratingByV(v).sym} für ${names[last.studentId]}`);
}

export function absentCurrent() {
  const c = course();
  const { current, date } = roundInfo();
  if (!current) return;
  const names = nameMap(c);
  commit(`${names[current]} abwesend`, (st) => M.setAbsent(st, c.id, current, date, true));
  undoToast(`${names[current]} abwesend`);
}

export function skipCurrent() {
  const c = course();
  const { current } = roundInfo();
  if (!current) return;
  M.skipInRound(store.state, c.id, current);
  save();
}

export function absentBackIntoRound() {
  const c = course();
  const { absent, date } = roundInfo();
  commit('Abwesende in die Runde', (st) => { for (const id of absent) M.setAbsent(st, c.id, id, date, false); });
}
