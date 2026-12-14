// Der Flur (links): Kurse wechseln, anlegen, archivierte Kurse; von hier aus Einstellungen, Sicherung, Hilfe.
import * as M from '../model.js';
import { store, update, commit, replaceState, resetAll, listBackups, getBackup, clearBackups, flush } from '../store.js';
import { ui, course, render, selectCourse, activeCourses, undoToast } from '../ctx.js';
import { openCourseEditor } from './course.js';
import { esc, fmtDate, fmtShort, todayKey, uid, plural, WD_SHORT, dateKey, weekday } from '../util.js';
import { icon, h, openPanel, closePanel, confirmDialog, openModal, toast, saveFile, pickFile, $, $$ } from '../ui.js';
import { VERSION } from '../version.js';
import { installState, promptInstall } from '../install.js';

export function openFlur() {
  const api = openPanel({ id: 'flur', side: 'left', title: 'Flur', live: true, render: (body) => {
    const s = store.state;
    const cur = course();
    const wd = weekday(todayKey());
    const act = activeCourses();
    const arch = s.courses.filter((c) => c.archived);
    body.innerHTML = `
      <section>
        <h3>Kurse</h3>
        <div class="doors">${act.map((c) => `<button class="doorcard" data-course="${c.id}" aria-current="${c.id === cur?.id}">
          <span class="dc-color" style="background:${c.color}"></span>
          <span class="dc-main"><b>${esc(c.name)}</b><small>${[c.subject, plural(c.students.length, 'Person', 'Personen'), c.days.length ? c.days.map((d) => WD_SHORT[d]).join(' ') : ''].filter(Boolean).map(esc).join(' · ')}</small></span>
          ${c.days.includes(wd) ? '<span class="dc-today">heute</span>' : ''}
        </button>`).join('') || '<p class="hint">Noch kein Kurs.</p>'}</div>
        <button class="btn" data-f="new">${icon('plus')}Kurs anlegen</button>
        ${arch.length ? `<details class="arch"><summary>Archiviert (${arch.length})</summary>
          ${arch.map((c) => `<div class="archrow"><span class="dc-color" style="background:${c.color}"></span><span>${esc(c.name)}</span>
            <button class="btn sm" data-reactivate="${c.id}">Aktivieren</button><button class="btn sm ghost" data-delcourse="${c.id}" aria-label="${esc(c.name)} endgültig löschen">${icon('trash')}</button></div>`).join('')}
        </details>` : ''}
      </section>
      <section class="flur-links">
        ${installRow()}
        <button class="linkrow" data-f="settings">${icon('settings')}<span>Einstellungen<small>Helligkeit, Bedienung, Halbjahre, Joker-Gründe, Marker</small></span></button>
        <button class="linkrow" data-f="backup">${icon('safe')}<span>Datensicherung<small>${s.settings.lastFileBackup ? `Datei vom ${fmtShort(s.settings.lastFileBackup.slice(0, 10))}` : 'noch keine Sicherungsdatei'}</small></span></button>
        <button class="linkrow" data-f="help">${icon('keyboard')}<span>Bedienung und Tasten<small>So funktioniert der Raum</small></span></button>
      </section>`;
  } });
  const onInstall = () => { if (api.el.isConnected && !api.el.hidden) api.redraw(); else window.removeEventListener('hz-installchange', onInstall); };
  window.addEventListener('hz-installchange', onInstall);
  api.body.addEventListener('click', async (e) => {
    const cb = e.target.closest('[data-course]');
    if (cb) { selectCourse(cb.dataset.course); closePanel(); render(); return; }
    const re = e.target.closest('[data-reactivate]');
    if (re) {
      const c = store.state.courses.find((x) => x.id === re.dataset.reactivate);
      commit(`${c.name} aktiviert`, (s) => { s.courses.find((x) => x.id === c.id).archived = false; });
      toast(`${c.name} ist wieder aktiv`);
      return;
    }
    const dc = e.target.closest('[data-delcourse]');
    if (dc) { deleteCourseFlow(dc.dataset.delcourse); return; }
    const f = e.target.closest('[data-f]')?.dataset.f;
    if (f === 'new') openCourseEditor(null, { back: openFlur });
    if (f === 'settings') openSettings();
    if (f === 'backup') openBackup();
    if (f === 'help') openHelp();
    if (f === 'install') installFlow();
  });
}

