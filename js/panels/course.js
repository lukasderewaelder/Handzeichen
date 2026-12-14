// Kurs bearbeiten oder anlegen (auf einem Entwurf, gespeichert wird erst mit „Speichern“) und „Raum einrichten“.
import * as M from '../model.js';
import { store, commit, update } from '../store.js';
import { ui, course, render, setMode } from '../ctx.js';
import { esc, uid, clone, clamp, WD_SHORT, plural } from '../util.js';
import { icon, openPanel, closePanel, confirmDialog, toast, $, $$ } from '../ui.js';
import { openExport } from './stats.js';

export function openCourseEditor(id, { back } = {}) {
  const s = store.state;
  const orig = id ? s.courses.find((x) => x.id === id) : null;
  const used = s.courses.map((c) => c.color);
  const draft = orig ? clone(orig) : M.newCourse('', { color: M.COURSE_COLORS.find((c) => !used.includes(c)) || M.COURSE_COLORS[0] });
  let pasteOpen = !orig || !orig.students.length;
  let swap = false;

  const api = openPanel({ id: 'course', title: orig ? 'Kurs bearbeiten' : 'Kurs anlegen', sub: orig ? esc(orig.name) : '', wide: true, back, render: (body) => {
    body.innerHTML = `
      <label class="field">Name des Kurses<input type="text" data-f="name" value="${esc(draft.name)}" placeholder="zum Beispiel 8b" ${orig ? '' : 'autofocus'}></label>
      <label class="field">Fach <small class="hint">freiwillig</small><input type="text" data-f="subject" value="${esc(draft.subject)}" placeholder="zum Beispiel Mathematik"></label>
      <fieldset class="seg-f"><legend>Farbe am Türschild</legend><div class="swatches">${M.COURSE_COLORS.map((col, i) => `<button style="--sw:${col}" data-color="${col}" aria-pressed="${draft.color === col}" aria-label="Farbe ${i + 1}"></button>`).join('')}</div></fieldset>
      <fieldset class="seg-f"><legend>Kurstage <small class="hint">für Vorschläge beim Nachtragen und „heute“ im Flur</small></legend><div class="seg">${[1, 2, 3, 4, 5, 6].map((d) => `<button data-day="${d}" aria-pressed="${draft.days.includes(d)}">${WD_SHORT[d]}</button>`).join('')}</div></fieldset>
      <label class="field">Punkte pro Joker<input type="number" min="1" max="99" inputmode="numeric" data-f="jokerPoints" value="${draft.jokerPoints}" class="narrow"><small class="hint">Gilt auch rückwirkend für schon gesammelte Punkte.</small></label>
      <section>
        <label class="switch"><span>Sitzplan<small>Beim ersten Einschalten setzt die App alle alphabetisch, Reihe 1 an der Tafel.</small></span><input type="checkbox" data-seat-on ${draft.seat.on ? 'checked' : ''}></label>
        ${draft.seat.on ? `<div class="two">
          <label class="field">Reihen (1–12)<input type="number" min="1" max="12" inputmode="numeric" data-seat="rows" value="${draft.seat.rows}"></label>
          <label class="field">Doppelbänke je Reihe (1–8)<input type="number" min="1" max="8" inputmode="numeric" data-seat="benches" value="${draft.seat.benches}"></label>
        </div><p class="hint">${draft.seat.rows * draft.seat.benches * 2} Plätze für ${plural(draft.students.length, 'Person', 'Personen')}. Beim Ändern bleiben vorhandene Plätze erhalten, wer keinen mehr hat, kommt in die Ablage.</p>` : ''}
      </section>
      <section>
        <div class="sechead"><h3>Schülerliste (${draft.students.length})</h3>
          <button class="btn sm" data-sort>A–Z</button>
          <button class="btn sm" data-paste-toggle aria-expanded="${pasteOpen}">${icon('import')}Liste einfügen</button></div>
        <div data-paste ${pasteOpen ? '' : 'hidden'} class="stack">
          <label class="field">Namen, eine Person pro Zeile<textarea data-paste-text rows="6" placeholder="Anna Schmidt&#10;Müller, Ben&#10;oder zwei Spalten aus Excel"></textarea>
            <small class="hint">Erkannt werden „Vorname Nachname“, „Nachname, Vorname“ und zwei Excel-Spalten (ohne Kopfzeile: erst Nachname, dann Vorname).</small></label>
          <div data-paste-preview></div>
          <div class="acts"><button class="btn sm" data-paste-swap>Vor- und Nachname tauschen</button><button class="btn sm primary" data-paste-add>Übernehmen</button></div>
        </div>
        <div class="roster">${draft.students.map((p, i) => `<div class="lrow">
          <input type="text" value="${esc(p.first)}" data-st="${i}" data-k="first" aria-label="Vorname" placeholder="Vorname">
          <input type="text" value="${esc(p.last)}" data-st="${i}" data-k="last" aria-label="Nachname" placeholder="Nachname">
          <button class="iconbtn sm" data-st-del="${i}" aria-label="${esc(M.fullName(p) || 'Person')} entfernen">${icon('trash')}</button></div>`).join('')}</div>
        <button class="btn sm" data-st-add>${icon('plus')}Person</button>
      </section>
      <div class="acts sticky">
        ${orig ? `<button class="btn ghost" data-archive>${icon('archive')}${orig.archived ? 'Aktivieren' : 'Archivieren'}</button><button class="btn ghost danger" data-delete>${icon('trash')}Löschen</button><span class="grow"></span>` : ''}
        <button class="btn primary" data-save>Speichern</button>
      </div>`;
  } });
  const body = api.body;
  const draw = () => api.redraw();
  const previewPaste = () => {
    const list = M.parseStudentList($('[data-paste-text]', body)?.value || '', { swapColumns: swap });
    const box = $('[data-paste-preview]', body);
    if (box) box.innerHTML = list.length ? `<div class="ptable">${list.slice(0, 60).map((p) => `<div class="prow"><span class="pn">${esc(p.first)}</span><span class="pn"><b>${esc(p.last)}</b></span></div>`).join('')}</div>${list.length > 60 ? `<p class="hint">und ${list.length - 60} weitere</p>` : ''}` : '';
    return list;
  };

  body.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.f === 'name' || t.dataset.f === 'subject') draft[t.dataset.f] = t.value;
    if (t.dataset.f === 'jokerPoints') draft.jokerPoints = clamp(parseInt(t.value, 10) || 1, 1, 99);
    if (t.dataset.st !== undefined) draft.students[Number(t.dataset.st)][t.dataset.k] = t.value;
    if (t.matches('[data-paste-text]')) previewPaste();
  });
  body.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-seat-on]')) {
      draft.seat.on = t.checked;
      if (t.checked && !Object.keys(draft.seat.map).length) draft.seat.map = M.autoSeat(draft);
      if (t.checked) draft.view.mode = 'seat';
      draw();
    }
    if (t.dataset.seat) {
      draft.seat[t.dataset.seat] = clamp(parseInt(t.value, 10) || 1, 1, t.dataset.seat === 'rows' ? 12 : 8);
      draft.seat.map = M.resizeSeats(draft.seat.map, draft.seat.rows, draft.seat.benches, draft.students.map((p) => p.id));
      draw();
    }
    if (t.dataset.f === 'jokerPoints') t.value = draft.jokerPoints;
  });
  body.addEventListener('click', async (e) => {
    const t = e.target;
    const col = t.closest('[data-color]');
    if (col) { draft.color = col.dataset.color; $$('[data-color]', body).forEach((b) => b.setAttribute('aria-pressed', b === col)); return; }
    const day = t.closest('[data-day]');
    if (day) {
      const d = Number(day.dataset.day);
      draft.days = draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort();
      day.setAttribute('aria-pressed', draft.days.includes(d));
      return;
    }
    if (t.closest('[data-sort]')) { draft.students = M.sortStudents(draft.students); draw(); return; }
    if (t.closest('[data-paste-toggle]')) { pasteOpen = !pasteOpen; draw(); if (pasteOpen) $('[data-paste-text]', body)?.focus(); return; }
    if (t.closest('[data-paste-swap]')) { swap = !swap; previewPaste(); return; }
    if (t.closest('[data-paste-add]')) {
      const list = previewPaste();
      if (!list.length) { toast('Keine Namen erkannt.'); return; }
      const known = new Set(draft.students.map((p) => M.fullName(p).toLowerCase()));
      let added = 0;
      for (const p of list) {
        if (known.has(M.fullName(p).toLowerCase())) continue;
        draft.students.push({ id: uid(), ...p });
        known.add(M.fullName(p).toLowerCase());
        added++;
      }
      pasteOpen = false;
      draw();
      toast(`${plural(added, 'Person', 'Personen')} übernommen${list.length - added ? `, ${list.length - added} ${list.length - added === 1 ? 'war' : 'waren'} schon da` : ''}`);
      return;
    }
    const del = t.closest('[data-st-del]');
    if (del) { draft.students.splice(Number(del.dataset.stDel), 1); draw(); return; }
    if (t.closest('[data-st-add]')) { draft.students.push({ id: uid(), first: '', last: '' }); draw(); $$('[data-k="first"]', body).pop()?.focus(); return; }
    if (t.closest('[data-save]')) { save(); return; }
    if (t.closest('[data-archive]')) {
      const arch = !orig.archived;
      commit(`${orig.name} ${arch ? 'archiviert' : 'aktiviert'}`, (st) => { st.courses.find((x) => x.id === orig.id).archived = arch; });
      closePanel();
      toast(arch ? `${orig.name} archiviert. Du findest ihn im Flur.` : `${orig.name} ist wieder aktiv`);
      return;
    }
    if (t.closest('[data-delete]')) {
      const { deleteCourseFlow } = await import('./flur.js');
      deleteCourseFlow(orig.id, () => closePanel());
    }
  });

  async function save() {
    draft.name = draft.name.trim();
    if (!draft.name) { toast('Bitte einen Namen für den Kurs eingeben.'); $('[data-f="name"]', body).focus(); return; }
    draft.subject = draft.subject.trim();
    draft.students = draft.students.filter((p) => p.first.trim() || p.last.trim()).map((p) => ({ ...p, first: p.first.trim(), last: p.last.trim() }));
    const ids = new Set(draft.students.map((p) => p.id));
    const removed = orig ? orig.students.filter((p) => !ids.has(p.id)) : [];
    const lost = removed.length ? store.state.entries.filter((x) => x.courseId === orig.id && removed.some((p) => p.id === x.studentId)).length : 0;
    if (lost && !(await confirmDialog({ title: 'Personen entfernen?', text: `${removed.map((p) => esc(M.fullName(p))).join(', ')}: ${plural(lost, 'Eintrag wird', 'Einträge werden')} mit gelöscht. Direkt danach lässt sich das rückgängig machen.`, ok: 'Entfernen', danger: true }))) return;
    draft.seat.map = M.resizeSeats(draft.seat.map, draft.seat.rows, draft.seat.benches, [...ids]);
    commit(orig ? `${draft.name} bearbeitet` : `${draft.name} angelegt`, (st) => {
      if (orig) {
        const i = st.courses.findIndex((x) => x.id === orig.id);
        st.courses[i] = draft;
        if (removed.length) st.entries = st.entries.filter((x) => !(x.courseId === orig.id && removed.some((p) => p.id === x.studentId)));
      } else {
        st.courses.push(draft);
        st.ui.courseId = draft.id;
      }
    });
    closePanel();
    if (!orig) { ui.mode = 'normal'; render(); }
    toast(orig ? 'Kurs gespeichert' : `Kurs „${draft.name}“ angelegt`);
  }
}

