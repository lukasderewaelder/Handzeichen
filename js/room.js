// Der Raum: Pulte im Grundriss, Bewertungsring (halten und ziehen), Auswahl, Umsetzen, Strichliste, Runde.
import * as M from './model.js';
import { store, commit } from './store.js';
import {
  ui, nav, course, captureDate, nameMap, rate, jokerPoint, addMarker, toggleAbsent, isAbsent, render, vcls,
  entriesOfCapture, termOf, isPastCapture,
} from './ctx.js';
import { roundInfo, rateCurrent } from './round.js';
import { esc, todayKey, fmtNum, daysBetween, norm, clamp, softHyphenate } from './util.js';
import { chooseAt, toast, vibrate } from './ui.js';

/* ---------- Zeichnen ---------- */

export function markHtml(e, markers) {
  if (e.type === 'rating') return `<i class="m ${vcls(e.value)}">${M.ratingByV(e.value).sym}</i>`;
  if (e.type === 'joker') return '<i class="m jp" title="Joker-Punkt">★</i>';
  if (e.type === 'redeem') return '<i class="m jp" title="Joker eingelöst">J✓</i>';
  if (e.type === 'marker') return `<i class="m mk">${esc(markers.find((m) => m.id === e.value)?.short || '?')}</i>`;
  return '';
}

/** Striche wie auf Papier: je fünf als Bündel */
export function tallySvg(n) {
  if (n > 12) return `<b class="tn">${n}</b>`;
  const groups = Math.floor(n / 5), rest = n % 5;
  const w = groups * 17 + rest * 3.6 + 2;
  let d = '';
  let x = 1.5;
  for (let g = 0; g < groups; g++) {
    for (let i = 0; i < 4; i++) d += `M${x + i * 3.4} 2v10`;
    d += `M${x - 1} 10.5L${x + 11.2} 3.5`;
    x += 17;
  }
  for (let i = 0; i < rest; i++) d += `M${x + i * 3.6} 2v10`;
  return `<svg class="tsv" viewBox="0 0 ${w} 14" width="${w}" height="14" aria-hidden="true"><path d="${d}"/></svg>`;
}

export const TALLY_KEYS = () => [
  ...M.RATINGS.map((r) => ({ key: 'r' + r.v, sym: r.sym, cls: vcls(r.v), label: r.label })),
  { key: 'joker', sym: '★', cls: 'jp', label: 'Joker-Punkt' },
  ...store.state.settings.markers.map((m) => ({ key: m.id, sym: m.short, cls: 'mk', label: m.name })),
];

function buildInfo(c) {
  const s = store.state;
  const date = captureDate();
  const markers = s.settings.markers;
  const names = nameMap(c);
  const marks = new Map(c.students.map((p) => [p.id, []]));
  for (const e of entriesOfCapture(c, date)) if (e.type !== 'note' && marks.has(e.studentId)) marks.get(e.studentId).push(e);
  const jk = new Map(c.students.map((p) => [p.id, []]));
  for (const e of s.entries) if (e.courseId === c.id && (e.type === 'joker' || e.type === 'redeem') && jk.has(e.studentId)) jk.get(e.studentId).push(e);
  const absent = new Set(s.absences[c.id]?.[date || todayKey()] || []);
  const info = { c, names, marks, markers, absent, jokers: new Map() };
  for (const [id, list] of jk) info.jokers.set(id, M.jokerState(list, c.jokerPoints).available);
  if (c.view.size === 'detail' && !ui.lens) {
    info.detail = M.courseStats(s, c, M.periodRange(termOf(todayKey()), s.settings));
    info.last = M.lastRated(s, c.id);
  }
  if (ui.lens) {
    info.lens = M.courseStats(s, c, M.periodRange(ui.stats.period, s.settings, todayKey(), ui.stats.custom));
    info.watch = new Set(M.watchList(c, info.lens).map((w) => w.id));
  }
  const q = norm(ui.search.trim());
  if (q) info.hit = new Set(c.students.filter((p) => norm(`${p.first} ${p.last} ${names[p.id]}`).includes(q)).map((p) => p.id));
  if (ui.mode === 'round') info.round = roundInfo();
  if (ui.fx && Date.now() - ui.fx.at < 900) info.fx = ui.fx;
  return info;
}

