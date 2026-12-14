// Start, Kopf, Navigation, Tastenkürzel, Helligkeit, Bildschirm anlassen, Updates.
import { store, loadState, on, flush, save } from './store.js';
import * as M from './model.js';
import { ui, setRender, render, course, activeCourses, selectCourse, captureLabel, captureShort, isPastCapture, doUndo, doRedo, rate, jokerPoint } from './ctx.js';
import { esc, todayKey } from './util.js';
import { icon, $, menuDialog, toast, topDialog, closeAllDialogs } from './ui.js';
import { renderLesson, openPerson, personDialogRate, personDialogJoker, pickReason, termOf } from './views/lesson.js';
import { renderRound, rateCurrent, prepareRound, roundDate } from './views/round.js';
import { renderStats, openExport } from './views/stats.js';
import { renderSettings, openCourseEditor } from './views/settings.js';
import { openCaptureSheet } from './views/capture.js';
import { VERSION } from './version.js';

const TABS = [
  ['lesson', 'Unterricht', 'lesson'],
  ['round', 'Runde', 'round'],
  ['stats', 'Auswertung', 'chart'],
  ['settings', 'Einstellungen', 'settings'],
];

const app = $('#app');

function renderHead() {
  const c = course();
  const head = $('.head');
  const showDate = c && (ui.tab === 'lesson' || ui.tab === 'round');
  head.innerHTML = `
    <button class="hbtn course-btn" data-h="course" aria-label="Kurs wechseln, aktuell ${esc(c?.name || 'keiner')}">
      ${c ? `<span class="dot" style="background:${c.color}"></span><span class="name">${esc(c.name)}</span>` : '<span class="name">Handzeichen</span>'}
      ${activeCourses().length ? icon('chevron') : ''}
    </button>
    ${showDate ? `<button class="hbtn date-chip${isPastCapture() ? ' past' : ''}" data-h="date" aria-label="Datum und Nachtragen: ${esc(captureLabel())}"><span class="lg">${esc(captureLabel())}</span><span class="sm">${esc(captureShort())}</span></button>` : ''}
    <span class="spacer"></span>
    ${ui.focus ? `<button class="hbtn" data-h="focus-off">${icon('focus')}<span>Fokus beenden</span></button>` : ''}
    <button class="hbtn" data-h="undo" ${store.undo.length ? '' : 'disabled'} aria-label="Rückgängig${store.undo.length ? `: ${esc(store.undo[store.undo.length - 1].label)}` : ''}" title="Rückgängig (Strg+Z)">${icon('undo')}</button>
    <button class="hbtn" data-h="redo" ${store.redo.length ? '' : 'disabled'} aria-label="Wiederholen" title="Wiederholen (Strg+Y)">${icon('redo')}</button>
    ${c ? `<button class="hbtn" data-h="more" aria-label="Mehr zum Kurs">${icon('more')}</button>` : ''}`;
}

function renderNav() {
  const c = course();
  let remaining = 0;
  if (c && c.students.length) {
    const r = store.state.rounds[c.id];
    remaining = r && r.date === roundDate() ? M.roundQueue(store.state, c, roundDate()).length : 0;
  }
  $('.nav').innerHTML = TABS.map(([k, label, ic]) => `<button data-tab="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${k === 'round' && remaining && ui.tab !== 'round' ? `<span class="badge" aria-label="noch ${remaining}">${remaining}</span>` : ''}</button>`).join('');
}

function renderAll() {
  applyTheme();
  renderHead();
  renderNav();
  const main = $('main');
  main.onclick = main.onchange = main.onkeydown = main.onpointerdown = main.onpointerup = null;
  if (ui.tab === 'lesson') renderLesson(main);
  else if (ui.tab === 'round') renderRound(main);
  else if (ui.tab === 'stats') renderStats(main);
  else renderSettings(main);
  main.setAttribute('aria-label', TABS.find((t) => t[0] === ui.tab)[1]);
}

function go(tab) {
  if (ui.tab === tab && tab === 'stats') ui.stats.person = null;
  ui.tab = tab;
  ui.selecting = false;
  ui.selected.clear();
  ui.seatEdit = false;
  render();
  $('main').scrollTop = 0;
}