/* ---------- Raum einrichten ---------- */

export function openRoomPanel() {
  const c0 = course();
  if (!c0) return;
  const api = openPanel({ id: 'room', title: 'Raum einrichten', sub: esc(c0.name), live: true, render: (body) => {
    const c = course();
    if (!c) { closePanel(); return; }
    const v = c.view;
    const opt = (key, val, label) => `<button data-k="${key}" data-v="${val}" aria-pressed="${v[key] === val}">${label}</button>`;
    body.innerHTML = `
      ${c.seat.on ? `<fieldset class="seg-f"><legend>Anordnung</legend><div class="seg">${opt('mode', 'list', 'Liste')}${opt('mode', 'seat', 'Sitzplan')}</div></fieldset>` : ''}
      ${!c.seat.on || v.mode === 'list' ? `<fieldset class="seg-f"><legend>Reihenfolge</legend><div class="seg wrap">${opt('sort', 'last', 'Nachname')}${opt('sort', 'first', 'Vorname')}${opt('sort', 'stale', 'Länger nicht bewertet')}</div></fieldset>` : ''}
      <fieldset class="seg-f"><legend>Pulte</legend><div class="seg">${opt('size', 'compact', 'Kompakt')}${opt('size', 'standard', 'Standard')}${opt('size', 'detail', 'Detail')}</div>
        <small class="hint">Detail zeigt auf jedem Pult Ø Tendenz, Anzahl und letzte Bewertung im laufenden Halbjahr.</small></fieldset>
      <fieldset class="seg-f"><legend>Namen</legend><div class="seg">${opt('names', 'first', 'Vorname')}${opt('names', 'full', 'Vor- und Nachname')}</div>
        <small class="hint">Gleiche Vornamen unterscheidet die App von selbst, etwa „Tom M.“ und „Tom P.“.</small></fieldset>
      <div class="linklist">
        ${c.seat.on && v.mode === 'seat' ? `<button class="linkrow" data-a="arrange">${icon('move')}<span>Plätze umsetzen<small>Namen auf Plätze ziehen, Ablage für alle ohne Platz</small></span></button>` : ''}
        <button class="linkrow" data-a="edit">${icon('pencil')}<span>Kurs bearbeiten<small>Schülerliste, Kurstage, Joker, Sitzplan an oder aus</small></span></button>
        <button class="linkrow" data-a="export">${icon('download')}<span>Export<small>Schülerbericht, Kursübersicht, Protokoll als PDF oder CSV</small></span></button>
        <button class="linkrow" data-a="focus">${icon('focus')}<span>Fokusmodus<small>nur noch der Raum, ohne Leisten und Tafel</small></span></button>
      </div>`;
  } });
  api.body.addEventListener('click', (e) => {
    const c = course();
    const b = e.target.closest('[data-k]');
    if (b) { update((s) => { s.courses.find((x) => x.id === c.id).view[b.dataset.k] = b.dataset.v; }); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'arrange') { closePanel(); setMode('arrange'); }
    if (a === 'edit') openCourseEditor(c.id, { back: openRoomPanel });
    if (a === 'export') openExport();
    if (a === 'focus') { closePanel(); ui.focus = true; ui.mode = 'normal'; render(); toast('Fokusmodus. Oben rechts beendest du ihn.'); }
  });
}