function deskInner(p, x) {
  const id = p.id;
  const absent = x.absent.has(id);
  let low = '';
  if (ui.mode === 'tally') {
    const cnt = ui.tally.counts[id] || {};
    low = TALLY_KEYS().filter((k) => cnt[k.key]).map((k) => `<span class="tl ${k.cls}"><b>${esc(k.sym)}</b>${tallySvg(cnt[k.key])}</span>`).join('');
  } else if (x.lens) {
    const st = x.lens.per[id];
    low = `<span class="ln"><b>${st.n}</b>×${st.avg != null ? ` <span class="${st.n < 3 ? 'pale' : ''}">Ø ${fmtNum(st.avg)}</span>` : ''}</span>`;
  } else if (absent) {
    low = '<span class="gone">fehlt</span>';
  } else {
    const ms = x.marks.get(id) || [];
    const shown = ms.slice(-5).map((e) => markHtml(e, x.markers)).join('');
    low = `${ms.length > 5 ? `<i class="m more">+${ms.length - 5}</i>` : ''}${shown}`;
  }
  const jok = x.jokers.get(id);
  let detail = '';
  if (x.detail) {
    const st = x.detail.per[id];
    const lr = x.last[id];
    const ago = lr && lr.date !== '0000-00-00' ? daysBetween(lr.date, todayKey()) : null;
    detail = `<span class="dt">${st.avg != null ? `<span class="${st.n < 3 ? 'pale' : ''}">Ø ${fmtNum(st.avg)}</span> · ` : ''}${st.n}× · ${ago == null ? 'nie' : ago === 0 ? 'heute' : `vor ${ago} T.`}</span>`;
  }
  return `<span class="nm">${esc(softHyphenate(x.names[id]))}</span><span class="lo">${low}</span>${detail}${jok && !x.lens ? `<span class="jk" title="${jok} Joker verfügbar">★${jok > 1 ? jok : ''}</span>` : ''}`;
}

function deskLabel(p, x) {
  const id = p.id;
  const parts = [M.fullName(p)];
  if (x.absent.has(id)) parts.push('abwesend');
  const ms = x.marks.get(id) || [];
  if (ms.length && !x.absent.has(id)) parts.push(`heute ${ms.map((e) => e.type === 'rating' ? M.ratingByV(e.value).sym : e.type === 'joker' ? 'Joker-Punkt' : e.type === 'marker' ? (x.markers.find((m) => m.id === e.value)?.short || '') : 'Joker eingelöst').join(' ')}`);
  if (x.jokers.get(id)) parts.push(`${x.jokers.get(id)} Joker`);
  if (ui.mode === 'select') parts.push(ui.selected.has(id) ? 'ausgewählt' : 'nicht ausgewählt');
  return parts.join(', ');
}

function deskClass(p, x, base = 'desk') {
  const id = p.id;
  const cls = [base];
  if (x.absent.has(id)) cls.push('absent');
  if (ui.selected.has(id)) cls.push('sel');
  if (x.hit && !x.hit.has(id)) cls.push('faded');
  if (x.hit && x.hit.has(id)) cls.push('hit');
  if (x.watch?.has(id)) cls.push('watch');
  if (x.round) {
    if (x.round.current === id) cls.push('spot');
    else cls.push('dim');
    if (x.round.rated.has(id)) cls.push('done');
  }
  if (x.fx?.ids.includes(id)) cls.push('fx', x.fx.cls);
  if (ui.arrangePick?.tray === id || (ui.arrangePick?.seat && x.c.seat.map[ui.arrangePick.seat] === id)) cls.push('picked');
  return cls.join(' ');
}

function desk(p, x, extra = '') {
  const fx = x.fx?.ids.includes(p.id) ? ` data-fx="${esc(x.fx.sym)}"` : '';
  return `<button class="${deskClass(p, x)}" data-id="${p.id}"${extra}${fx} aria-label="${esc(deskLabel(p, x))}">${deskInner(p, x)}</button>`;
}

