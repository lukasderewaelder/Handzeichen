// Reiter „Runde“: zufällige Reihenfolge durch alle, die heute noch nicht bewertet und nicht abwesend sind.
import * as M from '../model.js';
import { store, commit, save } from '../store.js';
import { ui, course, captureDate, nameMap, render, undoToast } from '../ctx.js';
import { esc, todayKey, fmtShort } from '../util.js';
import { icon, toast, vibrate } from '../ui.js';
import { scaleHtml, vcls } from './lesson.js';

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

export function currentRoundId() {
  const c = course();
  if (!c) return null;
  return M.roundQueue(store.state, c, roundDate())[0] || null;
}

export function renderRound(main) {
  const c = course();
  if (!c) { main.innerHTML = '<div class="empty"><h2>Noch kein Kurs</h2><p>Lege unter Unterricht zuerst einen Kurs an.</p></div>'; return; }
  if (!c.students.length) { main.innerHTML = '<div class="empty"><h2>Keine Schülerliste</h2><p>Die Runde braucht mindestens eine Person im Kurs.</p></div>'; return; }
  prepareRound();
  const s = store.state;
  const date = roundDate();
  const names = nameMap(c);
  const queue = M.roundQueue(s, c, date);
  const rated = M.ratedOn(s, c.id, date);
  const absent = (s.absences[c.id]?.[date] || []).filter((id) => c.students.some((p) => p.id === id));
  const total = c.students.length;
  const doneCount = total - queue.length;
  const cur = queue[0] ? c.students.find((p) => p.id === queue[0]) : null;
  const lastValid = last && last.courseId === c.id && last.date === date && s.entries.find((e) => e.id === last.entryId);

  main.innerHTML = `<div class="round">
    <div>
      <div class="pinfo"><span>${date === todayKey() ? 'Heute' : fmtShort(date)}: ${rated.size} bewertet, ${absent.length} abwesend</span><span>${queue.length ? `noch ${queue.length}` : 'fertig'}</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${doneCount}" aria-label="Fortschritt der Runde"><i style="width:${(doneCount / total) * 100}%"></i></div>
    </div>
    ${cur ? `
      <div class="who" aria-live="polite">
        <div class="nm">${esc(names[cur.id])}</div>
        ${c.view.names === 'first' ? `<div class="full">${esc(M.fullName(cur))}</div>` : ''}
      </div>
      ${scaleHtml('', null)}
      <div class="row2">
        <button class="btn" data-r="absent">${icon('absent')}Abwesend</button>
        <button class="btn" data-r="skip">${icon('skip')}Später</button>
      </div>` : `
      <div class="done">
        <h2>Alle sind dran gewesen</h2>
        <p class="hint" style="margin:0">${absent.length ? `Abwesend: ${absent.map((id) => esc(names[id])).join(', ')}.` : 'Niemand ist als abwesend markiert.'} Am nächsten Tag beginnt automatisch eine neue Runde.</p>
        ${absent.length ? '<button class="btn" data-r="review-absent">Abwesende doch bewerten</button>' : ''}
      </div>`}
    ${lastValid ? `<div class="last">
      <div class="lh"><span>Zuletzt <b style="color:var(--ink)">${esc(names[last.studentId])}</b></span><span class="st ${vcls(lastValid.value)}">${M.ratingByV(lastValid.value).sym}</span></div>
      <span class="hint" style="margin-top:-4px">Falsch getippt? Die richtige Wertung ersetzt die alte.</span>
      <div data-replace>${scaleHtml('small', lastValid.value)}</div>
    </div>` : ''}
    <p class="hint kbd-only" style="text-align:center;margin:0">Tasten: 1 bis 5 bewerten, Esc schließt Fenster. Die Reihenfolge ist zufällig und gilt für den ganzen Tag.</p>
  </div>`;

  main.onclick = (e) => {
    const rep = e.target.closest('[data-replace] [data-rate]');
    if (rep && lastValid) { replaceLast(Number(rep.dataset.rate)); return; }
    const r = e.target.closest('[data-rate]');
    if (r && cur) { rateCurrent(Number(r.dataset.rate)); return; }
    const a = e.target.closest('[data-r]')?.dataset.r;
    if (a === 'absent' && cur) {
      commit(`${names[cur.id]} abwesend`, (st) => M.setAbsent(st, c.id, cur.id, date, true));
      undoToast(`${names[cur.id]} abwesend`);
    }
    if (a === 'skip' && cur) { M.skipInRound(store.state, c.id, cur.id); save(); render(); }
    if (a === 'review-absent') {
      commit('Abwesende in die Runde', (st) => { for (const id of absent) M.setAbsent(st, c.id, id, date, false); });
    }
  };
}

export function rateCurrent(v) {
  const c = course();
  const id = currentRoundId();
  if (!id) return false;
  const date = roundDate();
  const names = nameMap(c);
  const e = M.makeEntry(c.id, id, 'rating', v, date, { round: true });
  last = { courseId: c.id, date, studentId: id, entryId: e.id }; // vor commit setzen, commit zeichnet neu
  commit(`Runde: ${M.ratingByV(v).sym} für ${names[id]}`, (st) => { M.addEntry(st, e); });
  vibrate(store.state.settings.vibrate);
  return true;
}

function replaceLast(v) {
  const c = course();
  const names = nameMap(c);
  commit(`Wertung für ${names[last.studentId]} ersetzt`, (st) => {
    const e = st.entries.find((x) => x.id === last.entryId);
    if (e) { e.value = v; e.t = Date.now(); }
  });
  toast(`Ersetzt: ${M.ratingByV(v).sym} für ${names[last.studentId]}`);
}
