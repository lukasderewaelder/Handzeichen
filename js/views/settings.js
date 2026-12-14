// Reiter „Einstellungen“, Kurs bearbeiten, Datensicherung.
import * as M from '../model.js';
import { store, update, commit, replaceState, resetAll, listBackups, getBackup, clearBackups, flush } from '../store.js';
import { ui, course, render, selectCourse, activeCourses } from '../ctx.js';
import { esc, fmtDate, fmtShort, todayKey, uid, clone, clamp, WD_SHORT, dateKey, plural } from '../util.js';
import { icon, h, openDialog, confirmDialog, menuDialog, $, $$, toast, saveFile, pickFile } from '../ui.js';
import { VERSION } from '../version.js';

/* ---------- Seite ---------- */

export function renderSettings(main) {
  const s = store.state;
  const st = s.settings;
  const active = s.courses.filter((c) => !c.archived);
  const archived = s.courses.filter((c) => c.archived);
  const sw = (key, title, hint = '') => `<label class="switch"><span class="txt"><span>${title}</span>${hint ? `<span class="hint">${hint}</span>` : ''}</span><input type="checkbox" data-set="${key}" ${st[key] ? 'checked' : ''}></label>`;
  const lastFile = st.lastFileBackup ? `Letzte Sicherungsdatei: ${fmtDate(st.lastFileBackup.slice(0, 10))}` : 'Noch keine Sicherungsdatei gespeichert';
  main.innerHTML = `<div class="page settings">
    <h2>Einstellungen</h2>

    <section aria-labelledby="s-courses"><h3 id="s-courses">Kurse</h3>
      <div class="course-list">${active.map((c) => `<button class="c" data-course="${c.id}"><span class="dot" style="background:${c.color}"></span><span><b>${esc(c.name)}</b>${c.subject ? ` <span class="hint">${esc(c.subject)}</span>` : ''}</span><span class="meta">${plural(c.students.length, 'Person', 'Personen')}${c.days.length ? `, ${c.days.map((d) => WD_SHORT[d]).join(' ')}` : ''}</span></button>`).join('') || '<p class="hint">Noch keine Kurse.</p>'}</div>
      <button class="btn" data-act="new-course">${icon('plus')}Kurs anlegen</button>
      ${archived.length ? `<h3 style="margin-top:18px">Archiviert</h3><div class="course-list">${archived.map((c) => `<button class="c" data-archived="${c.id}"><span class="dot" style="background:${c.color};opacity:.5"></span><span>${esc(c.name)}</span><span class="meta">${c.students.length} Personen</span></button>`).join('')}</div>` : ''}
    </section>

    <section aria-labelledby="s-look"><h3 id="s-look">Helligkeit</h3>
      <div class="seg" role="group" aria-labelledby="s-look">${[['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'System']].map(([k, l]) => `<button data-theme="${k}" aria-pressed="${st.theme === k}">${l}</button>`).join('')}</div>
    </section>

    <section aria-labelledby="s-use"><h3 id="s-use">Bedienung</h3>
      ${sw('closeAfterAction', 'Fenster nach Aktion schließen', 'Das Personenfenster schließt sich nach dem Bewerten.')}
      ${sw('vibrate', 'Vibration beim Bewerten', 'Nur auf Geräten, die das unterstützen.')}
      ${sw('wakeLock', 'Bildschirm anlassen', 'Der Bildschirm geht nicht aus, solange die App offen ist.')}
      ${sw('showCourseAvg', 'Kursdurchschnitt anzeigen', 'Im Verlauf einer Person und im Schülerbericht als gestrichelte Linie.')}
    </section>

    <section aria-labelledby="s-terms"><h3 id="s-terms">Halbjahre</h3>
      <div class="terms">
        <label class="field">1. Halbjahr Beginn<input type="date" data-term="h1.start" value="${st.terms.h1.start}"></label>
        <label class="field">1. Halbjahr Ende<input type="date" data-term="h1.end" value="${st.terms.h1.end}"></label>
        <label class="field">2. Halbjahr Beginn<input type="date" data-term="h2.start" value="${st.terms.h2.start}"></label>
        <label class="field">2. Halbjahr Ende<input type="date" data-term="h2.end" value="${st.terms.h2.end}"></label>
      </div>
      <p class="hint">Vorgeschlagen ist ein Schuljahr ab 1. August. Passe die Termine an die Ferien deines Bundeslandes an.</p>
      <button class="btn small" data-act="terms-default">Vorschlag für das aktuelle Schuljahr</button>
    </section>

    <section aria-labelledby="s-reasons"><h3 id="s-reasons">Gründe für Joker-Punkte</h3>
      <p class="hint" style="margin:0">Beim Joker-Punkt kannst du einen dieser Gründe wählen. Ohne Gründe wird nicht gefragt.</p>
      <div class="list-edit">${st.jokerReasons.map((r, i) => `<div class="item"><input type="text" value="${esc(r)}" data-reason="${i}" aria-label="Grund ${i + 1}"><button class="iconbtn" data-del-reason="${i}" aria-label="Grund löschen">${icon('trash')}</button></div>`).join('')}</div>
      <button class="btn small" data-act="add-reason">${icon('plus')}Grund hinzufügen</button>
    </section>

    <section aria-labelledby="s-markers"><h3 id="s-markers">Marker</h3>
      <p class="hint" style="margin:0">Eigene Zähler, etwa für fehlende Hausaufgaben. Das Kürzel erscheint auf der Kachel.</p>
      <div class="list-edit">${st.markers.map((m, i) => `<div class="item"><input class="short" type="text" maxlength="5" value="${esc(m.short)}" data-mshort="${i}" aria-label="Kürzel"><input type="text" value="${esc(m.name)}" data-mname="${i}" aria-label="Name"><button class="iconbtn" data-del-marker="${i}" aria-label="Marker löschen">${icon('trash')}</button></div>`).join('')}</div>
      <button class="btn small" data-act="add-marker">${icon('plus')}Marker hinzufügen</button>
    </section>

    <section aria-labelledby="s-backup"><h3 id="s-backup">Datensicherung</h3>
      <p style="margin:0 0 10px">${lastFile}. Mit einer Sicherungsdatei kannst du Daten auf ein anderes Gerät oder in die Android-App übertragen.</p>
      <div class="row">
        <button class="btn" data-act="backup-save">${icon('download')}Sicherungsdatei speichern</button>
        <button class="btn" data-act="backup-load">${icon('upload')}Sicherungsdatei laden</button>
      </div>
      <h3 style="margin-top:18px">Automatische Sicherung im Gerät</h3>
      <p class="hint" style="margin:0 0 8px">Die letzten 20 Stände und je ein Stand der letzten 14 Tage. Ist der normale Speicher leer, holt die App den letzten Stand von selbst zurück.</p>
      <div class="backups" data-backups><p class="hint">Wird geladen …</p></div>
      <h3 style="margin-top:18px">Alles löschen</h3>
      <button class="btn danger" data-act="reset">${icon('trash')}Alle Daten löschen</button>
    </section>

    <section aria-labelledby="s-help"><h3 id="s-help">Tastenkürzel am PC</h3>
      <div class="help-keys">
        <span><span class="kbd">1</span> bis <span class="kbd">5</span></span><span>Wertung ++ bis −− für die geöffnete, ausgewählte oder fokussierte Person</span>
        <span class="kbd">J</span><span>Joker-Punkt</span>
        <span class="kbd">Z</span><span>Bewertungsrunde</span>
        <span class="kbd">/</span><span>Namen suchen</span>
        <span><span class="kbd">Strg</span> <span class="kbd">Z</span></span><span>Rückgängig (bis zu 50 Schritte)</span>
        <span><span class="kbd">Strg</span> <span class="kbd">Y</span></span><span>Wiederholen</span>
      </div>
      <p class="hint">Langes Drücken auf eine Kachel startet die Mehrfachauswahl.</p>
      <h3 style="margin-top:18px">Version</h3>
      <div class="row"><span class="num">${VERSION}</span><button class="btn small" data-act="update-check">Nach neuer Version suchen</button></div>
      <p class="hint">Die App prüft selbst auf neue Versionen. Deine Daten bleiben bei Updates erhalten.</p>
    </section>
  </div>`;
  fillBackups(main);
  bindSettings(main);
}