function emptyHtml() {
  const t = store.state.settings.terms;
  const yr = (k) => `${Number(k.slice(8))}.${Number(k.slice(5, 7))}.${k.slice(0, 4)}`;
  return `<div class="welcome">
    <svg class="w-ring" viewBox="-100 -100 200 200" aria-hidden="true">${ringPaths(30, 92)}<circle r="26" class="w-c"/></svg>
    <h1>Handzeichen</h1>
    <p class="lead">Dein Kurs als Raum: Jede Person hat ein Pult. Halte einen Namen kurz gedrückt, bis der Ring erscheint, und ziehe in eine Richtung. Nach oben ist gut, nach unten schwach.</p>
    <ol>
      <li><b>Kurs mit Schülerliste anlegen.</b> Eine Liste aus Excel oder einem Textdokument lässt sich einfügen.</li>
      <li><b>Halbjahre prüfen.</b> Eingestellt ist ${yr(t.h1.start)} bis ${yr(t.h2.end)}. Die Ferien sind je Bundesland verschieden.</li>
    </ol>
    <div class="w-acts"><button class="btn primary" data-w="new">Kurs anlegen</button><button class="btn" data-w="demo">Beispielkurs ausprobieren</button></div>
    <p class="hint">Alle Daten bleiben auf diesem Gerät. Die App läuft auch ohne Internet.</p>
  </div>`;
}

export function renderRoom(root, tray) {
  const c = course();
  root.className = 'room';
  tray.hidden = true;
  tray.innerHTML = '';
  if (!c) { root.classList.add('is-empty'); root.innerHTML = emptyHtml(); return; }
  if (!c.students.length) {
    root.classList.add('is-empty');
    root.innerHTML = `<div class="welcome small"><h1>${esc(c.name)}</h1><p class="lead">Der Raum ist noch leer. Trage die Schülerliste ein oder füge sie aus Excel ein.</p><div class="w-acts"><button class="btn primary" data-w="edit">Schülerliste eintragen</button></div></div>`;
    return;
  }
  const x = buildInfo(c);
  const seatMode = c.seat.on && c.view.mode === 'seat';
  root.classList.add(seatMode ? 'is-seat' : 'is-list', `size-${c.view.size}`, `mode-${ui.mode}`);
  if (ui.focus) root.classList.add('is-focus');
  if (seatMode) {
    const map = c.seat.map;
    const byId = new Map(c.students.map((p) => [p.id, p]));
    const R = c.seat.rows, B = c.seat.benches;
    let html = '';
    for (let r = R; r >= 1; r--) {
      for (let b = 1; b <= B; b++) {
        html += `<div class="bench" style="grid-row:${R - r + 1};grid-column:${b}" role="group" aria-label="Reihe ${r}, Bank ${b}">`;
        for (let side = 0; side < 2; side++) {
          const key = M.seatKey(r, b, side);
          const p = byId.get(map[key]);
          if (p) html += desk(p, x, ` data-seat="${key}"`);
          else html += ui.mode === 'arrange'
            ? `<button class="chair${ui.arrangePick ? ' target' : ''}" data-seat="${key}" aria-label="Freier Platz, Reihe ${r}">frei</button>`
            : `<span class="chair" data-seat="${key}" aria-hidden="true"></span>`;
        }
        html += '</div>';
      }
    }
    root.innerHTML = `<div class="floor" style="--rows:${R};--benches:${B}">${html}</div>`;
    const loose = M.unseated(c);
    if (loose.length || ui.mode === 'arrange') {
      tray.hidden = false;
      tray.innerHTML = `<span class="t-label">${ui.mode === 'arrange' ? 'Ablage' : 'Ohne Platz'}</span>
        <div class="t-list" data-tray>${loose.map((p) => desk(p, x, ' data-loose')).join('') || '<span class="hint">Hierher ziehen, wer keinen Platz haben soll.</span>'}</div>`;
    }
  } else {
    const list = M.orderStudents(store.state, c, c.view.sort);
    root.innerHTML = `<div class="floor">${list.map((p) => desk(p, x)).join('')}</div>`;
  }
  ui.fx = null;
  fit(root, c, seatMode, x);
}

/* ---------- Einpassen: der Raum scrollt nicht, die Pulte passen sich an ---------- */

const SIZES = {
  compact: { asp: 3.1, max: 50, min: 34, k: 0.4 },
  standard: { asp: 2.2, max: 78, min: 44, k: 0.3 },
  detail: { asp: 1.7, max: 116, min: 62, k: 0.25 },
};

