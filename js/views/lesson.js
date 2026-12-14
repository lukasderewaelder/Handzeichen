// Reiter „Unterricht“: Kacheln oder Sitzplan, Personenfenster, Mehrfachauswahl.
import * as M from '../model.js';
import { store, update, commit, on } from '../store.js';
import { ui, course, captureDate, nameMap, rate, jokerPoint, redeemJoker, addMarker, addNote, toggleAbsent, deleteEntry, render, isPastCapture, captureLabel } from '../ctx.js';
import { esc, fmtShort, fmtNum, todayKey, collator, norm } from '../util.js';
import { icon, h, openDialog, $, $$, topDialog, menuDialog, toast } from '../ui.js';
import { openCourseEditor } from './settings.js';
import { openCaptureSheet } from './capture.js';

export const vcls = (v) => 'v' + String(v).replace('-', 'm');

export function stampHtml(e, markers) {
  if (e.type === 'rating') return `<span class="st ${vcls(e.value)}">${M.ratingByV(e.value).sym}</span>`;
  if (e.type === 'joker') return '<span class="st jp" title="Joker-Punkt">★</span>';
  if (e.type === 'redeem') return '<span class="st jp" title="Joker eingelöst">J✓</span>';
  if (e.type === 'marker') return `<span class="st mk">${esc(markers.find((m) => m.id === e.value)?.short || '?')}</span>`;
  return '';
}

export function scaleHtml(cls = '', current = null) {
  return `<div class="scale ${cls}" role="group" aria-label="Wertung">${M.RATINGS.map((r) =>
    `<button class="${vcls(r.v)}${current === r.v ? ' current' : ''}" data-rate="${r.v}" aria-label="${r.sym} ${r.label} (Taste ${r.key})">${r.sym}</button>`).join('')}</div>`;
}

/* ---------- Haupt-Render ---------- */

export function renderLesson(main) {
  const c = course();
  if (!c) { main.innerHTML = emptyHtml(); bindEmpty(main); return; }
  const s = store.state;
  const date = captureDate();
  const names = nameMap(c);
  const seatMode = c.seat.on && c.view.mode === 'seat';

  // Einträge des Erfassungstags je Person
  const today = new Map(c.students.map((p) => [p.id, []]));
  const jokerEntries = new Map(c.students.map((p) => [p.id, []]));
  for (const e of s.entries) {
    if (e.courseId !== c.id || !today.has(e.studentId)) continue;
    if (e.type === 'joker' || e.type === 'redeem') jokerEntries.get(e.studentId).push(e);
    if (e.date === date && e.type !== 'note') today.get(e.studentId).push(e);
  }
  const absentSet = new Set(date ? (s.absences[c.id]?.[date] || []) : []);
  const ctxTile = { c, names, today, jokerEntries, absentSet, detail: c.view.size === 'detail' ? detailStats(c) : null };

  main.innerHTML = `
    ${bannersHtml(c)}
    <div class="toolbar" role="toolbar" aria-label="Ansicht">
      ${c.seat.on ? `<div class="seg hide-focus" role="group" aria-label="Darstellung">
        <button data-mode="list" aria-pressed="${!seatMode}">${icon('list')}<span>Liste</span></button>
        <button data-mode="seat" aria-pressed="${seatMode}">${icon('seat')}<span>Sitzplan</span></button>
      </div>` : ''}
      ${ui.searchOpen || ui.search ? `<label class="search">${icon('search')}<span class="sr-only">Namen suchen</span><input type="search" id="search" value="${esc(ui.search)}" placeholder="Namen suchen" autocomplete="off"><button class="iconbtn" data-act="search-close" aria-label="Suche schließen" style="width:32px;height:32px">${icon('x')}</button></label>`
        : `<span class="grow"></span><button class="tbtn" data-act="search" aria-label="Namen suchen (Taste /)">${icon('search')}</button>`}
      ${seatMode ? `<button class="tbtn hide-focus" data-act="seat-edit" aria-pressed="${ui.seatEdit}">${icon('move')}<span>Plätze</span></button>` : ''}
      <button class="tbtn hide-focus" data-act="view" aria-label="Ansicht einstellen">${icon('sliders')}</button>
      <button class="tbtn" data-act="select" aria-pressed="${ui.selecting}">${icon('select')}<span>Auswählen</span></button>
    </div>
    <div id="board-area">${seatMode ? seatHtml(ctxTile) : tilesHtml(ctxTile)}</div>
    ${ui.selecting ? selbarHtml() : ''}
  `;
  main.classList.toggle('selecting', ui.selecting);
  bindLesson(main, c);
  playStamp(main);
}

