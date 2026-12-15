// DOM-Hilfen: Symbole, Seitenleiste (Panel), Rückfragen, Auswahl-Chips, Rückmeldungen, Dateien.
import { esc } from './util.js';
import { on } from './store.js';

const P = {
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 20V9M7 13.5l5-5 5 5"/><path d="M5 4h14"/>',
  share: '<circle cx="6" cy="12" r="2.3"/><circle cx="17.5" cy="6" r="2.3"/><circle cx="17.5" cy="18" r="2.3"/><path d="M8.1 11l7.3-3.9M8.1 13l7.3 3.9"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  // Raum-Symbole
  door: '<path d="M6 21V4.5A1.5 1.5 0 017.5 3h9A1.5 1.5 0 0118 4.5V21"/><path d="M3.5 21h17"/><circle cx="14.5" cy="12.5" r="1"/>',
  room: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M7 8h4M13 8h4M7 12.5h4M13 12.5h4"/><path d="M6.5 17h11"/>',
  spot: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  rewind: '<path d="M12 7v5l3 2"/><path d="M3.5 12a8.5 8.5 0 102.6-6.1"/><path d="M3 4v4.5h4.5"/>',
  lens: '<path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20v-11"/>',
  lasso: '<path d="M5 9.5C5 6.5 8 4 12 4s7 2.5 7 5.5S16 15 12 15c-1.6 0-3-.3-4.2-.9"/><path d="M7.8 14.1C6 15 5.5 16.5 6.5 18s3 1.5 3.5 0"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  focus: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  pencil: '<path d="M15.5 4.5l4 4L8 20H4v-4z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  tally: '<path d="M6 5v14M10 5v14M14 5v14M18 5v14M3.5 15.5l17-7"/>',
  import: '<path d="M14 3.5H6.5v17h11V7z"/><path d="M14 3.5V7h3.5M12 10.5v6M9.5 14l2.5 2.5 2.5-2.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="7"/>',
  safe: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5v1M12 14.5v1M8.5 12h1M14.5 12h1"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M14.5 4v4.5H19M8.5 12.5h7M8.5 16h5"/>',
  absent: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  skip: '<path d="M5 6l8 6-8 6z"/><path d="M17 6v12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1"/><path d="M5 8.5V20h14V8.5M10 12.5h4"/>',
};

export function icon(name, cls = '') {
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* ---------- Seitenleiste ---------- */

// Es gibt genau eine Seitenleiste. Sie liegt rechts (Arbeit am Kurs) oder links (Flur: Kurse und App).
// Auf breiten Bildschirmen steht sie neben dem Raum, der Raum bleibt bedienbar.
let panel = null;
const panelListeners = new Set();
export const onPanel = (fn) => { panelListeners.add(fn); return () => panelListeners.delete(fn); };
const panelChanged = () => panelListeners.forEach((fn) => fn(panel));

function focusKey(el) {
  const attrs = [...el.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'name' || a.name === 'id');
  if (!attrs.length) return null;
  return el.tagName.toLowerCase() + attrs.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
}

/**
 * Seitenleiste öffnen. spec: { id, title, sub, side, wide, live, render(body, api), back, onClose }
 * live: bei jeder Datenänderung neu zeichnen (Fokus und Scrollstand bleiben).
 */
export function openPanel(spec) {
  const el = $('#panel');
  const opener = panel ? panel.opener : document.activeElement;
  closePanel({ silent: true, keepFocus: true });
  const titleId = 'pt-' + Math.random().toString(36).slice(2, 7);
  el.hidden = false;
  el.dataset.side = spec.side || 'right';
  el.dataset.id = spec.id || '';
  el.classList.toggle('wide', !!spec.wide);
  el.setAttribute('aria-labelledby', titleId);
  el.innerHTML = `<div class="p-head">
      ${spec.back ? `<button class="iconbtn" data-p-back aria-label="Zurück">${icon('back')}</button>` : ''}
      <div class="p-title"><h2 id="${titleId}">${esc(spec.title)}</h2>${spec.sub ? `<span class="p-sub">${spec.sub}</span>` : ''}</div>
      <button class="iconbtn" data-p-close aria-label="Seitenleiste schließen">${icon('x')}</button>
    </div><div class="p-body"></div>`;
  const body = el.querySelector('.p-body');
  const api = {
    id: spec.id, el, body, spec, opener,
    close: () => closePanel(),
    redraw: () => draw(),
    setTitle: (t, sub) => { el.querySelector('h2').textContent = t; if (sub !== undefined) { const s = el.querySelector('.p-sub'); if (s) s.innerHTML = sub; } },
  };
  const draw = () => {
    const st = body.scrollTop;
    const a = document.activeElement;
    const key = a && body.contains(a) ? focusKey(a) : null;
    spec.render(body, api);
    body.scrollTop = st;
    if (key) body.querySelector(key)?.focus({ preventScroll: true });
  };
  el.onclick = (e) => {
    if (e.target.closest('[data-p-close]')) closePanel();
    else if (e.target.closest('[data-p-back]')) spec.back();
  };
  panel = api;
  api.off = spec.live ? on(() => { if (panel === api) draw(); }) : null;
  document.body.dataset.panel = el.dataset.side;
  draw();
  panelChanged();
  requestAnimationFrame(() => {
    const first = body.querySelector('[autofocus]') || el.querySelector('h2');
    first?.setAttribute('tabindex', first.tabIndex < 0 ? '-1' : first.getAttribute('tabindex') || '');
    first?.focus({ preventScroll: true });
  });
  return api;
}

export function closePanel({ silent = false, keepFocus = false } = {}) {
  if (!panel) return;
  const p = panel;
  panel = null;
  p.off?.();
  p.spec.onClose?.();
  const el = $('#panel');
  el.hidden = true;
  el.innerHTML = '';
  delete document.body.dataset.panel;
  if (!silent) panelChanged();
  if (!keepFocus) {
    const o = p.opener;
    setTimeout(() => {
      if (o && document.contains(o)) o.focus({ preventScroll: true });
      else if (o?.dataset?.id) $(`#room [data-id="${CSS.escape(o.dataset.id)}"]`)?.focus({ preventScroll: true });
    }, 0);
  }
}

export const currentPanel = () => panel;

/* ---------- Rückfragen (mittig) ---------- */

const modals = [];
export const topModal = () => modals[modals.length - 1] || null;

export function openModal({ title, body = '', foot = '', wide = false, onClose }) {
  const returnFocus = document.activeElement;
  const id = 'md' + Math.random().toString(36).slice(2, 7);
  const el = h(`<dialog class="modal${wide ? ' wide' : ''}" aria-labelledby="${id}">
    <div class="m-head"><h2 id="${id}">${esc(title)}</h2><button class="iconbtn" data-close aria-label="Schließen">${icon('x')}</button></div>
    <div class="m-body"></div>${foot ? `<div class="m-foot">${foot}</div>` : ''}</dialog>`);
  const b = el.querySelector('.m-body');
  if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  document.body.append(el);
  let closed = false;
  const api = { el, body: b, foot: el.querySelector('.m-foot') };
  api.close = (r) => {
    if (closed) return;
    closed = true;
    el.close(); el.remove();
    modals.splice(modals.indexOf(api), 1);
    onClose?.(r);
    setTimeout(() => { if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true }); }, 0);
  };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) api.close(); });
  el.addEventListener('cancel', (e) => { e.preventDefault(); api.close(); });
  modals.push(api);
  el.showModal();
  return api;
}