let lastFit = null;
function fit(root, c, seatMode, x) {
  const floor = root.querySelector('.floor');
  if (!floor) return;
  const cs = getComputedStyle(root);
  const W = root.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const H = root.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (W <= 0 || H <= 0) return;
  const cfg = SIZES[c.view.size] || SIZES.standard;
  const gap = W < 520 ? 6 : 10;
  let tw, th, cols = 0;
  if (seatMode) {
    const B = c.seat.benches, R = c.seat.rows;
    const narrow = W < 520;
    const aisle = narrow ? clamp(W * 0.025, 5, 10) : clamp(W * 0.035, 8, 34);
    let rowGap = clamp(H * 0.025, 6, 22);
    tw = (W - (B - 1) * aisle - B * 3) / (2 * B);
    const rowH = (H - (R - 1) * rowGap) / R;
    // Hochkant-Handy: schmale Pulte etwas höher als breit (Platz für Wertungen), übrige Höhe in die Gänge zwischen den Reihen
    th = narrow ? Math.min(rowH, Math.max(tw * 1.6, 84)) : Math.min(rowH, (tw / cfg.asp) * 1.35, cfg.max);
    if (narrow && R > 1 && th < rowH) rowGap = Math.min(rowGap + ((rowH - th) * R) / (R - 1), 44);
    floor.style.setProperty('--aisle', `${aisle}px`);
    floor.style.setProperty('--rowgap', `${rowGap}px`);
  } else {
    const n = c.students.length;
    // Größte Pulthöhe; bei Gleichstand die Anordnung, deren Umriss am besten zum Raum passt
    const opts = [];
    for (let k = 1; k <= n; k++) {
      const rows = Math.ceil(n / k);
      const cw = (W - gap * (k - 1)) / k;
      const rh = (H - gap * (rows - 1)) / rows;
      const hh = Math.min(rh, cw / cfg.asp, cfg.max);
      const ww = Math.min(cw, hh * cfg.asp * 1.5);
      const gw = k * ww + gap * (k - 1), gh = rows * hh + gap * (rows - 1);
      opts.push({ k, h: hh, w: ww, err: Math.abs(Math.log(gw / gh / (W / H))) });
    }
    const maxH = Math.max(...opts.map((o) => o.h));
    const best = opts.filter((o) => o.h >= maxH - 1).sort((a, b) => a.err - b.err)[0];
    cols = best.k;
    // Pulte dürfen die Höhe füllen: größere Tippflächen, gerade auf dem Handy
    const rows = Math.ceil(n / cols);
    th = Math.max(best.h, Math.min((H - gap * (rows - 1)) / rows, cfg.max));
    tw = Math.min((W - gap * (cols - 1)) / cols, cfg.max * cfg.asp * 1.4);
  }
  const scroll = th < cfg.min;
  if (scroll) {
    th = cfg.min;
    if (!seatMode) {
      cols = Math.max(1, Math.floor((W + gap) / (th * cfg.asp + gap)));
      tw = (W - gap * (cols - 1)) / cols;
    }
  }
  root.classList.toggle('scrolls', scroll);
  const longest = Math.max(4, ...Object.values(x.names).map((n) => n.length));
  // Hohe, schmale Pulte (Sitzplan hochkant am Handy): Name oben in zwei Zeilen mit Silbentrennung, Wertungen darunter
  const tall = th > tw * 1.35 && tw < 120;
  const inline = c.view.size === 'compact' && !tall;
  const tight = tw < 70 && !tall;
  let fs;
  if (tall) {
    fs = clamp(Math.min((tw - 6) / (6 * 0.64), th * 0.2), 11, 20);
  } else {
    fs = clamp(th * cfg.k * (inline ? 1 : 1.05), 11, 26);
    // Innenabstand des Pults wächst mit der Schrift (in em), außer bei sehr schmalen Pulten
    fs = Math.min(fs, (tw - (inline ? 40 : tight ? 8 : 4)) / (longest * 0.7 + (tight ? 0 : 1.1)));
    fs = Math.max(fs, 10);
  }
  floor.classList.toggle('tight', tight);
  floor.classList.toggle('tall', tall);
  floor.style.setProperty('--tw', `${tw}px`);
  floor.style.setProperty('--th', `${th}px`);
  floor.style.setProperty('--fs', `${fs}px`);
  floor.style.setProperty('--gap', `${gap}px`);
  if (cols) floor.style.setProperty('--cols', cols);
  // Einzelne lange Namen, die trotzdem nicht passen, bekommen eine eigene kleinere Schrift
  for (const nm of floor.querySelectorAll('.desk .nm')) {
    nm.style.fontSize = ''; nm.classList.remove('one');
    if (tall) {
      // lieber eine Zeile etwas kleiner als eine Trennung; sonst höchstens zwei Zeilen
      nm.classList.add('one');
      const ratio = nm.clientWidth / nm.scrollWidth;
      if (ratio >= 1) continue;
      if (ratio >= 0.85) { nm.style.fontSize = `${fs * ratio - 0.2}px`; continue; }
      nm.classList.remove('one');
      let f = fs;
      const over = () => nm.scrollWidth > nm.clientWidth + 1 || nm.scrollHeight > f * 1.1 * 2 + 2;
      while (over() && f > 9) { f -= 0.5; nm.style.fontSize = `${f}px`; }
    } else if (nm.scrollWidth > nm.clientWidth + 1) nm.style.fontSize = `${Math.max(8, (fs * nm.clientWidth) / nm.scrollWidth - 0.2)}px`;
  }
  lastFit = { W, H };
}