function detailStats(c) {
  const t = M.periodRange(termOf(todayKey()), store.state.settings) ;
  const cs = M.courseStats(store.state, c, t);
  const lr = M.lastRated(store.state, c.id);
  return { cs, lr };
}

export function termOf(key) {
  const tr = store.state.settings.terms;
  if (key >= tr.h1.start && key <= tr.h1.end) return 'h1';
  if (key >= tr.h2.start && key <= tr.h2.end) return 'h2';
  return 'all';
}

function bannersHtml(c) {
  const s = store.state;
  const out = [];
  if (isPastCapture()) {
    out.push(`<div class="banner">${icon('calendar')}<span>Neue Einträge: <b>${esc(captureLabel())}</b></span><button data-act="capture-today">Zurück zu heute</button></div>`);
  }
  if (store.restoredFromBackup) {
    out.push(`<div class="banner info"><span>Der Speicher war leer. Der letzte automatisch gesicherte Stand wurde wiederhergestellt.</span><button data-act="dismiss-restore">OK</button></div>`);
  }
  if (M.needsBackupReminder(s.settings, todayKey(), M.firstDataDay(s)) && !ui.focus) {
    const last = s.settings.lastFileBackup;
    out.push(`<div class="banner"><span>${last ? `Letzte Sicherungsdatei vom ${fmtShort(last.slice(0, 10))}.` : 'Noch keine Sicherungsdatei gespeichert.'} Eine Datei schützt vor Datenverlust, wenn das Gerät wechselt.</span><button data-act="backup-now">Sichern</button><button data-act="backup-later">Später</button></div>`);
  }
  return out.join('');
}

function filterIds(c, names) {
  const q = norm(ui.search);
  if (!q) return null;
  return new Set(c.students.filter((p) => norm(`${p.first} ${p.last} ${names[p.id]}`).includes(q)).map((p) => p.id));
}

function tileInner(p, x) {
  const { names, today, jokerEntries, absentSet, detail, c } = x;
  const absent = absentSet.has(p.id);
  const ents = today.get(p.id);
  const js = M.jokerState(jokerEntries.get(p.id), c.jokerPoints);
  const markers = store.state.settings.markers;
  let meta = '';
  if (detail) {
    const st = detail.cs.per[p.id];
    const lr = detail.lr[p.id];
    meta = `<span class="meta"><span><b>${st.n}</b> Wert.</span><span>Ø <b class="${st.n < 3 ? 'pale' : ''}">${st.avg == null ? '–' : fmtNum(st.avg)}</b></span><span>${lr && lr.date !== '0000-00-00' ? fmtShort(lr.date) : 'nie'}</span></span>`;
  }
  return `
    ${ui.selecting ? `<span class="check">${ui.selected.has(p.id) ? icon('check') : ''}</span>` : ''}
    ${js.available ? `<span class="jk" aria-label="${js.available} Joker verfügbar">★${js.available > 1 ? js.available : ''}</span>` : ''}
    <span class="nm">${esc(names[p.id])}</span>
    ${meta}
    ${absent ? '<span class="abs-tag">abwesend</span>' : `<span class="stamps">${ents.slice(-10).map((e) => stampHtml(e, markers)).join('')}</span>`}`;
}

