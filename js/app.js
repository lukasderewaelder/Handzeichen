// Start: Raum, Türschild, Tafel und Seitenleisten verbinden; Tasten, Helligkeit, Bildschirm anlassen, Updates.
import './install.js';
import { store, loadState, on, flush, save } from './store.js';
import * as M from './model.js';
import { ui, nav, setRender, render, course, doUndo, doRedo, rate, jokerPoint, setMode, termOf } from './ctx.js';
import { renderRoom, setupRoom, closeRing, ringOpen, openRingFor } from './room.js';
import { renderTop, bindTop, renderNotes, bindNotes, renderBoard, bindBoard, refreshSelectCount } from './board.js';
import { rateCurrent, roundInfo, prepareRound } from './round.js';
import { openStats, openPerson, currentPersonId } from './panels/stats.js';
import { openBackfill } from './panels/backfill.js';
import { openFlur, saveBackupFile } from './panels/flur.js';
import { openCourseEditor, openRoomPanel } from './panels/course.js';
import { esc, todayKey } from './util.js';
import { $, toast, currentPanel, closePanel, topModal, chipsAreOpen, cancelChips, chooseAt } from './ui.js';
import { VERSION } from './version.js';

const els = {
  top: $('#top'), notes: $('#notes'), room: $('#room'), tray: $('#tray'), board: $('#board'),
};

Object.assign(nav, {
  openPerson: (id) => openPerson(id),
  openCourseEditor: (id) => openCourseEditor(id),
  openBackfill, openStats, openFlur, openRoomPanel, saveBackupFile,
  openRing: (id) => openRingFor(id),
  refreshBoard: () => refreshSelectCount(els.board),
  renderRoomOnly: () => renderRoom(els.room, els.tray),
});

function renderAll() {
  applyTheme();
  const c = course();
  if (ui.mode === 'round' && (!c || !c.students.length)) ui.mode = 'normal';
  if (ui.mode === 'arrange' && !(c?.seat.on && c.view.mode === 'seat')) ui.mode = 'normal';
  document.body.dataset.mode = ui.mode;
  document.body.classList.toggle('focus-mode', ui.focus);
  const searchHadFocus = document.activeElement?.id === 'search';
  const pos = searchHadFocus ? document.activeElement.selectionStart : null;
  renderTop(els.top);
  if (searchHadFocus) { const s = $('#search'); s?.focus(); if (s && pos != null) s.setSelectionRange(pos, pos); }
  renderNotes(els.notes);
  // Fokus im Raum merken (Pulte werden neu gezeichnet)
  const focusedId = els.room.contains(document.activeElement) || els.tray.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  renderRoom(els.room, els.tray);
  renderBoard(els.board);
  document.documentElement.style.setProperty('--board-h', `${els.board.hidden ? 0 : els.board.offsetHeight}px`);
  if (focusedId) document.querySelector(`#room [data-id="${CSS.escape(focusedId)}"], #tray [data-id="${CSS.escape(focusedId)}"]`)?.focus({ preventScroll: true });
}

/* ---------- Tasten ---------- */

function targetIds() {
  if (ui.mode === 'select' && ui.selected.size) return [...ui.selected];
  const pid = currentPersonId();
  if (pid) return [pid];
  const el = document.activeElement?.closest?.('#room [data-id], #tray [data-id]');
  return el ? [el.dataset.id] : null;
}

/* ---------- Zurück-Taste (Android, Browser) ----------
 * Ein eigener Verlaufseintrag fängt „Zurück“ ab: erst schließt sie, was offen ist
 * (Rückfrage, Auswahl, Ring, Seitenleiste, Modus, Suche). Ist nichts offen, kommt
 * ein Hinweis; erst ein zweites Zurück innerhalb kurzer Zeit verlässt die App.
 */
let leaveUntil = 0;
function closeTopLayer() {
  const m = topModal();
  if (m) { m.close(); return true; }
  if (chipsAreOpen()) { cancelChips(); return true; }
  if (ringOpen()) { closeRing(true); return true; }
  const p = currentPanel();
  if (p) { if (p.spec.back) p.spec.back(); else closePanel(); return true; }
  if (ui.mode !== 'normal') { setMode('normal'); return true; }
  if (ui.searchOpen || ui.search) { ui.searchOpen = false; ui.search = ''; render(); return true; }
  if (ui.focus) { ui.focus = false; render(); return true; }
  return false;
}
function armBack() {
  if (history.state?.hz) return;
  history.pushState({ hz: 1 }, '');
}
function setupBack() {
  // Chrome überspringt Einträge ohne Nutzeraktion, daher (wieder) beim Antippen anlegen
  const arm = () => { if (Date.now() > leaveUntil) armBack(); };
  document.addEventListener('pointerdown', arm, true);
  document.addEventListener('keydown', arm, true);
  armBack();
  window.addEventListener('popstate', () => {
    if (closeTopLayer()) { leaveUntil = 0; armBack(); return; }
    if (Date.now() < leaveUntil) { history.back(); return; }
    leaveUntil = Date.now() + 2500;
    toast('Nochmal „Zurück“ zum Verlassen.', { ms: 2500 });
    setTimeout(() => { if (Date.now() >= leaveUntil) armBack(); }, 2600);
  });
}