function installRow() {
  const st = installState();
  if (st === 'installed') return '';
  const sub = st === 'prompt' ? 'Eigenes Symbol auf dem Startbildschirm, läuft ohne Internet' : 'Anleitung für diesen Browser';
  return `<button class="linkrow install" data-f="install">${icon('download')}<span>App installieren<small>${sub}</small></span></button>`;
}

async function installFlow() {
  const st = installState();
  if (st === 'prompt') {
    const r = await promptInstall();
    if (r === 'accepted') toast('Handzeichen wird installiert. Du findest es gleich auf dem Startbildschirm.');
    return;
  }
  const steps = st === 'ios'
    ? `<ol class="steps">
        <li>Öffne diese Seite in <b>Safari</b> (auf dem iPhone gehen auch Chrome und Edge ab iOS 16.4).</li>
        <li>Tippe auf <b>Teilen</b> (Quadrat mit Pfeil nach oben, unten oder oben in der Leiste).</li>
        <li>Wähle <b>Zum Home-Bildschirm</b> und dann <b>Hinzufügen</b>.</li>
      </ol>`
    : `<ol class="steps">
        <li>Öffne das <b>Menü des Browsers</b> (⋮ oder ⋯).</li>
        <li>Wähle <b>App installieren</b>, <b>Installieren</b> oder <b>Zum Startbildschirm hinzufügen</b>.</li>
      </ol>
      <p class="hint">Fehlt der Eintrag, kann dieser Browser keine Apps installieren (etwa Firefox am Computer). Chrome und Edge können es; auf Android auch Firefox und Samsung Internet.</p>`;
  openModal({ title: 'App installieren', body: `${steps}<p class="hint">Danach startet Handzeichen wie eine eigene App, auch ohne Internet. Deine Daten bleiben dieselben, solange du denselben Browser nutzt.</p>`, foot: '<button class="btn primary" data-close>Verstanden</button>' });
}

export async function deleteCourseFlow(id, after) {
  const c = store.state.courses.find((x) => x.id === id);
  const n = store.state.entries.filter((e) => e.courseId === id).length;
  const ok = await confirmDialog({ title: `${c.name} löschen?`, text: `Der Kurs mit ${plural(c.students.length, 'Person', 'Personen')} und ${plural(n, 'Eintrag', 'Einträgen')} wird gelöscht. Direkt danach lässt sich das noch rückgängig machen.`, ok: 'Kurs löschen', danger: true });
  if (!ok) return;
  commit(`${c.name} gelöscht`, (s) => {
    s.courses = s.courses.filter((x) => x.id !== id);
    s.entries = s.entries.filter((e) => e.courseId !== id);
    delete s.absences[id];
    delete s.rounds[id];
  });
  after?.();
  undoToast(`${c.name} gelöscht`);
}

/* ---------- Einstellungen ---------- */