function tilesHtml(x) {
  const { c, names, absentSet } = x;
  const filter = filterIds(c, names);
  const list = M.orderStudents(store.state, c, c.view.sort).filter((p) => !filter || filter.has(p.id));
  if (!c.students.length) {
    return `<div class="empty"><h2>Noch keine Schülerliste</h2><p>Füge Namen einzeln hinzu oder füge eine ganze Liste ein, zum Beispiel aus Excel.</p><button class="btn primary" data-act="edit-course">${icon('plus')}Schülerliste anlegen</button></div>`;
  }
  if (!list.length) return `<p class="hint" style="padding:16px">Kein Name passt zu „${esc(ui.search)}“.</p>`;
  return `<div class="tiles size-${c.view.size}">${list.map((p) => {
    const sel = ui.selected.has(p.id);
    return `<button class="tile${absentSet.has(p.id) ? ' absent' : ''}${sel ? ' sel' : ''}" data-id="${p.id}" ${ui.selecting ? `aria-pressed="${sel}"` : ''} aria-label="${esc(M.fullName(p))}${absentSet.has(p.id) ? ', abwesend' : ''}">${tileInner(p, x)}</button>`;
  }).join('')}</div>`;
}

function seatHtml(x) {
  const { c, names, today, absentSet } = x;
  const filter = filterIds(c, names);
  const map = c.seat.map;
  const markers = store.state.settings.markers;
  const byId = new Map(c.students.map((p) => [p.id, p]));
  const seatBtn = (key) => {
    const id = map[key];
    const p = id && byId.get(id);
    const pick = ui.seatPick && ui.seatPick.seat === key;
    if (!p) return `<button class="seat empty${pick ? ' pick' : ''}${ui.seatEdit && ui.seatPick ? ' target' : ''}" data-seat="${key}" aria-label="Freier Platz" ${ui.seatEdit ? '' : 'tabindex="-1"'}>${ui.seatEdit ? 'frei' : ''}</button>`;
    const dim = filter && !filter.has(id);
    const sel = ui.selected.has(id);
    const absent = absentSet.has(id);
    return `<button class="seat${absent ? ' absent' : ''}${sel ? ' sel' : ''}${pick ? ' pick' : ''}" data-seat="${key}" data-id="${id}" style="${dim ? 'opacity:.3' : ''}" aria-label="${esc(M.fullName(p))}${absent ? ', abwesend' : ''}">
      <span class="nm">${esc(names[id])}</span>
      <span class="stamps">${absent ? '<span class="hint">abwesend</span>' : today.get(id).slice(-6).map((e) => stampHtml(e, markers)).join('')}</span></button>`;
  };
  let rows = '';
  for (let r = c.seat.rows; r >= 1; r--) {
    let benches = '';
    for (let b = 1; b <= c.seat.benches; b++) benches += `<div class="bench">${seatBtn(M.seatKey(r, b, 0))}${seatBtn(M.seatKey(r, b, 1))}</div>`;
    rows += `<div class="seat-row" style="--benches:${c.seat.benches}" aria-label="Reihe ${r}">${benches}</div>`;
  }
  const tray = M.unseated(c);
  return `<div class="seatplan">
    ${ui.seatEdit ? `<p class="hint" style="margin:0">Tippe eine Person oder einen Platz an und dann das Ziel. Besetzte Plätze werden getauscht.</p>` : ''}
    <div class="room">${rows}</div>
    <div class="board" aria-hidden="true">Tafel</div>
    ${tray.length || ui.seatEdit ? `<div class="tray"><h3>Ohne Platz (${tray.length})</h3><div class="chips">
      ${tray.map((p) => `<button class="chip${ui.seatPick?.tray === p.id ? ' pick' : ''}" data-tray="${p.id}" ${!ui.seatEdit ? `data-id="${p.id}"` : ''}>${esc(names[p.id])}</button>`).join('')}
      ${ui.seatEdit && ui.seatPick?.seat ? '<button class="chip" data-tray-drop>Hierher (ohne Platz)</button>' : ''}
      ${!tray.length ? '<span class="hint">Alle haben einen Platz.</span>' : ''}
    </div></div>` : ''}
  </div>`;
}