async function fillBackups(main) {
  const box = $('[data-backups]', main);
  try {
    const list = await listBackups();
    box.innerHTML = list.length ? list.map((b) => {
      const d = new Date(b.t);
      return `<button data-backup="${b.id}"><span>${fmtShort(dateKey(d))} ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span><span class="hint">${Math.max(1, Math.round(b.size / 1024))} KB wiederherstellen</span></button>`;
    }).join('') : '<p class="hint">Noch keine automatische Sicherung. Sie entsteht, sobald ein Kurs angelegt ist.</p>';
  } catch {
    box.innerHTML = '<p class="hint">In diesem Browser ist keine automatische Sicherung möglich (zum Beispiel im privaten Modus).</p>';
  }
}

function bindSettings(main) {
  main.onclick = async (e) => {
    const s = store.state;
    const t = e.target;
    const cbtn = t.closest('[data-course]');
    if (cbtn) return openCourseEditor(cbtn.dataset.course);
    const ab = t.closest('[data-archived]');
    if (ab) return archivedMenu(ab.dataset.archived);
    const th = t.closest('[data-theme]');
    if (th) { update((x) => { x.settings.theme = th.dataset.theme; }); return; }
    const dr = t.closest('[data-del-reason]');
    if (dr) { update((x) => { x.settings.jokerReasons.splice(Number(dr.dataset.delReason), 1); }); return; }
    const dm = t.closest('[data-del-marker]');
    if (dm) {
      const m = s.settings.markers[Number(dm.dataset.delMarker)];
      const used = s.entries.filter((x) => x.type === 'marker' && x.value === m.id).length;
      if (used && !(await confirmDialog({ title: `Marker „${m.short}“ löschen?`, text: `${used} Einträge mit diesem Marker bleiben erhalten, erscheinen aber als „gelöschter Marker“.`, ok: 'Löschen', danger: true }))) return;
      update((x) => { x.settings.markers = x.settings.markers.filter((y) => y.id !== m.id); });
      return;
    }
    const bk = t.closest('[data-backup]');
    if (bk) return restoreBackup(bk.dataset.backup);
    const act = t.closest('[data-act]')?.dataset.act;
    switch (act) {
      case 'new-course': openCourseEditor(null); break;
      case 'terms-default': update((x) => { x.settings.terms = M.schoolYearTerms(); }); toast('Halbjahre auf den Vorschlag gesetzt'); break;
      case 'add-reason': update((x) => { x.settings.jokerReasons.push('Neuer Grund'); }); setTimeout(() => { const l = $$('[data-reason]', main).pop(); l?.focus(); l?.select(); }, 0); break;
      case 'add-marker': update((x) => { x.settings.markers.push({ id: 'm-' + uid(), name: 'Neuer Marker', short: 'NEU' }); }); setTimeout(() => { const l = $$('[data-mname]', main).pop(); l?.focus(); l?.select(); }, 0); break;
      case 'backup-save': saveBackupFile(); break;
      case 'backup-load': loadBackupFile(); break;
      case 'reset': resetFlow(); break;
      case 'update-check': window.dispatchEvent(new CustomEvent('hz-update-check')); break;
      default: break;
    }
  };
  main.onchange = (e) => {
    const t = e.target;
    if (t.dataset.set) { update((x) => { x.settings[t.dataset.set] = t.checked; }); return; }
    if (t.dataset.term) {
      const [hj, k] = t.dataset.term.split('.');
      if (!t.value) return;
      update((x) => { x.settings.terms[hj][k] = t.value; });
      return;
    }
    if (t.dataset.reason !== undefined) {
      const v = t.value.trim();
      update((x) => { if (v) x.settings.jokerReasons[Number(t.dataset.reason)] = v; else x.settings.jokerReasons.splice(Number(t.dataset.reason), 1); });
    }
    if (t.dataset.mshort !== undefined) { const v = t.value.trim(); if (v) update((x) => { x.settings.markers[Number(t.dataset.mshort)].short = v; }); }
    if (t.dataset.mname !== undefined) { const v = t.value.trim(); if (v) update((x) => { x.settings.markers[Number(t.dataset.mname)].name = v; }); }
  };
}