export function openSettings() {
  const api = openPanel({ id: 'settings', side: 'left', title: 'Einstellungen', back: openFlur, live: true, render: (body) => {
    const st = store.state.settings;
    const sw = (key, title, hint) => `<label class="switch"><span>${title}<small>${hint}</small></span><input type="checkbox" data-set="${key}" ${st[key] ? 'checked' : ''}></label>`;
    body.innerHTML = `
      <section><h3>Helligkeit</h3>
        <div class="seg">${[['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'Wie das Gerät']].map(([k, l]) => `<button data-theme="${k}" aria-pressed="${st.theme === k}">${l}</button>`).join('')}</div></section>
      <section><h3>Bedienung</h3>
        ${sw('closeAfterAction', 'Personen-Leiste nach einer Aktion schließen', 'Nach dem Bewerten in der Leiste einer Person geht sie wieder zu.')}
        ${sw('vibrate', 'Vibration beim Bewerten', 'Nur auf Geräten, die das können.')}
        ${sw('wakeLock', 'Bildschirm anlassen', 'Der Bildschirm geht nicht aus, solange die App offen ist.')}
        ${sw('showCourseAvg', 'Kursdurchschnitt zeigen', 'Im Verlauf einer Person und im Schülerbericht als gestrichelte Linie.')}</section>
      <section><h3>Halbjahre</h3>
        <div class="two">
          <label class="field">1. Halbjahr ab<input type="date" data-term="h1.start" value="${st.terms.h1.start}"></label>
          <label class="field">bis<input type="date" data-term="h1.end" value="${st.terms.h1.end}"></label>
          <label class="field">2. Halbjahr ab<input type="date" data-term="h2.start" value="${st.terms.h2.start}"></label>
          <label class="field">bis<input type="date" data-term="h2.end" value="${st.terms.h2.end}"></label>
        </div>
        <p class="hint">Vorschlag: Schuljahr ab 1. August. Passe die Termine an dein Bundesland an.</p>
        <button class="btn sm" data-a="terms">Vorschlag fürs aktuelle Schuljahr</button></section>
      <section><h3>Gründe für Joker-Punkte</h3>
        <p class="hint">Beim Joker-Punkt kannst du einen Grund wählen. Ohne Gründe fragt die App nicht.</p>
        <div class="ledit">${st.jokerReasons.map((r, i) => `<div class="lrow"><input type="text" value="${esc(r)}" data-reason="${i}" aria-label="Grund ${i + 1}"><button class="iconbtn sm" data-del-reason="${i}" aria-label="Grund löschen">${icon('trash')}</button></div>`).join('')}</div>
        <button class="btn sm" data-a="add-reason">${icon('plus')}Grund</button></section>
      <section><h3>Marker</h3>
        <p class="hint">Eigene Zähler, etwa für fehlende Hausaufgaben. Das Kürzel steht auf dem Pult und im Ring links.</p>
        <div class="ledit">${st.markers.map((m, i) => `<div class="lrow"><input class="short" type="text" maxlength="5" value="${esc(m.short)}" data-mshort="${i}" aria-label="Kürzel"><input type="text" value="${esc(m.name)}" data-mname="${i}" aria-label="Bezeichnung"><button class="iconbtn sm" data-del-marker="${i}" aria-label="Marker ${esc(m.short)} löschen">${icon('trash')}</button></div>`).join('')}</div>
        <button class="btn sm" data-a="add-marker">${icon('plus')}Marker</button></section>
      <section><h3>Version</h3>
        <div class="inline"><span class="num">${VERSION}</span><button class="btn sm" data-a="update">Nach neuer Version suchen</button></div>
        <p class="hint">Die App sucht auch selbst. Deine Daten bleiben bei Updates erhalten.</p></section>`;
  } });
  const body = api.body;
  body.addEventListener('click', async (e) => {
    const t = e.target;
    const th = t.closest('[data-theme]');
    if (th) { update((x) => { x.settings.theme = th.dataset.theme; }); return; }
    const dr = t.closest('[data-del-reason]');
    if (dr) { update((x) => { x.settings.jokerReasons.splice(Number(dr.dataset.delReason), 1); }); return; }
    const dm = t.closest('[data-del-marker]');
    if (dm) {
      const s = store.state;
      const m = s.settings.markers[Number(dm.dataset.delMarker)];
      const used = s.entries.filter((x) => x.type === 'marker' && x.value === m.id).length;
      if (used && !(await confirmDialog({ title: `Marker „${esc(m.short)}“ löschen?`, text: `${plural(used, 'Eintrag', 'Einträge')} mit diesem Marker ${used === 1 ? 'bleibt' : 'bleiben'} erhalten und erscheinen als „gelöschter Marker“.`, ok: 'Löschen', danger: true }))) return;
      update((x) => { x.settings.markers = x.settings.markers.filter((y) => y.id !== m.id); });
      return;
    }
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'terms') { update((x) => { x.settings.terms = M.schoolYearTerms(); }); toast('Halbjahre auf den Vorschlag gesetzt'); }
    if (a === 'add-reason') { update((x) => { x.settings.jokerReasons.push('Neuer Grund'); }); setTimeout(() => { const l = $$('[data-reason]', body).pop(); l?.focus(); l?.select(); }, 0); }
    if (a === 'add-marker') { update((x) => { x.settings.markers.push({ id: 'm-' + uid(), name: 'Neuer Marker', short: 'NEU' }); }); setTimeout(() => { const l = $$('[data-mshort]', body).pop(); l?.focus(); l?.select(); }, 0); }
    if (a === 'update') window.dispatchEvent(new CustomEvent('hz-update-check'));
  });
  body.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.set) { update((x) => { x.settings[t.dataset.set] = t.checked; }); return; }
    if (t.dataset.term) {
      const [hj, k] = t.dataset.term.split('.');
      if (t.value) update((x) => { x.settings.terms[hj][k] = t.value; });
      return;
    }
    if (t.dataset.reason !== undefined) {
      const v = t.value.trim();
      update((x) => { if (v) x.settings.jokerReasons[Number(t.dataset.reason)] = v; else x.settings.jokerReasons.splice(Number(t.dataset.reason), 1); });
    }
    if (t.dataset.mshort !== undefined) { const v = t.value.trim(); if (v) update((x) => { x.settings.markers[Number(t.dataset.mshort)].short = v; }); }
    if (t.dataset.mname !== undefined) { const v = t.value.trim(); if (v) update((x) => { x.settings.markers[Number(t.dataset.mname)].name = v; }); }
  });
}