function selbarHtml() {
  const n = ui.selected.size;
  const markers = store.state.settings.markers;
  return `<div class="selbar" role="region" aria-label="Mehrfachauswahl">
    <div class="row"><span class="count">${n ? `${n} ausgewählt` : 'Personen antippen'}</span>
      <button class="btn small ghost" data-act="sel-all">Alle</button>
      <button class="btn small ghost" data-act="sel-none" ${n ? '' : 'disabled'}>Keine</button>
      <button class="btn small" data-act="select">Fertig</button></div>
    ${scaleHtml('small')}
    <div class="row">
      <button class="btn small" data-act="sel-joker" ${n ? '' : 'disabled'}><span class="star">★</span>Joker-Punkt</button>
      ${markers.length ? `<button class="btn small" data-act="sel-marker" ${n ? '' : 'disabled'}>Marker</button>` : ''}
      <button class="btn small" data-act="sel-absent" ${n ? '' : 'disabled'}>${icon('absent')}Abwesend</button>
    </div>
  </div>`;
}

function emptyHtml() {
  const t = store.state.settings.terms;
  return `<div class="empty">
    <img class="logo" src="icons/icon.svg" alt="">
    <h2>Mitarbeit erfassen, ohne den Unterricht anzuhalten</h2>
    <p>Alle Daten bleiben auf diesem Gerät. Die App funktioniert auch ohne Internet.</p>
    <ol>
      <li><b>Kurs mit Schülerliste anlegen.</b> Eine Liste aus Excel oder einem Textdokument lässt sich direkt einfügen.</li>
      <li><b>Halbjahre prüfen.</b> Eingestellt sind ${fmtShort(t.h1.start).slice(3)}${t.h1.start.slice(0, 4)} bis ${fmtShort(t.h2.end).slice(3)}${t.h2.end.slice(0, 4)}. Die Termine unterscheiden sich je Bundesland.</li>
    </ol>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn primary" data-act="new-course">${icon('plus')}Kurs anlegen</button>
      <button class="btn" data-act="demo">Mit Beispielkurs ausprobieren</button>
    </div>
    <p class="hint">Kurstage, Joker-Punktzahl, Marker und Sitzplan kannst du später einstellen.</p>
  </div>`;
}

function bindEmpty(main) {
  main.querySelector('[data-act="new-course"]').addEventListener('click', () => openCourseEditor(null));
  main.querySelector('[data-act="demo"]').addEventListener('click', () => {
    const c = M.demoCourse();
    commit('Beispielkurs angelegt', (s) => {
      s.courses.push(c);
      s.entries.push(...M.demoEntries(c));
      s.ui.courseId = c.id;
    });
    toast('Beispielkurs „8b Beispiel“ angelegt. Löschen kannst du ihn unter Einstellungen.');
  });
}

/* ---------- Bedienung ---------- */