async function archivedMenu(id) {
  const c = store.state.courses.find((x) => x.id === id);
  const it = await menuDialog({ title: c.name, items: [
    { label: 'Wieder aktivieren', icon: 'round', a: 'activate' },
    { label: 'Bearbeiten', icon: 'pencil', a: 'edit' },
    '-',
    { label: 'Endgültig löschen', icon: 'trash', a: 'delete' },
  ] });
  if (!it) return;
  if (it.a === 'activate') { commit(`${c.name} aktiviert`, (s) => { s.courses.find((x) => x.id === id).archived = false; }); toast(`${c.name} ist wieder aktiv`); }
  if (it.a === 'edit') openCourseEditor(id);
  if (it.a === 'delete') deleteCourseFlow(id);
}

async function deleteCourseFlow(id, after) {
  const c = store.state.courses.find((x) => x.id === id);
  const n = store.state.entries.filter((e) => e.courseId === id).length;
  const ok = await confirmDialog({ title: `${c.name} löschen?`, text: `Der Kurs mit ${c.students.length} Personen und ${n} Einträgen wird gelöscht. Direkt danach lässt sich das noch rückgängig machen.`, ok: 'Kurs löschen', danger: true });
  if (!ok) return;
  commit(`${c.name} gelöscht`, (s) => {
    s.courses = s.courses.filter((x) => x.id !== id);
    s.entries = s.entries.filter((e) => e.courseId !== id);
    delete s.absences[id];
    delete s.rounds[id];
  });
  after?.();
  const { undoToast } = await import('../ctx.js');
  undoToast(`${c.name} gelöscht`);
}

