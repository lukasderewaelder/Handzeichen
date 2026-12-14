// Türschild und Werkzeuge oben, Notizzettel, Tafel unten (sie wechselt je nach Modus des Raums).
import * as M from './model.js';
import { store, commit, update } from './store.js';
import {
  ui, nav, course, setMode, captureLabel, isPastCapture, setCapture, rate, jokerPoint, addMarker, toggleAbsent,
  doUndo, doRedo, render, nameMap, vcls, undoToast,
} from './ctx.js';
import { roundInfo, roundRemaining, rateCurrent, replaceLast, absentCurrent, skipCurrent, absentBackIntoRound, prepareRound } from './round.js';
import { TALLY_KEYS } from './room.js';
import { esc, todayKey, fmtShort, uid, plural, WD_SHORT } from './util.js';
import { icon, chooseAt, toast } from './ui.js';

/* ---------- oben ---------- */

export function renderTop(top) {
  const c = course();
  const s = store.state;
  const u = store.undo, r = store.redo;
  if (ui.focus) {
    top.innerHTML = `<span class="grow"></span><button class="pill" data-t="focus-off">${icon('focus')}<span>Fokus beenden</span></button>`;
    return;
  }
  top.innerHTML = `
    <button class="doorsign" data-t="flur" aria-label="Flur öffnen: Kurse wechseln, Einstellungen. Aktuell ${esc(c?.name || 'kein Kurs')}">
      <span class="ds-color" style="background:${c?.color || 'var(--ink-2)'}"></span>
      <span class="ds-text"><b>${esc(c?.name || 'Handzeichen')}</b><small class="${isPastCapture() ? 'past' : ''}">${c ? `${esc(captureLabel())}${c.subject ? `<span class="ds-subj"> · ${esc(c.subject)}</span>` : ''}` : 'Kurse und Einstellungen'}</small></span>
      ${icon('door', 'ds-door')}
    </button>
    <span class="grow"></span>
    ${c && c.students.length ? (ui.searchOpen || ui.search ? `<label class="search">${icon('search')}<span class="sr-only">Namen suchen</span><input id="search" type="search" value="${esc(ui.search)}" placeholder="Name" autocomplete="off" enterkeyhint="go"><button class="iconbtn sm" data-t="search-close" aria-label="Suche schließen">${icon('x')}</button></label>`
      : `<button class="tool" data-t="search" aria-label="Namen suchen (Taste /)" title="Namen suchen (/)">${icon('search')}</button>`) : ''}
    <button class="tool" data-t="undo" ${u.length ? '' : 'disabled'} aria-label="Rückgängig${u.length ? `: ${esc(u[u.length - 1].label)}` : ''}" title="Rückgängig (Strg+Z)">${icon('undo')}</button>
    <button class="tool" data-t="redo" ${r.length ? '' : 'disabled'} aria-label="Wiederholen${r.length ? `: ${esc(r[r.length - 1].label)}` : ''}" title="Wiederholen (Strg+Y)">${icon('redo')}</button>
    ${c ? `<button class="tool" data-t="raum" aria-label="Raum einrichten: Ansicht, Kurs, Export" title="Raum einrichten">${icon('room')}</button>` : ''}`;
  void s;
}

export function bindTop(top) {
  top.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    if (t === 'flur') nav.openFlur();
    if (t === 'raum') nav.openRoomPanel();
    if (t === 'undo') doUndo();
    if (t === 'redo') doRedo();
    if (t === 'search') { ui.searchOpen = true; render(); document.getElementById('search')?.focus(); }
    if (t === 'search-close') { ui.searchOpen = false; ui.search = ''; render(); }
    if (t === 'focus-off') { ui.focus = false; render(); }
  });
  top.addEventListener('input', (e) => {
    if (e.target.id !== 'search') return;
    ui.search = e.target.value;
    nav.renderRoomOnly();
  });
  top.addEventListener('keydown', (e) => {
    if (e.target.id !== 'search') return;
    if (e.key === 'Escape') { ui.searchOpen = false; ui.search = ''; render(); }
    if (e.key === 'Enter') {
      const hits = [...document.querySelectorAll('#room .desk.hit, #tray .desk.hit')];
      if (hits.length === 1) { e.preventDefault(); nav.openRing(hits[0].dataset.id); }
      else if (hits.length) hits[0].focus();
    }
  });
}