/* ---------- Kopf-Aktionen ---------- */

async function onHead(a) {
  const c = course();
  if (a === 'course') {
    const items = activeCourses().map((x) => ({ label: x.name, hint: x.subject, dot: x.color, id: x.id, current: x.id === c?.id }));
    const it = await menuDialog({ title: 'Kurs wählen', items: [...items, ...(items.length ? ['-'] : []), { label: 'Neuen Kurs anlegen', icon: 'plus', id: '__new' }] });
    if (!it) return;
    if (it.id === '__new') openCourseEditor(null);
    else { selectCourse(it.id); render(); }
  }
  if (a === 'date') openCaptureSheet();
  if (a === 'undo') doUndo();
  if (a === 'redo') doRedo();
  if (a === 'focus-off') { ui.focus = false; document.body.classList.remove('focus-mode'); render(); }
  if (a === 'more') {
    const it = await menuDialog({ title: c.name, items: [
      { label: 'Kurs bearbeiten', hint: 'Schülerliste, Kurstage, Sitzplan', icon: 'pencil', a: 'edit' },
      { label: 'Export', hint: 'PDF oder CSV', icon: 'download', a: 'export' },
      { label: ui.focus ? 'Fokusmodus beenden' : 'Fokusmodus', hint: 'nur Kacheln und Kopf', icon: 'focus', a: 'focus' },
    ] });
    if (!it) return;
    if (it.a === 'edit') openCourseEditor(c.id);
    if (it.a === 'export') openExport();
    if (it.a === 'focus') {
      ui.focus = !ui.focus;
      document.body.classList.toggle('focus-mode', ui.focus);
      if (ui.focus) ui.tab = 'lesson';
      render();
    }
  }
}

/* ---------- Tastenkürzel ---------- */

function targetIds() {
  if (ui.selecting && ui.selected.size) return [...ui.selected];
  const el = document.activeElement?.closest?.('[data-id]');
  if (el && $('main').contains(el)) return [el.dataset.id];
  return null;
}

function onKey(e) {
  const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !typing && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
  if (mod && !typing && (e.key === 'y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { e.preventDefault(); doRedo(); return; }
  if (typing || mod || e.altKey) return;
  const c = course();
  if (!c) return;
  const r = M.RATINGS.find((x) => x.key === e.key);
  const dlg = topDialog();
  if (r) {
    if (personDialogRate(r.v)) { e.preventDefault(); return; }
    if (dlg) return;
    if (ui.tab === 'round') { if (rateCurrent(r.v)) e.preventDefault(); return; }
    const ids = ui.tab === 'lesson' && targetIds();
    if (ids) { e.preventDefault(); rate(ids, r.v); }
    return;
  }
  if (e.key === 'j' || e.key === 'J') {
    if (personDialogJoker()) { e.preventDefault(); return; }
    if (dlg) return;
    const ids = ui.tab === 'lesson' && targetIds();
    if (ids) { e.preventDefault(); pickReason().then((reason) => { if (reason !== null) jokerPoint(ids, reason); }); }
    return;
  }
  if (dlg) return;
  if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); go('round'); return; }
  if (e.key === '/') {
    e.preventDefault();
    if (ui.tab !== 'lesson') go('lesson');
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
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#10201c' : '#24433d');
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
  // Beim lokalen Entwickeln keinen Cache, außer mit ?sw=1 (dann bleibt er an)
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
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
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
  ui.stats.period = termOf(todayKey()) === 'all' ? 'all' : termOf(todayKey());
  setRender(renderAll);
  on(() => { renderAll(); syncWakeLock(); });

  $('.head').addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b) onHead(b.dataset.h); });
  $('.nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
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
  if (action === 'runde') ui.tab = 'round';

  renderAll();
  syncWakeLock();
  if (action === 'nachtragen' && course()) openCaptureSheet();
  setupSW();
}

boot().catch((err) => {
  console.error(err);
  $('main').innerHTML = `<div class="empty"><h2>Die App konnte nicht starten</h2><p>${esc(err.message)}</p></div>`;
});

export { openPerson, closeAllDialogs, prepareRound };