/* ---------- Kurs bearbeiten ---------- */

export function openCourseEditor(id) {
  const s = store.state;
  const orig = id ? s.courses.find((x) => x.id === id) : null;
  const usedColors = s.courses.map((c) => c.color);
  const draft = orig ? clone(orig) : M.newCourse('', { color: M.COURSE_COLORS.find((c) => !usedColors.includes(c)) || M.COURSE_COLORS[0] });
  const body = h('<div style="display:grid;gap:16px"></div>');
  const d = openDialog({ title: orig ? 'Kurs bearbeiten' : 'Kurs anlegen', body, wide: true,
    foot: `${orig ? `<button class="btn ghost" data-archive>${orig.archived ? 'Aktivieren' : 'Archivieren'}</button><button class="btn ghost danger" data-delete>Löschen</button><span style="flex:1"></span>` : ''}<button class="btn" data-close>Abbrechen</button><button class="btn primary" data-save>Speichern</button>` });
  let pasteOpen = !orig;

  const draw = () => {
    body.innerHTML = `
      <label class="field">Name des Kurses<input type="text" data-f="name" value="${esc(draft.name)}" placeholder="zum Beispiel 8b" required></label>
      <label class="field"><span>Fach <span class="hint">optional</span></span><input type="text" data-f="subject" value="${esc(draft.subject)}" placeholder="zum Beispiel Mathematik"></label>
      <div class="field"><span>Farbe</span><div class="swatches">${M.COURSE_COLORS.map((col) => `<button style="background:${col}" data-color="${col}" aria-pressed="${draft.color === col}" aria-label="Farbe ${col}"></button>`).join('')}</div></div>
      <div class="field"><span>Kurstage <span class="hint">für Vorschläge beim Nachtragen</span></span><div class="days">${[1, 2, 3, 4, 5, 6].map((dd) => `<button data-day="${dd}" aria-pressed="${draft.days.includes(dd)}">${WD_SHORT[dd]}</button>`).join('')}</div></div>
      <label class="field">Punkte pro Joker<input type="number" min="1" max="99" data-f="jokerPoints" value="${draft.jokerPoints}" style="max-width:120px"><span class="hint">Gilt auch rückwirkend für schon gesammelte Punkte.</span></label>
      <div>
        <label class="switch"><span class="txt"><span>Sitzplan</span><span class="hint">Beim ersten Einschalten werden alle alphabetisch verteilt.</span></span><input type="checkbox" data-seat-on ${draft.seat.on ? 'checked' : ''}></label>
        ${draft.seat.on ? `<div style="display:flex;gap:12px;flex-wrap:wrap">
          <label class="field">Reihen (1–12)<input type="number" min="1" max="12" data-seat="rows" value="${draft.seat.rows}" style="max-width:110px"></label>
          <label class="field">Doppelbänke je Reihe (1–8)<input type="number" min="1" max="8" data-seat="benches" value="${draft.seat.benches}" style="max-width:110px"></label>
          <button class="btn small" data-seat-auto style="align-self:end">Alphabetisch neu verteilen</button>
        </div><p class="hint" style="margin:6px 0 0">${draft.seat.rows * draft.seat.benches * 2} Plätze für ${draft.students.length} Personen. Beim Ändern bleiben vorhandene Plätze erhalten.</p>` : ''}
      </div>
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <h3 style="margin:0;flex:1;font-size:var(--fs-m)">Schülerliste (${draft.students.length})</h3>
          <button class="btn small" data-sort>A–Z sortieren</button>
          <button class="btn small" data-paste-toggle aria-expanded="${pasteOpen}">${icon('import')}Liste einfügen</button>
        </div>
        <div data-paste ${pasteOpen ? '' : 'hidden'} style="display:grid;gap:8px;margin-bottom:12px">
          <label class="field">Namen, eine Person pro Zeile<textarea data-paste-text placeholder="Anna Schmidt&#10;Müller, Ben&#10;oder zwei Spalten aus Excel"></textarea>
          <span class="hint">Erkannt werden „Vorname Nachname“, „Nachname, Vorname“ und zwei Excel-Spalten (ohne Kopfzeile: erst Nachname, dann Vorname).</span></label>
          <div data-paste-preview></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" data-paste-swap>Vor- und Nachname tauschen</button><button class="btn small primary" data-paste-add>Übernehmen</button></div>
        </div>
        <div class="roster">${draft.students.map((p, i) => `<div class="item">
          <input type="text" value="${esc(p.first)}" data-st="${i}" data-k="first" aria-label="Vorname" placeholder="Vorname">
          <input type="text" value="${esc(p.last)}" data-st="${i}" data-k="last" aria-label="Nachname" placeholder="Nachname">
          <button class="iconbtn" data-st-del="${i}" aria-label="${esc(M.fullName(p) || 'Person')} entfernen">${icon('trash')}</button></div>`).join('')}</div>
        <button class="btn small" data-st-add style="margin-top:8px">${icon('plus')}Person hinzufügen</button>
      </div>`;
  };
  let swap = false;
  const previewPaste = () => {
    const txt = $('[data-paste-text]', body)?.value || '';
    const list = M.parseStudentList(txt, { swapColumns: swap });
    const box = $('[data-paste-preview]', body);
    if (!box) return list;
    box.innerHTML = list.length ? `<table class="preview-table"><thead><tr><th>Vorname</th><th>Nachname</th></tr></thead><tbody>${list.slice(0, 60).map((p) => `<tr><td>${esc(p.first)}</td><td>${esc(p.last)}</td></tr>`).join('')}</tbody></table>${list.length > 60 ? `<p class="hint">und ${list.length - 60} weitere</p>` : ''}` : '';
    return list;
  };
  draw();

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
      const lim = t.dataset.seat === 'rows' ? 12 : 8;
      draft.seat[t.dataset.seat] = clamp(parseInt(t.value, 10) || 1, 1, lim);
      draft.seat.map = M.resizeSeats(draft.seat.map, draft.seat.rows, draft.seat.benches, draft.students.map((p) => p.id));
      draw();
    }
    if (t.dataset.f === 'jokerPoints') t.value = draft.jokerPoints;
  });
  body.addEventListener('click', (e) => {
    const t = e.target;
    const col = t.closest('[data-color]');
    if (col) { draft.color = col.dataset.color; $$('[data-color]', body).forEach((b) => b.setAttribute('aria-pressed', b === col)); return; }
    const day = t.closest('[data-day]');
    if (day) {
      const dd = Number(day.dataset.day);
      draft.days = draft.days.includes(dd) ? draft.days.filter((x) => x !== dd) : [...draft.days, dd].sort();
      day.setAttribute('aria-pressed', draft.days.includes(dd));
      return;
    }
    if (t.closest('[data-seat-auto]')) { draft.seat.map = M.autoSeat(draft); toast('Alphabetisch verteilt. Wirksam nach dem Speichern.'); return; }
    if (t.closest('[data-sort]')) { draft.students = M.sortStudents(draft.students); draw(); return; }
    if (t.closest('[data-paste-toggle]')) { pasteOpen = !pasteOpen; draw(); if (pasteOpen) $('[data-paste-text]', body)?.focus(); return; }
    if (t.closest('[data-paste-swap]')) { swap = !swap; previewPaste(); return; }
    if (t.closest('[data-paste-add]')) {
      const list = previewPaste();
      if (!list.length) return toast('Keine Namen erkannt.');
      const known = new Set(draft.students.map((p) => M.fullName(p).toLowerCase()));
      let added = 0;
      for (const p of list) {
        if (known.has(M.fullName(p).toLowerCase())) continue;
        draft.students.push({ id: uid(), ...p });
        added++;
      }
      pasteOpen = false;
      draw();
      toast(`${plural(added, 'Person', 'Personen')} hinzugefügt${list.length - added ? `, ${plural(list.length - added, 'war', 'waren')} schon da` : ''}`);
      return;
    }
    const del = t.closest('[data-st-del]');
    if (del) { draft.students.splice(Number(del.dataset.stDel), 1); draw(); return; }
    if (t.closest('[data-st-add]')) {
      draft.students.push({ id: uid(), first: '', last: '' });
      draw();
      $$('[data-k="first"]', body).pop()?.focus();
    }
  });
  d.foot.addEventListener('click', async (e) => {
    if (e.target.closest('[data-save]')) {
      draft.name = draft.name.trim();
      if (!draft.name) { toast('Bitte einen Namen für den Kurs eingeben.'); $('[data-f="name"]', body).focus(); return; }
      draft.students = draft.students.filter((p) => p.first.trim() || p.last.trim()).map((p) => ({ ...p, first: p.first.trim(), last: p.last.trim() }));
      const ids = new Set(draft.students.map((p) => p.id));
      const removed = orig ? orig.students.filter((p) => !ids.has(p.id)) : [];
      const lost = removed.length ? s.entries.filter((x) => x.courseId === orig.id && removed.some((p) => p.id === x.studentId)).length : 0;
      if (lost && !(await confirmDialog({ title: 'Personen entfernen?', text: `${removed.map((p) => esc(M.fullName(p))).join(', ')}: ${lost} Einträge werden mit gelöscht. Direkt danach lässt sich das rückgängig machen.`, ok: 'Entfernen', danger: true }))) return;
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
      d.close();
      toast(orig ? 'Kurs gespeichert' : `Kurs „${draft.name}“ angelegt`);
      if (!orig) { ui.tab = 'lesson'; render(); }
    }
    if (e.target.closest('[data-archive]')) {
      const arch = !orig.archived;
      commit(`${orig.name} ${arch ? 'archiviert' : 'aktiviert'}`, (st) => { st.courses.find((x) => x.id === orig.id).archived = arch; });
      d.close();
      toast(arch ? `${orig.name} archiviert. Du findest ihn unter Einstellungen.` : `${orig.name} ist wieder aktiv`);
    }
    if (e.target.closest('[data-delete]')) deleteCourseFlow(orig.id, () => d.close());
  });
  if (!orig) setTimeout(() => $('[data-f="name"]', body)?.focus(), 30);
}