function bindLesson(main, c) {
  main.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const mode = e.target.closest('[data-mode]')?.dataset.mode;
    if (mode) { update((s) => { s.courses.find((x) => x.id === c.id).view.mode = mode; }); ui.seatEdit = false; return; }
    if (act) return onAct(act, c);
    const rateBtn = e.target.closest('[data-rate]');
    if (rateBtn && ui.selecting) {
      if (!ui.selected.size) return toast('Erst Personen antippen.');
      rate([...ui.selected], Number(rateBtn.dataset.rate));
      return;
    }
    // Sitzplan bearbeiten
    if (ui.seatEdit) {
      const seat = e.target.closest('[data-seat]')?.dataset.seat;
      const tray = e.target.closest('[data-tray]')?.dataset.tray;
      const drop = e.target.closest('[data-tray-drop]');
      if (!seat && !tray && !drop) return;
      if (!ui.seatPick) {
        if (seat && !c.seat.map[seat]) return;
        ui.seatPick = seat ? { seat } : { tray };
        return render();
      }
      const target = seat ? { seat } : drop ? { tray: true } : null;
      if (tray && !target) { ui.seatPick = { tray }; return render(); }
      const from = ui.seatPick;
      ui.seatPick = null;
      if (target && !(from.seat && from.seat === target.seat)) {
        commit('Platz geändert', (s) => {
          const cc = s.courses.find((x) => x.id === c.id);
          cc.seat.map = M.moveSeat(cc.seat.map, from, target);
        });
      } else render();
      return;
    }
    const tile = e.target.closest('[data-id]');
    if (!tile) return;
    const id = tile.dataset.id;
    if (ui.selecting) {
      if (ui.selected.has(id)) ui.selected.delete(id); else ui.selected.add(id);
      render();
      return;
    }
    openPerson(id);
  };
  // Langes Drücken auf einer Kachel startet die Mehrfachauswahl
  let pressTimer = null;
  main.onpointerdown = (e) => {
    const tile = e.target.closest('.tile[data-id], .seat[data-id]');
    if (!tile || ui.selecting || ui.seatEdit) return;
    pressTimer = setTimeout(() => {
      ui.selecting = true;
      ui.selected = new Set([tile.dataset.id]);
      pressTimer = 'fired';
      render();
    }, 550);
  };
  const cancel = () => { if (pressTimer && pressTimer !== 'fired') clearTimeout(pressTimer); };
  main.onpointerup = main.onpointercancel = main.onpointerleave = cancel;
  main.addEventListener('click', (e) => { if (pressTimer === 'fired') { e.stopPropagation(); pressTimer = null; } }, { capture: true, once: false });

  const search = $('#search', main);
  if (search) {
    search.oninput = () => {
      ui.search = search.value;
      const area = $('#board-area', main);
      // Nur den Kachelbereich neu zeichnen, damit der Fokus im Suchfeld bleibt
      const tmp = document.createElement('div');
      renderLesson(tmp);
      area.innerHTML = $('#board-area', tmp).innerHTML;
    };
    search.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const first = $('[data-id]', main);
        if (first) openPerson(first.dataset.id);
      }
      if (e.key === 'Escape') { ui.search = ''; ui.searchOpen = false; render(); }
    };
    if (ui.searchOpen && document.activeElement?.id !== 'search') { search.focus(); ui.searchOpen = 'shown'; }
  }
}

async function onAct(act, c) {
  switch (act) {
    case 'search': ui.searchOpen = true; render(); $('#search')?.focus(); break;
    case 'search-close': ui.search = ''; ui.searchOpen = false; render(); break;
    case 'select': ui.selecting = !ui.selecting; ui.selected.clear(); ui.seatEdit = false; render(); break;
    case 'sel-all': c.students.forEach((p) => ui.selected.add(p.id)); render(); break;
    case 'sel-none': ui.selected.clear(); render(); break;
    case 'sel-joker': {
      const reason = await pickReason();
      if (reason !== null) jokerPoint([...ui.selected], reason);
      break;
    }
    case 'sel-marker': {
      const m = await menuDialog({ title: 'Marker für alle Ausgewählten', items: store.state.settings.markers.map((x) => ({ label: `${x.short}  ${x.name}`, id: x.id })) });
      if (m) addMarker([...ui.selected], m.id);
      break;
    }
    case 'sel-absent': toggleAbsent([...ui.selected], true); break;
    case 'seat-edit': ui.seatEdit = !ui.seatEdit; ui.seatPick = null; ui.selecting = false; render(); break;
    case 'view': openViewSheet(c); break;
    case 'edit-course': openCourseEditor(c.id); break;
    case 'capture-today': ui.capture = { mode: 'today' }; render(); break;
    case 'dismiss-restore': store.restoredFromBackup = false; render(); break;
    case 'backup-now': (await import('./settings.js')).saveBackupFile(); break;
    case 'backup-later': update((s) => { s.settings.backupReminderSnoozed = todayKey(); }); break;
    case 'capture': openCaptureSheet(); break;
    default: break;
  }
}

/** Joker-Grund wählen; null = abgebrochen, '' = ohne Grund */
export function pickReason() {
  const reasons = store.state.settings.jokerReasons;
  if (!reasons.length) return Promise.resolve('');
  return menuDialog({ title: 'Joker-Punkt: Grund', items: [{ label: 'Ohne Grund', v: '' }, '-', ...reasons.map((r) => ({ label: r, v: r }))] })
    .then((it) => (it ? it.v : null));
}