/* ---------- Datensicherung ---------- */

export function openBackup() {
  const api = openPanel({ id: 'backup', side: 'left', title: 'Datensicherung', back: openFlur, live: true, render: (body) => {
    const st = store.state.settings;
    body.innerHTML = `
      <section><h3>Sicherungsdatei</h3>
        <p>${st.lastFileBackup ? `Zuletzt gespeichert am ${fmtDate(st.lastFileBackup.slice(0, 10))}.` : 'Noch keine Sicherungsdatei gespeichert.'} Mit der Datei holst du deine Daten auf ein anderes Gerät. Nach 7 Tagen ohne Datei erinnert die App dich.</p>
        <div class="acts"><button class="btn primary" data-a="save">${icon('download')}Datei speichern</button><button class="btn" data-a="load">${icon('upload')}Datei laden</button></div></section>
      <section><h3>Automatisch im Gerät</h3>
        <p class="hint">Die letzten 20 Stände und je einer der letzten 14 Tage. Ist der Speicher leer, holt die App den letzten Stand von selbst zurück.</p>
        <div class="backups" data-backups><p class="hint">Wird geladen …</p></div></section>
      <section><h3>Alles löschen</h3>
        <button class="btn danger" data-a="reset">${icon('trash')}Alle Daten löschen</button></section>`;
    fillBackups(body);
  } });
  api.body.addEventListener('click', (e) => {
    const bk = e.target.closest('[data-backup]');
    if (bk) { restoreBackup(bk.dataset.backup); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'save') saveBackupFile();
    if (a === 'load') loadBackupFile();
    if (a === 'reset') resetFlow();
  });
}

async function fillBackups(body) {
  const box = $('[data-backups]', body);
  try {
    const list = await listBackups();
    if (!document.contains(box)) return;
    box.innerHTML = list.length ? list.map((b) => {
      const d = new Date(b.t);
      return `<button class="dayrow" data-backup="${b.id}"><span>${fmtShort(dateKey(d))}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</span><small>${Math.max(1, Math.round(b.size / 1024))} KB, wiederherstellen</small></button>`;
    }).join('') : '<p class="hint">Noch keine automatische Sicherung. Sie entsteht, sobald ein Kurs angelegt ist.</p>';
  } catch {
    box.innerHTML = '<p class="hint">In diesem Browser ist keine automatische Sicherung möglich, zum Beispiel im privaten Modus.</p>';
  }
}

export function saveBackupFile() {
  const s = store.state;
  const data = JSON.stringify({ app: 'Handzeichen', format: 1, version: VERSION, exported: new Date().toISOString(), state: s }, null, 1);
  const now = new Date();
  const name = `Handzeichen-Sicherung_${todayKey()}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.json`;
  saveFile(data, name, 'application/json');
  update((x) => { x.settings.lastFileBackup = new Date().toISOString(); x.settings.backupReminderSnoozed = null; });
  toast(`Sicherungsdatei gespeichert: ${name}`);
}

