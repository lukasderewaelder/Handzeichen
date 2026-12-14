// DOM-Hilfen: Symbole, Dialoge, Rückmeldungen, Datei speichern/teilen.
import { esc } from './util.js';

const P = {
  chevron: '<path d="M6 9l6 6 6-6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  select: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  list: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  seat: '<rect x="3.5" y="4" width="7.5" height="5" rx="1"/><rect x="13" y="4" width="7.5" height="5" rx="1"/><rect x="3.5" y="11" width="7.5" height="5" rx="1"/><rect x="13" y="11" width="7.5" height="5" rx="1"/><path d="M4 20h16"/>',
  lesson: '<path d="M7 11V5.5a1.5 1.5 0 013 0V10"/><path d="M10 10V4.5a1.5 1.5 0 013 0V10"/><path d="M13 10V5.5a1.5 1.5 0 013 0V12"/><path d="M16 9.5a1.5 1.5 0 013 0V14a7 7 0 01-7 7h-.5a6.5 6.5 0 01-5.6-3.2L3.6 13.6a1.5 1.5 0 012.5-1.6L7 13.4V11"/>',
  round: '<path d="M4 12a8 8 0 0113.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 01-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><rect x="7.5" y="11" width="3" height="6" rx=".5"/><rect x="12.5" y="7" width="3" height="10" rx=".5"/><rect x="17.5" y="13" width="2.5" height="4" rx=".5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="7"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 20V9M7 13.5l5-5 5 5"/><path d="M5 4h14"/>',
  share: '<circle cx="6" cy="12" r="2.3"/><circle cx="17.5" cy="6" r="2.3"/><circle cx="17.5" cy="18" r="2.3"/><path d="M8.1 11l7.3-3.9M8.1 13l7.3 3.9"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M15.5 4.5l4 4L8 20H4v-4z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  absent: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M14.5 4v4.5H19M8.5 12.5h7M8.5 16h5"/>',
  tally: '<path d="M6 5v14M10 5v14M14 5v14M18 5v14M3.5 15.5l17-7"/>',
  import: '<path d="M14 3.5H6.5v17h11V7z"/><path d="M14 3.5V7h3.5M12 10.5v6M9.5 14l2.5 2.5 2.5-2.5"/>',
  focus: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  file: '<path d="M14 3.5H6.5v17h11V7z"/><path d="M14 3.5V7h3.5"/>',
  sort: '<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M14 6h7M14 12h5M14 18h3"/>',
  skip: '<path d="M5 6l8 6-8 6z"/><path d="M17 6v12"/>',
  move: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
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

/* ---------- Dialoge ---------- */

const openDialogs = [];

/**
 * Dialog öffnen. body: HTML-String oder Element. Liefert { el, body, close }.
 * Schließen gibt den Fokus an das auslösende Element zurück.
 */
export function openDialog({ title, sub = '', body = '', foot = '', wide = false, onClose, label } = {}) {
  const returnFocus = document.activeElement;
  const returnId = returnFocus?.closest?.('[data-id]')?.dataset.id;
  const id = 'dlg' + Math.random().toString(36).slice(2, 7);
  const el = h(`<dialog class="sheet${wide ? ' wide' : ''}" aria-labelledby="${id}">
    <div class="sheet-head">
      <h2 id="${id}">${esc(title)}${sub ? `<span class="sub">${sub}</span>` : ''}</h2>
      <button class="iconbtn" data-close aria-label="Schließen">${icon('x')}</button>
    </div>
    <div class="sheet-body"></div>
    ${foot ? `<div class="sheet-foot">${foot}</div>` : ''}
  </dialog>`);
  if (label) el.setAttribute('aria-label', label);
  const bodyEl = el.querySelector('.sheet-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.append(body);
  document.body.append(el);
  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    el.close();
    el.remove();
    openDialogs.splice(openDialogs.indexOf(api), 1);
    onClose?.(result);
    // Fokus zurückgeben; wurde die Kachel neu gezeichnet, die neue mit derselben Person suchen
    setTimeout(() => {
      if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
      else if (returnId) document.querySelector(`main [data-id="${returnId}"]`)?.focus({ preventScroll: true });
    }, 0);
  };
  el.addEventListener('click', (e) => {
    if (e.target === el) close(); // Klick auf Hintergrund
    if (e.target.closest('[data-close]')) close();
  });
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  const api = { el, body: bodyEl, close, foot: el.querySelector('.sheet-foot') };
  openDialogs.push(api);
  el.showModal();
  return api;
}

export const topDialog = () => openDialogs[openDialogs.length - 1] || null;
export const closeAllDialogs = () => [...openDialogs].reverse().forEach((d) => d.close());

/** Rückfrage; löst mit true/false auf */
export function confirmDialog({ title, text, ok = 'OK', danger = false, cancel = 'Abbrechen' }) {
  return new Promise((resolve) => {
    let result = false;
    const d = openDialog({
      title,
      body: `<p style="margin:0">${text}</p>`,
      foot: `<button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onClose: () => resolve(result),
    });
    d.el.querySelector('[data-ok]').addEventListener('click', () => { result = true; d.close(); });
    d.el.querySelector('[data-ok]').focus();
  });
}

/** Auswahlmenü als Dialog */
export function menuDialog({ title, items }) {
  return new Promise((resolve) => {
    let result = null;
    const body = h(`<div class="menu">${items.map((it, i) => it === '-' ? '<hr>' :
      `<button data-i="${i}" ${it.current ? 'aria-current="true"' : ''}>${it.icon ? icon(it.icon) : ''}${it.dot ? `<span class="dot" style="background:${it.dot}"></span>` : ''}<span>${esc(it.label)}</span>${it.hint ? `<span class="hint">${esc(it.hint)}</span>` : ''}</button>`).join('')}</div>`);
    const d = openDialog({ title, body, onClose: () => resolve(result) });
    d.body.style.padding = '0';
    body.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      result = items[Number(b.dataset.i)];
      d.close();
    });
  });
}

/* ---------- Rückmeldung ---------- */

export function toast(text, { action, onAction, ms = 4000 } = {}) {
  let box = $('.toasts');
  if (!box) { box = h('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.append(box); }
  const t = h(`<div class="toast"><span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}</div>`);
  box.append(t);
  while (box.children.length > 2) box.firstElementChild.remove();
  const kill = () => t.remove();
  t.querySelector('button')?.addEventListener('click', () => { onAction?.(); kill(); });
  setTimeout(kill, ms);
}

export function vibrate(on, ms = 12) {
  if (on && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* egal */ }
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
  catch (err) { if (err.name !== 'AbortError') toast('Teilen ist hier nicht möglich. Die Datei wird gespeichert.'); else return false; }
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