function openViewSheet(c) {
  const v = c.view;
  const opt = (key, val, label) => `<button data-k="${key}" data-v="${val}" aria-pressed="${v[key] === val}">${label}</button>`;
  const body = h(`<div style="display:grid;gap:16px">
    <div><h3 style="margin:0 0 8px;font-size:var(--fs-s)">Sortierung</h3><div class="seg">${opt('sort', 'last', 'Nachname')}${opt('sort', 'first', 'Vorname')}${opt('sort', 'stale', 'Länger nicht bewertet')}</div></div>
    <div><h3 style="margin:0 0 8px;font-size:var(--fs-s)">Kachelgröße</h3><div class="seg">${opt('size', 'compact', 'Kompakt')}${opt('size', 'standard', 'Standard')}${opt('size', 'detail', 'Detail')}</div></div>
    <div><h3 style="margin:0 0 8px;font-size:var(--fs-s)">Namen</h3><div class="seg">${opt('names', 'first', 'Vorname')}${opt('names', 'full', 'Vor- und Nachname')}</div>
      <p class="hint" style="margin:6px 0 0">Gleiche Vornamen werden automatisch unterschieden, etwa „Tom M.“ und „Tom P.“.</p></div>
  </div>`);
  openDialog({ title: 'Ansicht', sub: esc(c.name), body });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (b) {
      update((s) => { s.courses.find((x) => x.id === c.id).view[b.dataset.k] = b.dataset.v; });
      $$(`[data-k="${b.dataset.k}"]`, body).forEach((x) => x.setAttribute('aria-pressed', x === b));
    }
  });
}

/* ---------- Stempel-Effekt ---------- */

function playStamp(main) {
  const st = ui.lastStamp;
  if (!st || Date.now() - st.at > 600) return;
  ui.lastStamp = null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const id of st.ids.slice(0, 40)) {
    const el = main.querySelector(`.tile[data-id="${id}"], .seat[data-id="${id}"]`);
    if (!el) continue;
    const fx = document.createElement('span');
    fx.className = 'stamp-fx';
    fx.style.color = st.cls === 'jp' ? 'var(--star)' : st.cls === 'mk' ? 'var(--muted)' : `var(--r${st.cls.slice(1)})`;
    fx.textContent = st.sym;
    el.append(fx);
    setTimeout(() => fx.remove(), 750);
  }
}

/* ---------- Personenfenster ---------- */

let personDlg = null;

export function openPerson(id) {
  const c = course();
  const p = c.students.find((x) => x.id === id);
  if (!p) return;
  personDlg?.close();
  const body = document.createElement('div');
  body.style.display = 'contents';
  const d = openDialog({ title: M.fullName(p), sub: esc(c.name), body, label: `Bewerten: ${M.fullName(p)}` });
  d.personId = id;
  personDlg = d;
  const off = on(() => { if (document.contains(d.el)) fillPerson(d, c.id, id); });
  const origClose = d.close;
  d.close = (r) => { off(); personDlg = null; origClose(r); };
  d.el.addEventListener('close', () => { off(); personDlg = null; });
  fillPerson(d, c.id, id);
  d.body.querySelector('[data-rate]')?.focus();
}

export const currentPerson = () => (personDlg && document.contains(personDlg.el) ? personDlg.personId : null);

function afterAction(d) {
  if (store.state.settings.closeAfterAction) d.close();
}