/* ---------- Notizzettel ---------- */

export function renderNotes(box) {
  const c = course();
  const s = store.state;
  const out = [];
  if (c && isPastCapture() && ui.mode !== 'tally') {
    const day = ui.capture.mode === 'none' ? 'ohne Datum' : `für ${fmtShort(ui.capture.date)}`;
    out.push(`<div class="note warn one">${icon('rewind')}<span>Du trägst <b>${esc(day)}</b> ein.</span><button data-n="today">Zurück zu heute</button></div>`);
  }
  if (store.restoredFromBackup) {
    out.push('<div class="note"><span>Der Speicher war leer. Der letzte automatisch gesicherte Stand ist wiederhergestellt.</span><button data-n="dismiss">OK</button></div>');
  }
  if (!ui.focus && M.needsBackupReminder(s.settings, todayKey(), M.firstDataDay(s))) {
    const last = s.settings.lastFileBackup;
    out.push(`<div class="note"><span>${last ? `Letzte Sicherungsdatei vom ${fmtShort(last.slice(0, 10))}.` : 'Noch keine Sicherungsdatei.'} Sie schützt vor Datenverlust beim Gerätewechsel.</span><button data-n="backup">Jetzt sichern</button><button data-n="later">Morgen</button></div>`);
  }
  box.innerHTML = out.join('');
  box.hidden = !out.length;
}

export function bindNotes(box) {
  box.addEventListener('click', (e) => {
    const n = e.target.closest('[data-n]')?.dataset.n;
    if (n === 'today') setCapture({ mode: 'today' });
    if (n === 'dismiss') { store.restoredFromBackup = false; render(); }
    if (n === 'backup') nav.saveBackupFile();
    if (n === 'later') update((x) => { x.settings.backupReminderSnoozed = todayKey(); });
  });
}

/* ---------- Tafel ---------- */

const scale = (cls = '', current = null, attr = 'data-b-rate') => `<div class="scale ${cls}" role="group" aria-label="Wertung">${M.RATINGS.map((r) =>
  `<button class="${vcls(r.v)}${current === r.v ? ' current' : ''}" ${attr}="${r.v}" aria-label="${r.sym} ${r.label} (Taste ${r.key})"><span>${r.sym}</span></button>`).join('')}</div>`;

export function renderBoard(board) {
  const c = course();
  board.dataset.mode = ui.mode;
  if (!c || !c.students.length) { board.innerHTML = ''; board.hidden = true; return; }
  board.hidden = ui.focus;
  if (ui.mode === 'select') return selectBoard(board, c);
  if (ui.mode === 'round') return roundBoard(board, c);
  if (ui.mode === 'tally') return tallyBoard(board, c);
  if (ui.mode === 'arrange') return arrangeBoard(board, c);
  const rem = roundRemaining();
  board.innerHTML = `<div class="b-row">
    <button class="chalk" data-b="round" aria-label="Bewertungsrunde${rem ? `, noch ${rem}` : ''} (Taste Z)">${icon('spot')}<span>Runde</span>${rem ? `<em>${rem}</em>` : ''}</button>
    <button class="chalk" data-b="backfill">${icon('rewind')}<span>Nachtragen</span></button>
    <button class="chalk" data-b="stats">${icon('lens')}<span>Auswertung</span></button>
    <button class="chalk" data-b="select">${icon('lasso')}<span>Auswahl</span></button>
  </div>`;
}

export function refreshSelectCount(board) {
  const n = ui.selected.size;
  const el = board.querySelector('[data-count]');
  if (el) el.textContent = n ? `${n} ausgewählt` : 'Namen antippen oder darüberstreichen';
  board.querySelectorAll('[data-need]').forEach((b) => { b.disabled = !n; });
}