async function onKey(e) {
  const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !typing && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
  if (mod && !typing && (e.key === 'y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { e.preventDefault(); doRedo(); return; }
  if (e.key === 'Escape') {
    if (topModal() || chipsAreOpen()) return;
    if (ringOpen()) { e.preventDefault(); closeRing(true); return; }
    if (currentPanel()) { e.preventDefault(); closePanel(); return; }
    if (ui.mode !== 'normal' && ui.mode !== 'tally') { e.preventDefault(); setMode('normal'); return; }
    if (ui.focus) { ui.focus = false; render(); }
    return;
  }
  if (typing || mod || e.altKey || topModal() || chipsAreOpen()) return;
  const c = course();
  if (!c || !c.students.length) return;
  const r = M.RATINGS.find((x) => x.key === e.key);
  if (r) {
    if (ringOpen()) closeRing();
    if (ui.mode === 'round' && !currentPersonId()) {
      const el = document.activeElement?.closest?.('#room [data-id]');
      if (!el || el.dataset.id === roundInfo().current) { if (rateCurrent(r.v)) e.preventDefault(); return; }
    }
    const ids = targetIds();
    if (ids) { e.preventDefault(); rate(ids, r.v); }
    return;
  }
  if (e.key === 'j' || e.key === 'J') {
    const ids = targetIds() || (ui.mode === 'round' && roundInfo().current ? [roundInfo().current] : null);
    if (!ids) return;
    e.preventDefault();
    const reasons = store.state.settings.jokerReasons;
    const v = reasons.length ? await chooseAt({ x: innerWidth / 2, y: innerHeight / 2, title: 'Joker-Punkt', items: [{ label: 'Ohne Grund', value: '' }, ...reasons.map((x) => ({ label: x, value: x }))] }) : '';
    if (v !== undefined) jokerPoint(ids, v);
    return;
  }
  if (e.key === 'z' || e.key === 'Z') {
    e.preventDefault();
    if (ui.mode === 'round') setMode('normal'); else { closePanel(); prepareRound(); setMode('round'); }
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    ui.searchOpen = true;
    render();
    $('#search')?.focus();
  }
}

/* ---------- Helligkeit, Bildschirm anlassen ---------- */

const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = store.state.settings.theme;
  const dark = t === 'dark' || (t === 'system' && darkMq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#12171c' : '#e3e5df');
}
darkMq.addEventListener?.('change', applyTheme);

let wakeLock = null;
async function syncWakeLock() {
  const want = store.state.settings.wakeLock && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}

/* ---------- Updates (Service Worker) ---------- */

let swReg = null;
function setupSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // Beim lokalen Entwickeln kein Cache, außer mit ?sw=1 (dann bleibt er an)
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (new URLSearchParams(location.search).has('sw')) localStorage.setItem('handzeichen.sw', '1');
  if (local && !localStorage.getItem('handzeichen.sw')) {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
    caches?.keys().then((ks) => ks.filter((k) => k.startsWith('handzeichen-')).forEach((k) => caches.delete(k)));
    return;
  }
  navigator.serviceWorker.register('sw.js').then((reg) => {
    swReg = reg;
    const offer = (w) => toast('Eine neue Version ist bereit.', { action: 'Jetzt laden', ms: 30000, onAction: () => w.postMessage('SKIP_WAITING') });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (reloading) return;
    reloading = true;
    await flush();
    location.reload();
  });
  window.addEventListener('hz-update-check', async () => {
    if (!swReg) { toast('Updates werden hier nicht geprüft (keine installierte App).'); return; }
    await swReg.update().catch(() => {});
    setTimeout(() => { if (!swReg.waiting && !swReg.installing) toast(`Du nutzt die neueste Version (${VERSION}).`); }, 1200);
  });
}

/* ---------- Start ---------- */

async function boot() {
  await loadState();
  const term = termOf(todayKey());
  ui.stats.period = term;
  setRender(renderAll);
  on(() => { renderAll(); syncWakeLock(); });
  bindTop(els.top);
  bindNotes(els.notes);
  bindBoard(els.board);
  setupRoom(els.room, els.tray);
  document.addEventListener('keydown', onKey);
  let lastDay = todayKey();
  document.addEventListener('visibilitychange', () => {
    syncWakeLock();
    if (document.visibilityState === 'hidden') flush();
    else if (todayKey() !== lastDay) { lastDay = todayKey(); M.pruneAbsences(store.state); save(); render(); }
  });
  window.addEventListener('pagehide', () => flush());

  // Kurzbefehle der installierten App
  const action = new URLSearchParams(location.search).get('aktion');
  if (action) history.replaceState(null, '', location.pathname);
  if (action === 'runde' && course()?.students.length) { prepareRound(); ui.mode = 'round'; }

  renderAll();
  setupBack();
  syncWakeLock();
  if (action === 'nachtragen' && course()) openBackfill();
  setupSW();
}

boot().catch((err) => {
  console.error(err);
  els.room.innerHTML = `<div class="welcome"><h1>Die App konnte nicht starten</h1><p>${esc(err.message)}</p></div>`;
});