/* ---------- Datensicherung ---------- */

export function saveBackupFile() {
  const s = store.state;
  const data = JSON.stringify({ app: 'Handzeichen', format: 1, version: VERSION, exported: new Date().toISOString(), state: s }, null, 1);
  const stamp = new Date();
  const name = `Handzeichen-Sicherung_${todayKey()}_${String(stamp.getHours()).padStart(2, '0')}${String(stamp.getMinutes()).padStart(2, '0')}.json`;
  saveFile(data, name, 'application/json');
  update((x) => { x.settings.lastFileBackup = new Date().toISOString(); x.settings.backupReminderSnoozed = null; });
  toast(`Sicherungsdatei gespeichert: ${name}`);
}

export async function loadBackupFile() {
  const f = await pickFile('.json,application/json');
  if (!f) return;
  let obj;
  try { obj = JSON.parse(await f.text()); } catch { toast('Die Datei ist keine gültige Sicherungsdatei.'); return; }
  const st = obj?.state || (obj?.courses ? obj : null);
  if (!st || !Array.isArray(st.courses)) { toast('In der Datei wurden keine Kurse gefunden.'); return; }
  const n = st.courses.length, e = (st.entries || []).length;
  const ok = await confirmDialog({ title: 'Sicherung laden?', text: `Die Datei enthält ${n} Kurse und ${e} Einträge${obj.exported ? ` (gespeichert am ${fmtDate(obj.exported.slice(0, 10))})` : ''}. Sie ersetzt die Daten auf diesem Gerät. Der jetzige Stand bleibt als automatische Sicherung erhalten.`, ok: 'Laden und ersetzen', danger: true });
  if (!ok) return;
  await flush();
  replaceState(st, 'Sicherungsdatei geladen');
  toast('Sicherungsdatei geladen');
}