export function refit(root) {
  const c = course();
  if (!c || !root.querySelector('.floor')) return;
  const W = root.clientWidth, H = root.clientHeight;
  if (lastFit && Math.abs(lastFit.W - W) < 2 && Math.abs(lastFit.H - H) < 2) return;
  render();
}

/* ---------- Bewertungsring ---------- */

const R0 = 36, R1 = 100;
const SECT = [
  { k: 'r', v: 2 }, { k: 'r', v: 1 }, { k: 'r', v: 0 }, { k: 'r', v: -1 }, { k: 'r', v: -2 },
  { k: 'absent' }, { k: 'marker' }, { k: 'joker' },
];

const pt = (deg, r) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r];
function sectorPath(i, r0, r1) {
  const a0 = i * 45 - 22.5 + 1.2, a1 = i * 45 + 22.5 - 1.2;
  const [x0, y0] = pt(a0, r1), [x1, y1] = pt(a1, r1), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r1} ${r1} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}A${r0} ${r0} 0 0 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z`;
}
function ringPaths(r0, r1) {
  return SECT.map((s, i) => `<path class="sec s${i} ${s.k === 'r' ? vcls(s.v) : s.k}" d="${sectorPath(i, r0, r1)}" data-s="${i}"/>`).join('');
}

function sectorText(i, id) {
  const s = SECT[i];
  const markers = store.state.settings.markers;
  if (s.k === 'r') { const r = M.ratingByV(s.v); return { sym: r.sym, label: r.label }; }
  if (s.k === 'absent') return isAbsent(id) ? { sym: 'da', label: 'wieder anwesend' } : { sym: 'fehlt', label: 'abwesend' };
  if (s.k === 'marker') return markers.length === 1 ? { sym: markers[0].short, label: markers[0].name } : { sym: 'M', label: markers.length ? 'Marker wählen' : 'keine Marker' };
  return { sym: '★', label: 'Joker-Punkt' };
}

let ring = null; // { el, id, cx, cy, sticky, active }

function openRing(id, cx, cy, { sticky = false } = {}) {
  closeRing();
  const c = course();
  const p = c.students.find((s) => s.id === id);
  const m = R1 + 8;
  cx = clamp(cx, m, innerWidth - m);
  cy = clamp(cy, m, innerHeight - m);
  const el = document.createElement('div');
  el.className = 'ring';
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', `Aktionen für ${M.fullName(p)}`);
  el.style.left = `${cx}px`;
  el.style.top = `${cy}px`;
  const labels = SECT.map((s, i) => {
    const t = sectorText(i, id);
    const [lx, ly] = pt(i * 45, (R0 + R1) / 2 + 2);
    return `<button class="rl s${i}" role="menuitem" data-s="${i}" style="transform:translate(calc(${lx.toFixed(1)}px - 50%),calc(${ly.toFixed(1)}px - 50%))" aria-label="${esc(t.sym === t.label ? t.label : `${t.sym} ${t.label}`)}" tabindex="${sticky ? 0 : -1}">${esc(t.sym)}</button>`;
  }).join('');
  el.innerHTML = `<svg viewBox="${-R1 - 4} ${-R1 - 4} ${2 * R1 + 8} ${2 * R1 + 8}" aria-hidden="true">${ringPaths(R0, R1)}</svg>${labels}
    <button class="rc" role="menuitem" data-s="center" tabindex="${sticky ? 0 : -1}"><span class="rc-n">${esc(nameMap(c)[id])}</span><span class="rc-h">Details</span></button>`;
  document.body.append(el);
  ring = { el, id, cx, cy, sticky, active: null };
  if (sticky) makeSticky();
  return ring;
}

function setActive(i) {
  if (!ring || ring.active === i) return;
  ring.active = i;
  ring.el.dataset.active = i ?? '';
  const h = ring.el.querySelector('.rc-h');
  const n = ring.el.querySelector('.rc-n');
  if (i == null) { n.textContent = nameMap(course())[ring.id]; h.textContent = 'Details'; return; }
  const t = sectorText(i, ring.id);
  n.textContent = t.sym;
  h.textContent = t.label;
}

function makeSticky() {
  ring.sticky = true;
  ring.el.classList.add('sticky');
  ring.el.querySelectorAll('button').forEach((b) => { b.tabIndex = 0; });
  ring.el.onclick = (e) => {
    const t = e.target.closest('[data-s]');
    if (!t) return;
    const r = ring;
    const k = t.dataset.s;
    closeRing();
    if (k === 'center') nav.openPerson(r.id);
    else perform(Number(k), r.id, r.cx, r.cy);
  };
  ring.el.onkeydown = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeRing(true); return; }
    const btns = [...ring.el.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
  };
  document.addEventListener('pointerdown', outsideRing, true);
}

function outsideRing(e) {
  if (ring && !ring.el.contains(e.target)) closeRing();
}

export function closeRing(refocus = false) {
  if (!ring) return;
  const id = ring.id;
  ring.el.remove();
  ring = null;
  document.removeEventListener('pointerdown', outsideRing, true);
  if (refocus) document.querySelector(`#room [data-id="${CSS.escape(id)}"], #tray [data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