export async function loadBackupFile() {
  const f = await pickFile('.json,application/json');
  if (!f) return;
  let obj;
  try { obj = JSON.parse(await f.text()); } catch { toast('Die Datei ist keine gültige Sicherungsdatei.'); return; }
  if (M.isLessonObserverBackup(obj)) { await loadLessonObserver(obj); return; }
  const st = obj?.state || (obj?.courses ? obj : null);
  if (!st || !Array.isArray(st.courses)) { toast('In der Datei sind keine Kurse.'); return; }
  const ok = await confirmDialog({ title: 'Sicherung laden?', text: `Die Datei enthält ${plural(st.courses.length, 'Kurs', 'Kurse')} und ${plural((st.entries || []).length, 'Eintrag', 'Einträge')}${obj.exported ? ` (gespeichert am ${fmtDate(obj.exported.slice(0, 10))})` : ''}. Sie ersetzt die Daten auf diesem Gerät. Der jetzige Stand bleibt als automatische Sicherung erhalten.`, ok: 'Laden und ersetzen', danger: true });
  if (!ok) return;
  await flush();
  replaceState(st, 'Sicherungsdatei geladen');
  toast('Sicherungsdatei geladen');
}

export async function loadLessonObserver(obj) {
  const { state: st, report: r } = M.fromLessonObserver(obj);
  const parts = [['rating', 'Wertung', 'Wertungen'], ['joker', 'Joker-Eintrag', 'Joker-Einträge'], ['redeem', 'eingelöster Joker', 'eingelöste Joker'], ['marker', 'Marker', 'Marker'], ['note', 'Bemerkung', 'Bemerkungen']]
    .filter(([k]) => r.byType[k]).map(([k, one, many]) => plural(r.byType[k], one, many));
  const skipped = Object.values(r.skipped).reduce((a, b) => a + b, 0);
  const ok = await confirmDialog({
    title: 'Sicherung aus LessonObserver übernehmen?',
    text: `Die Datei enthält ${plural(r.courses, 'Kurs', 'Kurse')} mit ${plural(r.students, 'Person', 'Personen')}${r.seated ? ` (${r.seated} mit Sitzplatz)` : ''} und ${plural(r.entries, 'Eintrag', 'Einträge')}${parts.length ? `: ${parts.join(', ')}` : ''}.${r.undated ? ` ${plural(r.undated, 'Eintrag hat', 'Einträge haben')} kein Datum und ${r.undated === 1 ? 'zählt' : 'zählen'} in der Auswertung unter „Alles“.` : ''}${skipped ? ` ${plural(skipped, 'Eintrag wird', 'Einträge werden')} ausgelassen.` : ''} Halbjahre bitte danach in den Einstellungen prüfen. Die Daten auf diesem Gerät werden ersetzt; der jetzige Stand bleibt als automatische Sicherung erhalten.`,
    ok: 'Übernehmen und ersetzen', danger: true,
  });
  if (!ok) return;
  await flush();
  replaceState(st, 'Sicherung aus LessonObserver übernommen');
  closePanel({ silent: true });
  toast(`Übernommen: ${plural(r.courses, 'Kurs', 'Kurse')}, ${plural(r.entries, 'Eintrag', 'Einträge')}`);
}

async function restoreBackup(id) {
  const b = await getBackup(id);
  if (!b) return;
  const st = JSON.parse(b.data);
  const ok = await confirmDialog({ title: 'Diesen Stand wiederherstellen?', text: `Stand vom ${new Date(b.t).toLocaleString('de-DE')} mit ${plural(st.courses.length, 'Kurs', 'Kursen')} und ${plural(st.entries.length, 'Eintrag', 'Einträgen')}. Der jetzige Stand wird vorher gesichert.`, ok: 'Wiederherstellen' });
  if (!ok) return;
  await flush();
  replaceState(st, 'Sicherung wiederhergestellt');
  toast('Stand wiederhergestellt. Rückgängig ist möglich.');
}