async function restoreBackup(id) {
  const b = await getBackup(id);
  if (!b) return;
  const st = JSON.parse(b.data);
  const ok = await confirmDialog({ title: 'Diesen Stand wiederherstellen?', text: `Stand vom ${new Date(b.t).toLocaleString('de-DE')} mit ${st.courses.length} Kursen und ${st.entries.length} Einträgen. Der jetzige Stand wird vorher gesichert.`, ok: 'Wiederherstellen' });
  if (!ok) return;
  await flush();
  replaceState(st, 'Sicherung wiederhergestellt');
  toast('Stand wiederhergestellt. Rückgängig ist möglich.');
}

async function resetFlow() {
  const body = h(`<div style="display:grid;gap:12px"><p style="margin:0">Alle Kurse, Schülerlisten, Einträge und Einstellungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen.</p>
    <label class="switch"><span class="txt"><span>Auch automatische Sicherungen löschen</span><span class="hint">Sonst kannst du einen alten Stand später noch wiederherstellen.</span></span><input type="checkbox" data-all checked></label>
    <label class="field">Zur Bestätigung LÖSCHEN eingeben<input type="text" data-confirm autocomplete="off"></label></div>`);
  const d = openDialog({ title: 'Alle Daten löschen?', body, foot: '<button class="btn" data-close>Abbrechen</button><button class="btn danger solid" data-go>Endgültig löschen</button>' });
  d.foot.querySelector('[data-go]').addEventListener('click', async () => {
    if ($('[data-confirm]', body).value.trim().toUpperCase() !== 'LÖSCHEN') { toast('Bitte LÖSCHEN eingeben.'); return; }
    if ($('[data-all]', body).checked) await clearBackups();
    resetAll();
    d.close();
    ui.tab = 'lesson';
    render();
    toast('Alle Daten gelöscht');
  });
}

export { activeCourses, selectCourse, course };