function selectBoard(board, c) {
  const markers = store.state.settings.markers;
  board.innerHTML = `<div class="b-col">
    <div class="b-head"><b data-count></b><span class="grow"></span>
      <button class="chalk sm" data-b="sel-all">Alle</button><button class="chalk sm" data-b="sel-none">Keine</button>
      <button class="chalk sm strong" data-b="done">Fertig</button></div>
    <div class="b-row wrap">
      ${scale('on-board', null, 'data-need data-b-rate')}
      <button class="chalk" data-need data-b="sel-joker"><span class="star">★</span><span>Joker</span></button>
      ${markers.length ? `<button class="chalk" data-need data-b="sel-marker"><span>${markers.length === 1 ? esc(markers[0].short) : 'Marker'}</span></button>` : ''}
      <button class="chalk" data-need data-b="sel-absent">${icon('absent')}<span>Abwesend</span></button>
    </div></div>`;
  refreshSelectCount(board);
  void c;
}

function roundBoard(board, c) {
  prepareRound();
  const info = roundInfo();
  const names = nameMap(c);
  const done = info.total - info.queue.length;
  const cur = info.current ? c.students.find((p) => p.id === info.current) : null;
  const lastHtml = info.last ? `<div class="b-last"><span>Zuletzt ${esc(names[info.last.studentId])}</span>${scale('mini', info.last.value, 'data-b-replace')}<small>Falsch getippt? Tippe die richtige Wertung.</small></div>` : '';
  board.innerHTML = `<div class="b-col round">
    <div class="b-head">
      <span class="prog" role="progressbar" aria-label="Fortschritt der Runde" aria-valuemin="0" aria-valuemax="${info.total}" aria-valuenow="${done}"><i style="width:${(done / info.total) * 100}%"></i></span>
      <span class="b-count">${info.date === todayKey() ? 'Heute' : fmtShort(info.date)}: ${done} von ${info.total}${info.absent.length ? `, ${info.absent.length} fehlen` : ''}</span>
      <button class="chalk sm strong" data-b="done">Beenden</button>
    </div>
    ${cur ? `<div class="b-who" aria-live="polite"><span class="who-n">${esc(names[cur.id])}</span>${c.view.names === 'first' ? `<span class="who-f">${esc(M.fullName(cur))}</span>` : ''}</div>
      <div class="b-row wrap center">${scale('on-board big')}
        <button class="chalk" data-b="r-absent">${icon('absent')}<span>Fehlt</span></button>
        <button class="chalk" data-b="r-skip">${icon('skip')}<span>Später</span></button></div>`
      : `<div class="b-who"><span class="who-n">Alle waren dran</span><span class="who-f">${info.absent.length ? `Es fehlen: ${info.absent.map((id) => esc(names[id])).join(', ')}.` : 'Niemand fehlt.'} Morgen beginnt eine neue Runde.</span></div>
      ${info.absent.length ? '<div class="b-row center"><button class="chalk" data-b="r-back">Fehlende doch bewerten</button></div>' : ''}`}
    ${lastHtml}
  </div>`;
}

function tallyBoard(board, c) {
  const t = ui.tally;
  const keys = TALLY_KEYS();
  const total = Object.values(t.counts).reduce((a, row) => a + Object.values(row).reduce((x, y) => x + y, 0), 0);
  board.innerHTML = `<div class="b-col">
    <div class="b-head"><b>Strichliste</b>
      <label class="b-date"><span class="sr-only">Tag der Stunde</span><input type="date" data-b-tdate value="${t.date || ''}" max="${todayKey()}"></label>
      ${t.date ? '<button class="chalk sm" data-b="t-nodate">ohne Datum</button>' : '<span class="b-count">ohne Datum</span>'}</div>
    <div class="tkeys" role="radiogroup" aria-label="Was wird gezählt?">
      ${keys.map((k) => `<button class="tkey ${k.cls}" role="radio" aria-checked="${t.type === k.key}" data-b-tkey="${esc(k.key)}" title="${esc(k.label)}">${esc(k.sym)}</button>`).join('')}
    </div>
    <small class="b-hint">Antippen zählt +1, langes Drücken −1 (am PC Rechtsklick).</small>
    <div class="b-head"><button class="chalk sm" data-b="t-cancel">Verwerfen</button><span class="grow"></span>
      <button class="chalk sm strong" data-b="t-save" ${total ? '' : 'disabled'}>${total ? `${plural(total, 'Eintrag', 'Einträge')} eintragen` : 'Noch nichts gezählt'}</button></div>
  </div>`;
  void c;
}