export function confirmDialog({ title, text, ok = 'OK', danger = false, cancel = 'Abbrechen' }) {
  return new Promise((resolve) => {
    let result = false;
    const d = openModal({
      title, body: `<p>${text}</p>`,
      foot: `<button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onClose: () => resolve(result),
    });
    const b = d.el.querySelector('[data-ok]');
    b.addEventListener('click', () => { result = true; d.close(); });
    b.focus();
  });
}

/* ---------- Auswahl-Chips an einer Stelle (Marker, Joker-Grund) ---------- */

let chipsOpen = null;
export const chipsAreOpen = () => !!chipsOpen;
export const cancelChips = () => chipsOpen?.cancel();

/** items: [{ label, sub?, value }]. Löst mit value oder undefined (abgebrochen) auf. */
export function chooseAt({ x, y, title, items }) {
  chipsOpen?.cancel();
  return new Promise((resolve) => {
    const el = h(`<div class="chips-pop" role="dialog" aria-label="${esc(title)}">
      <p class="cp-title">${esc(title)}</p>
      ${items.map((it, i) => `<button data-i="${i}">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('')}
    </div>`);
    document.body.append(el);
    const r = el.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    el.style.left = `${Math.max(8, Math.min(vw - r.width - 8, x - r.width / 2))}px`;
    el.style.top = `${Math.max(8, Math.min(vh - r.height - 8, y - r.height / 2))}px`;
    const done = (v) => {
      if (!chipsOpen) return;
      chipsOpen = null;
      el.remove();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
      resolve(v);
    };
    const outside = (e) => { if (!el.contains(e.target)) { e.stopPropagation(); e.preventDefault(); done(undefined); } };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(undefined); } };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) done(items[Number(b.dataset.i)].value); });
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    document.addEventListener('keydown', key, true);
    chipsOpen = { cancel: () => done(undefined) };
    el.querySelector('button')?.focus();
  });
}

/* ---------- Rückmeldung ---------- */

export function toast(text, { action, onAction, ms = 4200 } = {}) {
  let box = $('.toasts');
  if (!box) { box = h('<div class="toasts" role="status" aria-live="polite"></div>'); ($('.stage') || document.body).append(box); }
  const t = h(`<div class="toast"><span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}</div>`);
  box.append(t);
  while (box.children.length > 2) box.firstElementChild.remove();
  const kill = () => t.remove();
  t.querySelector('button')?.addEventListener('click', () => { onAction?.(); kill(); });
  setTimeout(kill, ms);
}

export function vibrate(onoff, ms = 12) {
  if (onoff && navigator.vibrate && navigator.userActivation?.hasBeenActive) try { navigator.vibrate(ms); } catch { /* egal */ }
}

/* ---------- Dateien ---------- */

export function saveFile(data, filename, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canShareFiles() {
  try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] }); }
  catch { return false; }
}

export async function shareFile(data, filename, type) {
  const file = new File([data], filename, { type });
  try { await navigator.share({ files: [file], title: filename }); return true; }
  catch (err) { if (err.name === 'AbortError') return false; toast('Teilen ist hier nicht möglich. Die Datei wird gespeichert.'); }
  saveFile(data, filename, type);
  return true;
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    inp.addEventListener('change', () => resolve(inp.files[0] || null));
    inp.click();
  });
}