function fillPerson(d, courseId, id) {
  const s = store.state;
  const c = s.courses.find((x) => x.id === courseId);
  const p = c?.students.find((x) => x.id === id);
  if (!p) { d.close(); return; }
  const date = captureDate();
  const all = s.entries.filter((e) => e.courseId === c.id && e.studentId === id);
  const todays = all.filter((e) => e.date === date);
  const js = M.jokerState(all, c.jokerPoints);
  const absent = M.isAbsent(s, c.id, id, date);
  const markers = s.settings.markers;
  const markerToday = (mid) => todays.filter((e) => e.type === 'marker' && e.value === mid).length;
  const labelDate = date ? (date === todayKey() ? 'Heute' : fmtShort(date)) : 'Ohne Datum';
  d.body.innerHTML = `
    <div class="p-status" aria-live="polite"><span>${labelDate}:</span>${absent ? '<b>abwesend</b>' : todays.filter((e) => e.type !== 'note').map((e) => stampHtml(e, markers)).join('') || '<span>noch nichts</span>'}</div>
    ${scaleHtml()}
    <div class="jbar">
      <span class="pips" aria-hidden="true">${Array.from({ length: Math.min(c.jokerPoints, 20) }, (_, i) => `<i class="${i < js.progress ? 'on' : ''}"></i>`).join('')}</span>
      <span>${js.progress} von ${c.jokerPoints} Punkten${js.available ? `, <b>${js.available} Joker</b> verfügbar` : ''}</span>
    </div>
    <div class="p-actions">
      <button class="btn" data-p="joker"><span class="star">★</span>Joker-Punkt <span class="kbd">J</span></button>
      <button class="btn" data-p="redeem" ${js.available ? '' : 'disabled'}>Joker einlösen</button>
    </div>
    ${markers.length ? `<div class="markers">${markers.map((m) => `<button data-marker="${m.id}" title="${esc(m.name)}">${icon('plus')}<b>${esc(m.short)}</b><span>${esc(m.name)}</span>${markerToday(m.id) ? `<span class="c">${markerToday(m.id)}</span>` : ''}</button>`).join('')}</div>` : ''}
    <div class="p-actions">
      <button class="btn" data-p="absent" aria-pressed="${absent}">${icon('absent')}Abwesend</button>
      <button class="btn" data-p="note">${icon('note')}Bemerkung</button>
      <button class="btn wide ghost" data-p="details">${icon('chart')}Auswertung von ${esc(p.first || p.last)}</button>
    </div>
    <div data-note-box hidden><label class="field">Bemerkung<textarea data-note placeholder="Was ist dir aufgefallen?"></textarea></label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn" data-p="note-cancel">Abbrechen</button><button class="btn primary" data-p="note-save">Speichern</button></div></div>
    ${todays.length ? `<div><h3 style="margin:0 0 4px;font-size:var(--fs-s)">Einträge ${labelDate === 'Heute' ? 'von heute' : `vom ${labelDate}`}</h3><ul class="entry-list">${todays.slice().reverse().map((e) => `<li>${e.type === 'note' ? icon('note') : stampHtml(e, markers)}<span class="tx">${e.type === 'note' ? esc(e.value) : e.reason ? esc(e.reason) : ''}</span><span class="acts"><button class="iconbtn" data-del="${e.id}" aria-label="Eintrag löschen">${icon('trash')}</button></span></li>`).join('')}</ul></div>` : ''}
  `;
  d.body.onclick = async (e) => {
    const r = e.target.closest('[data-rate]');
    if (r) { rate([id], Number(r.dataset.rate)); afterAction(d); return; }
    const mk = e.target.closest('[data-marker]');
    if (mk) { addMarker([id], mk.dataset.marker); afterAction(d); return; }
    const del = e.target.closest('[data-del]');
    if (del) { deleteEntry(del.dataset.del); return; }
    const a = e.target.closest('[data-p]')?.dataset.p;
    if (a === 'joker') { const reason = await pickReason(); if (reason !== null) { jokerPoint([id], reason); afterAction(d); } }
    if (a === 'redeem') { redeemJoker(id); afterAction(d); }
    if (a === 'absent') { toggleAbsent([id], !absent); afterAction(d); }
    if (a === 'note') { const box = d.body.querySelector('[data-note-box]'); box.hidden = false; box.querySelector('textarea').focus(); }
    if (a === 'note-cancel') d.body.querySelector('[data-note-box]').hidden = true;
    if (a === 'note-save') {
      const t = d.body.querySelector('[data-note]').value.trim();
      if (!t) return;
      addNote(id, t);
      afterAction(d);
    }
    if (a === 'details') {
      d.close();
      ui.tab = 'stats';
      ui.stats.person = id;
      render();
    }
  };
}

export function personDialogRate(v) {
  const id = currentPerson();
  if (!id) return false;
  rate([id], v);
  if (store.state.settings.closeAfterAction) personDlg?.close();
  return true;
}

export function personDialogJoker() {
  const id = currentPerson();
  if (!id) return false;
  pickReason().then((r) => { if (r !== null) { jokerPoint([id], r); if (store.state.settings.closeAfterAction) personDlg?.close(); } });
  return true;
}

export { collator };