function arrangeBoard(board, c) {
  board.innerHTML = `<div class="b-col">
    <div class="b-head"><b>Plätze umsetzen</b><span class="grow"></span>
      <button class="chalk sm" data-b="a-auto">Alphabetisch verteilen</button>
      <button class="chalk sm strong" data-b="done">Fertig</button></div>
    <small class="b-hint">Ziehe einen Namen auf einen Platz oder in die Ablage. Besetzte Plätze werden getauscht. Antippen und dann das Ziel antippen geht auch.</small>
  </div>`;
  void c;
}

export function bindBoard(board) {
  board.addEventListener('change', (e) => {
    if (e.target.matches('[data-b-tdate]') && ui.tally) { ui.tally.date = e.target.value || null; render(); }
  });
  board.addEventListener('click', async (e) => {
    const c = course();
    if (!c) return;
    const b = e.target.closest('[data-b]');
    const rateBtn = e.target.closest('[data-b-rate]');
    const rep = e.target.closest('[data-b-replace]');
    const tkey = e.target.closest('[data-b-tkey]');
    const ids = [...ui.selected];
    if (rep) { replaceLast(Number(rep.dataset.bReplace)); return; }
    if (rateBtn) {
      const v = Number(rateBtn.dataset.bRate);
      if (ui.mode === 'round') rateCurrent(v);
      else if (ui.mode === 'select' && ids.length) { rate(ids, v); }
      return;
    }
    if (tkey) { ui.tally.type = tkey.dataset.bTkey; render(); return; }
    if (!b) return;
    const r = b.getBoundingClientRect();
    const at = { x: r.left + r.width / 2, y: r.top - 60 };
    switch (b.dataset.b) {
      case 'round': prepareRound(); setMode('round'); break;
      case 'backfill': nav.openBackfill(); break;
      case 'stats': nav.openStats(); break;
      case 'select': setMode('select'); break;
      case 'done': setMode('normal'); break;
      case 'sel-all': c.students.forEach((p) => ui.selected.add(p.id)); render(); break;
      case 'sel-none': ui.selected.clear(); render(); break;
      case 'sel-joker': {
        const reasons = store.state.settings.jokerReasons;
        const v = reasons.length ? await chooseAt({ ...at, title: 'Joker-Punkt', items: [{ label: 'Ohne Grund', value: '' }, ...reasons.map((x) => ({ label: x, value: x }))] }) : '';
        if (v !== undefined) jokerPoint(ids, v);
        break;
      }
      case 'sel-marker': {
        const ms = store.state.settings.markers;
        const v = ms.length === 1 ? ms[0].id : await chooseAt({ ...at, title: 'Marker', items: ms.map((m) => ({ label: m.short, sub: m.name, value: m.id })) });
        if (v) addMarker(ids, v);
        break;
      }
      case 'sel-absent': toggleAbsent(ids, true); break;
      case 'r-absent': absentCurrent(); break;
      case 'r-skip': skipCurrent(); render(); break;
      case 'r-back': absentBackIntoRound(); break;
      case 't-cancel': setMode('normal'); break;
      case 't-nodate': ui.tally.date = null; render(); break;
      case 't-save': {
        const t = ui.tally;
        const n = Object.values(t.counts).reduce((a, row) => a + Object.values(row).reduce((x, y) => x + y, 0), 0);
        if (!n) return;
        const batch = uid();
        commit(`Strichliste ${t.date ? fmtShort(t.date) : 'ohne Datum'}`, (st) => {
          for (const en of M.tallyToEntries(t.counts, c.id, t.date, batch)) M.addEntry(st, en);
        });
        ui.mode = 'normal';
        ui.tally = null;
        render();
        undoToast(`${plural(n, 'Eintrag', 'Einträge')} ${t.date ? `für ${fmtShort(t.date)}` : 'ohne Datum'} eingetragen`);
        break;
      }
      case 'a-auto':
        commit('Plätze alphabetisch verteilt', (st) => { const cc = st.courses.find((x) => x.id === c.id); cc.seat.map = M.autoSeat(cc); });
        toast('Alphabetisch verteilt');
        break;
      default: break;
    }
  });
}

/** Strichliste im Raum beginnen */
export function startTally(date) {
  ui.tally = { date, type: 'r1', counts: {} };
  ui.mode = 'tally';
  ui.selected.clear();
  render();
}

export { WD_SHORT };