export const ringOpen = () => !!ring;

function perform(i, id, x, y) {
  const s = SECT[i];
  const st = store.state.settings;
  if (s.k === 'r') {
    if (ui.mode === 'round' && roundInfo().current === id) rateCurrent(s.v);
    else rate([id], s.v);
    return;
  }
  if (s.k === 'absent') { toggleAbsent([id], !isAbsent(id)); return; }
  if (s.k === 'marker') {
    if (!st.markers.length) { toast('Noch keine Marker. Du legst sie in den Einstellungen an.'); return; }
    if (st.markers.length === 1) { addMarker([id], st.markers[0].id); return; }
    chooseAt({ x, y, title: 'Marker', items: st.markers.map((m) => ({ label: m.short, sub: m.name, value: m.id })) })
      .then((v) => { if (v) addMarker([id], v); });
    return;
  }
  if (!st.jokerReasons.length) { jokerPoint([id], ''); return; }
  chooseAt({ x, y, title: 'Joker-Punkt', items: [{ label: 'Ohne Grund', value: '' }, ...st.jokerReasons.map((r) => ({ label: r, value: r }))] })
    .then((v) => { if (v !== undefined) jokerPoint([id], v); });
}

/** Ring per Tastatur oder Klick öffnen (bleibt offen, bis gewählt wird) */
export function openRingFor(id) {
  const el = document.querySelector(`#room [data-id="${CSS.escape(id)}"], #tray [data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const r = el.getBoundingClientRect();
  openRing(id, r.left + r.width / 2, r.top + r.height / 2, { sticky: true });
  ring.el.querySelector('.rl.s0')?.focus();
}

/* ---------- Bedienung ---------- */

let g = null; // laufende Geste
let lastHeld = 0;

export function setupRoom(root, tray) {
  const host = [root, tray];
  for (const el of host) {
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClick);
    el.addEventListener('contextmenu', (e) => {
      if (ui.mode === 'tally' && e.target.closest('[data-id]')) { e.preventDefault(); if (Date.now() - lastHeld > 900) bump(e.target.closest('[data-id]').dataset.id, -1); }
      else if (e.target.closest('[data-id]')) e.preventDefault();
    });
  }
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', (e) => {
    const w = e.target.closest('[data-w]');
    if (!w) return;
    if (w.dataset.w === 'new') nav.openCourseEditor(null);
    if (w.dataset.w === 'edit') nav.openCourseEditor(course().id);
    if (w.dataset.w === 'demo') {
      const c = M.demoCourse();
      commit('Beispielkurs angelegt', (s) => { s.courses.push(c); s.entries.push(...M.demoEntries(c)); s.ui.courseId = c.id; });
      toast('Beispielkurs angelegt. Löschen kannst du ihn im Flur unter Kurse.');
    }
  });
  new ResizeObserver(() => refit(root)).observe(root);
}

function onDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const d = e.target.closest('[data-id]');
  const chair = e.target.closest('.chair[data-seat]');
  const trayBox = e.target.closest('[data-tray]');
  if (ui.mode === 'arrange') {
    if (!d && !chair && !trayBox) return;
    e.preventDefault();
    g = { kind: 'arrange', pid: e.pointerId, x0: e.clientX, y0: e.clientY, el: d || chair, from: fromOf(d, chair), onTray: !d && !chair && !!trayBox, moved: false };
    return;
  }
  if (!d) return;
  const id = d.dataset.id;
  if (ui.mode === 'select') {
    e.preventDefault();
    const onoff = !ui.selected.has(id);
    g = { kind: 'paint', pid: e.pointerId, on: onoff };
    paint(id);
    return;
  }
  if (ui.mode === 'tally') {
    e.preventDefault();
    g = { kind: 'tally', pid: e.pointerId, id, held: false, timer: setTimeout(() => { if (g) { g.held = true; lastHeld = Date.now(); bump(id, -1); vibrate(store.state.settings.vibrate, 20); } }, 450) };
    return;
  }
  // normal und Runde: Ring erst nach kurzem Halten, damit ein flüchtiges Antippen nichts auslöst
  e.preventDefault();
  if (ring && ring.id === id && ring.sticky) { closeRing(); return; }
  if (ring) closeRing();
  d.classList.add('pressing');
  g = { kind: 'press', pid: e.pointerId, id, el: d, x0: e.clientX, y0: e.clientY };
  g.timer = setTimeout(() => {
    if (!g || g.kind !== 'press') return;
    const r = d.getBoundingClientRect();
    d.classList.remove('pressing');
    openRing(id, r.left + r.width / 2, r.top + r.height / 2);
    vibrate(store.state.settings.vibrate, 12);
    g.kind = 'ring';
  }, HOLD_MS);
}

const HOLD_MS = 420;
let holdHintShown = false;
function endPress(cur) {
  clearTimeout(cur.timer);
  cur.el.classList.remove('pressing');
}

function onMove(e) {
  if (!g || e.pointerId !== g.pid) return;
  if (g.kind === 'press') {
    // Wer vor dem Öffnen deutlich wegzieht, wollte nicht bewerten
    if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 12) { endPress(g); g = null; }
    return;
  }
  if (g.kind === 'ring' && ring) {
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 22) { setActive(null); return; }
    let a = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (a < 0) a += 360;
    setActive(Math.round(a / 45) % 8);
    return;
  }
  if (g.kind === 'paint') {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('#room [data-id], #tray [data-id]');
    if (el) paint(el.dataset.id);
    return;
  }
  if (g.kind === 'tally') {
    return;
  }
  if (g.kind === 'arrange') {
    const dist = Math.hypot(e.clientX - g.x0, e.clientY - g.y0);
    if (!g.moved && dist > 8 && g.from && g.el?.dataset.id) {
      g.moved = true;
      const r = g.el.getBoundingClientRect();
      const ghost = g.el.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.style.width = `${r.width}px`;
      ghost.style.height = `${r.height}px`;
      ghost.removeAttribute('data-id');
      document.body.append(ghost);
      g.ghost = ghost;
      g.dx = g.x0 - r.left; g.dy = g.y0 - r.top;
      g.el.classList.add('lifted');
    }
    if (g.ghost) {
      g.ghost.style.transform = `translate(${e.clientX - g.dx}px, ${e.clientY - g.dy}px)`;
      const t = dropTarget(e.clientX, e.clientY);
      document.querySelectorAll('.drop-over').forEach((x) => x.classList.remove('drop-over'));
      t?.el.classList.add('drop-over');
    }
  }
}

function onUp(e) {
  if (!g || e.pointerId !== g.pid) return;
  const cur = g;
  g = null;
  if (cur.kind === 'press') {
    endPress(cur);
    if (!holdHintShown) { holdHintShown = true; toast('Zum Bewerten den Namen kurz gedrückt halten.'); }
    return;
  }
  if (cur.kind === 'ring') {
    if (!ring) return;
    if (ring.active != null) {
      const i = ring.active, r = ring;
      closeRing();
      perform(i, r.id, r.cx, r.cy);
    } else {
      makeSticky();
    }
    return;
  }
  if (cur.kind === 'paint') { render(); return; }
  if (cur.kind === 'tally') {
    clearTimeout(cur.timer);
    if (!cur.held) bump(cur.id, e.shiftKey ? -1 : 1);
    return;
  }
  if (cur.kind === 'arrange') {
    document.querySelectorAll('.drop-over').forEach((x) => x.classList.remove('drop-over'));
    if (cur.ghost) {
      cur.ghost.remove();
      cur.el.classList.remove('lifted');
      const t = dropTarget(e.clientX, e.clientY);
      if (t) moveTo(cur.from, t.to);
      else render();
      return;
    }
    tapArrange(cur);
  }
}

function onCancel(e) {
  if (!g || e.pointerId !== g.pid) return;
  if (g.kind === 'ring') closeRing();
  if (g.kind === 'press') endPress(g);
  if (g.kind === 'tally') clearTimeout(g.timer);
  if (g.ghost) { g.ghost.remove(); g.el.classList.remove('lifted'); }
  g = null;
}

// Tastatur (Enter/Leertaste löst einen Klick mit detail 0 aus)
function onClick(e) {
  if (e.detail !== 0) return;
  const d = e.target.closest('[data-id]');
  const chair = e.target.closest('.chair[data-seat]');
  if (ui.mode === 'arrange') { if (d || chair) tapArrange({ from: fromOf(d, chair), el: d || chair }); return; }
  if (!d) return;
  const id = d.dataset.id;
  if (ui.mode === 'select') { g = { on: !ui.selected.has(id) }; paint(id); g = null; render(); return; }
  if (ui.mode === 'tally') { bump(id, e.shiftKey ? -1 : 1); return; }
  openRingFor(id);
}

/* Auswahl malen */
function paint(id) {
  if (g.on) ui.selected.add(id); else ui.selected.delete(id);
  document.querySelectorAll(`#room [data-id="${CSS.escape(id)}"], #tray [data-id="${CSS.escape(id)}"]`).forEach((el) => el.classList.toggle('sel', g.on));
  nav.refreshBoard();
}

/* Strichliste */
export function bump(id, delta) {
  const t = ui.tally;
  if (!t) return;
  const row = (t.counts[id] ||= {});
  row[t.type] = Math.max(0, (row[t.type] || 0) + delta);
  render();
}

/* Umsetzen */
function fromOf(d, chair) {
  if (d?.dataset.seat) return { seat: d.dataset.seat };
  if (d) return { tray: d.dataset.id };
  if (chair) return null;
  return null;
}

function dropTarget(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const seat = el.closest('#room [data-seat]');
  if (seat) return { el: seat, to: { seat: seat.dataset.seat } };
  const tr = el.closest('#tray');
  if (tr) return { el: tr, to: { tray: true } };
  return null;
}

function moveTo(from, to) {
  const c = course();
  if (!from) return;
  if (to.seat && from.seat === to.seat) { render(); return; }
  if (to.tray && from.tray) { render(); return; }
  commit('Plätze umgesetzt', (s) => {
    const cc = s.courses.find((x) => x.id === c.id);
    cc.seat.map = M.moveSeat(cc.seat.map, from, to.seat ? { seat: to.seat } : {});
  });
  ui.arrangePick = null;
}

function tapArrange(cur) {
  const pick = ui.arrangePick;
  const target = cur.onTray ? { tray: true } : cur.el?.dataset.seat ? { seat: cur.el.dataset.seat } : cur.from?.tray ? { trayChip: cur.from.tray } : null;
  if (!pick) {
    if (cur.from) { ui.arrangePick = cur.from; render(); }
    return;
  }
  if (target?.seat) { if (pick.seat === target.seat) { ui.arrangePick = null; render(); return; } moveTo(pick, { seat: target.seat }); return; }
  if (target?.tray || target?.trayChip) {
    if (pick.tray && target.trayChip) { ui.arrangePick = pick.tray === target.trayChip ? null : { tray: target.trayChip }; render(); return; }
    moveTo(pick, { tray: true });
    return;
  }
  ui.arrangePick = null;
  render();
}

export { isPastCapture };