function resetFlow() {
  const body = h(`<div class="stack"><p>Alle Kurse, Schülerlisten, Einträge und Einstellungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen.</p>
    <label class="switch"><span>Auch automatische Sicherungen löschen<small>Sonst kannst du einen alten Stand später noch zurückholen.</small></span><input type="checkbox" data-all checked></label>
    <label class="field">Zur Bestätigung LÖSCHEN eingeben<input type="text" data-confirm autocomplete="off"></label></div>`);
  const d = openModal({ title: 'Alle Daten löschen?', body, foot: '<button class="btn" data-close>Abbrechen</button><button class="btn danger" data-go>Endgültig löschen</button>' });
  d.foot.querySelector('[data-go]').addEventListener('click', async () => {
    if ($('[data-confirm]', body).value.trim().toUpperCase() !== 'LÖSCHEN') { toast('Bitte LÖSCHEN eingeben.'); return; }
    if ($('[data-all]', body).checked) await clearBackups();
    resetAll();
    d.close();
    closePanel();
    ui.mode = 'normal';
    render();
    toast('Alle Daten gelöscht');
  });
}

/* ---------- Hilfe ---------- */

export function openHelp() {
  openPanel({ id: 'help', side: 'left', title: 'Bedienung und Tasten', back: openFlur, render: (body) => {
    body.innerHTML = `
      <section><h3>Bewerten im Raum</h3>
        <div class="helpring"><svg viewBox="-110 -110 220 220" aria-hidden="true">${['++', '+', '○', '−', '−−', 'fehlt', 'Marker', '★'].map((l, i) => {
          const a = (i * 45 * Math.PI) / 180;
          return `<text x="${(Math.sin(a) * 78).toFixed(1)}" y="${(-Math.cos(a) * 78 + 5).toFixed(1)}" text-anchor="middle">${l}</text>`;
        }).join('')}<circle r="30"/><text y="5" text-anchor="middle" class="c">Name</text></svg></div>
        <p>Halte ein Pult kurz gedrückt, bis der Ring erscheint, und ziehe: nach oben ++, schräg rechts oben +, rechts ○, schräg rechts unten −, nach unten −−. Links unten trägt „fehlt“ ein, links ein Marker, links oben ein Joker-Punkt. Loslassen trägt ein.</p>
        <p>Lässt du nach dem Halten los, ohne zu ziehen, bleibt der Ring offen und du tippst die Wertung an. Kurzes Antippen eines Pults löst nichts aus. In der Mitte öffnest du alles zur Person: Bemerkung, Joker einlösen, Auswertung, Einträge.</p></section>
      <section><h3>Die Tafel unten</h3>
        <p><b>Runde</b>: Die App wählt nacheinander zufällig alle, die heute noch nicht dran waren. <b>Nachtragen</b>: anderer Tag, Strichliste, Import. <b>Auswertung</b>: Zahlen zum Kurs, der Raum zeigt sie mit an. <b>Auswahl</b>: mehrere Pulte antippen oder darüberstreichen und gemeinsam bewerten. Das zählt als ein Schritt beim Rückgängigmachen.</p></section>
      <section><h3>Tasten am PC</h3>
        <dl class="keys">
          <dt><kbd>1</kbd> bis <kbd>5</kbd></dt><dd>++ bis −− für das Pult mit Fokus, die Auswahl, die Person in der Runde oder in der Leiste</dd>
          <dt><kbd>J</kbd></dt><dd>Joker-Punkt</dd>
          <dt><kbd>Z</kbd></dt><dd>Runde beginnen oder beenden</dd>
          <dt><kbd>/</kbd></dt><dd>Namen suchen, mit Enter den Ring öffnen</dd>
          <dt><kbd>Enter</kbd></dt><dd>Ring für das Pult mit Fokus</dd>
          <dt><kbd>Strg</kbd> <kbd>Z</kbd></dt><dd>Rückgängig, bis zu 50 Schritte</dd>
          <dt><kbd>Strg</kbd> <kbd>Y</kbd></dt><dd>Wiederholen</dd>
          <dt><kbd>Esc</kbd></dt><dd>Ring, Leiste oder Modus schließen</dd>
        </dl></section>`;
  } });
}
