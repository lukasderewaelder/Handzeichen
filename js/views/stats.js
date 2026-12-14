// Reiter „Auswertung“: Kurs und Person, Zeiträume, Export.
import * as M from '../model.js';
import { store } from '../store.js';
import { ui, course, render, nameMap, deleteEntry, changeEntryDate } from '../ctx.js';
import { esc, fmtShort, fmtDate, fmtNum, todayKey, collator } from '../util.js';
import { icon, h, openDialog, $, $$, toast, saveFile, shareFile, canShareFiles } from '../ui.js';
import { stampHtml, vcls } from './lesson.js';
import * as R from '../reports.js';

export const PERIODS = [
  ['today', 'Heute'], ['7d', '7 Tage'], ['30d', '30 Tage'], ['h1', '1. Halbjahr'], ['h2', '2. Halbjahr'], ['all', 'Alles'], ['custom', 'Zeitraum'],
];

export function rangeLabel(period, custom) {
  const s = store.state.settings;
  const r = M.periodRange(period, s, todayKey(), custom);
  const name = PERIODS.find((p) => p[0] === period)?.[1] || '';
  if (!r) return 'Alles (auch Einträge ohne Datum)';
  const from = r.from.startsWith('0000') ? 'Beginn' : fmtDate(r.from);
  const to = r.to.startsWith('9999') ? 'heute' : fmtDate(r.to);
  return `${period === 'custom' ? '' : `${name}, `}${from} bis ${to}`;
}

const curRange = () => M.periodRange(ui.stats.period, store.state.settings, todayKey(), ui.stats.custom);

function periodsHtml() {
  const p = ui.stats.period;
  return `<div class="periods" role="group" aria-label="Zeitraum">${PERIODS.map(([k, l]) => `<button data-period="${k}" aria-pressed="${p === k}">${l}</button>`).join('')}</div>
    ${p === 'custom' ? `<div class="custom-range"><label class="field">Von<input type="date" data-from value="${ui.stats.custom.from || ''}"></label><label class="field">Bis<input type="date" data-to value="${ui.stats.custom.to || ''}"></label></div>` : ''}`;
}

function bindPeriods(main) {
  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-period]');
    if (b) { ui.stats.period = b.dataset.period; render(); }
  });
  main.addEventListener('change', (e) => {
    if (e.target.matches('[data-from]')) { ui.stats.custom.from = e.target.value; render(); }
    if (e.target.matches('[data-to]')) { ui.stats.custom.to = e.target.value; render(); }
  });
}

const distBar = (st) => `<span class="bar" aria-hidden="true">${M.RATINGS.map((r) => st.dist[r.v] ? `<i style="width:${(st.dist[r.v] / st.n) * 100}%;background:var(--r${String(r.v).replace('-', 'm')})"></i>` : '').join('')}</span>`;
const avgHtml = (st) => st.avg == null ? '<span class="pale">–</span>' : `<span class="${st.n < 3 ? 'pale' : ''}" ${st.n < 3 ? 'title="weniger als 3 Bewertungen"' : ''}>${fmtNum(st.avg)}</span>`;

export function renderStats(main) {
  const c = course();
  if (!c) { main.innerHTML = '<div class="empty"><h2>Noch kein Kurs</h2><p>Lege unter Unterricht zuerst einen Kurs an.</p></div>'; return; }
  if (ui.stats.person && c.students.some((p) => p.id === ui.stats.person)) return renderPerson(main, c, ui.stats.person);
  ui.stats.person = null;
  const s = store.state;
  const range = curRange();
  const cs = M.courseStats(s, c, range);
  const names = nameMap(c);
  const watch = M.watchList(c, cs);
  const markers = s.settings.markers;
  let list = M.sortStudents(c.students);
  const sort = ui.stats.sort;
  if (sort === 'n') list.sort((a, b) => cs.per[a.id].n - cs.per[b.id].n);
  if (sort === 'avg') list.sort((a, b) => (cs.per[a.id].avg ?? 9) - (cs.per[b.id].avg ?? 9));

  main.innerHTML = `<div class="page">
    <div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1">Auswertung ${esc(c.name)}</h2><button class="btn small" data-export>${icon('download')}Export</button></div>
    ${periodsHtml()}
    <div class="kpis">
      <div><b>${cs.total}</b><span>Bewertungen</span></div>
      <div><b class="${cs.total < 3 ? 'pale' : ''}">${cs.avg == null ? '–' : fmtNum(cs.avg)}</b><span>Ø Tendenz</span></div>
      <div><b>${cs.rated}<span style="font-size:18px;color:var(--muted)"> von ${cs.count}</span></b><span>bewertet</span></div>
    </div>
    ${watch.length ? `<div class="panel watch"><h3>Beobachten</h3><p class="hint" style="margin:-4px 0 10px">Ohne Bewertung oder mit deutlich weniger Bewertungen als die meisten im Kurs (Median ${fmtNum(watch[0].median, 0)}).</p>
      <ul>${watch.map((w) => `<li><button data-person="${w.id}"><b>${esc(names[w.id])}</b> ${w.n === 0 ? 'keine' : w.n}</button></li>`).join('')}</ul></div>` : ''}
    <div class="panel" style="padding:4px 6px">
      <table class="stable">
        <thead><tr>
          <th><button class="sortbtn" data-sort="name">Name${sort === 'name' ? ' ↓' : ''}</button></th>
          <th class="r"><button class="sortbtn" data-sort="n">Anzahl${sort === 'n' ? ' ↑' : ''}</button></th>
          <th>Verteilung</th>
          <th class="r"><button class="sortbtn" data-sort="avg">Ø Tendenz${sort === 'avg' ? ' ↑' : ''}</button></th>
          <th class="r hide-s">Joker</th>
          ${markers.slice(0, 3).map((m) => `<th class="r hide-s" title="${esc(m.name)}">${esc(m.short)}</th>`).join('')}
        </tr></thead>
        <tbody>${list.map((p) => {
          const st = cs.per[p.id];
          return `<tr data-person="${p.id}" tabindex="0" aria-label="${esc(M.fullName(p))} öffnen">
            <td class="nm">${esc(c.view.names === 'full' ? M.fullName(p) : names[p.id])}</td>
            <td class="r">${st.n}</td>
            <td>${st.n ? distBar(st) : ''}</td>
            <td class="r">${avgHtml(st)}</td>
            <td class="r hide-s">${st.joker.available ? `<span style="color:var(--star)">★</span>${st.joker.available}` : '<span class="pale">0</span>'}</td>
            ${markers.slice(0, 3).map((m) => `<td class="r hide-s">${st.markerCounts[m.id] || '<span class="pale">0</span>'}</td>`).join('')}
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
    <p class="hint" style="margin:0">Ø Tendenz rechnet die Wertungen als Noten (++ = 1 bis −− = 5). Sie ist ausdrücklich keine Zeugnisnote. Blass angezeigt: weniger als 3 Bewertungen. ${range ? 'Einträge ohne Datum zählen nur unter „Alles“.' : ''} Abwesenheit wird nicht ausgewertet.</p>
  </div>`;
  bindPeriods(main);
  main.onclick = (e) => {
    const p = e.target.closest('[data-person]');
    if (p) { ui.stats.person = p.dataset.person; render(); main.scrollTop = 0; return; }
    const so = e.target.closest('[data-sort]');
    if (so) { ui.stats.sort = so.dataset.sort; render(); return; }
    if (e.target.closest('[data-export]')) openExport();
  };
  main.onkeydown = (e) => {
    const p = e.target.closest('tr[data-person]');
    if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ui.stats.person = p.dataset.person; render(); }
  };
}

/* ---------- Person ---------- */

function timelineSvg(ratings, courseAvg) {
  // In echter Breite zeichnen, damit die Schrift nicht mitskaliert
  const avail = (document.querySelector('main')?.clientWidth || 640) - 54;
  const W = Math.max(280, Math.min(920, avail)), H = 180, L = 30, T = 10, B = 24;
  const gy = (g) => T + ((g - 1) * (H - T - B)) / 4;
  const n = ratings.length;
  let marks = '';
  if (n < 20) {
    const slot = (W - L - 8) / n;
    const bw = Math.min(26, slot * 0.68);
    ratings.forEach((e, i) => {
      const cx = L + slot * (i + 0.5);
      const g = M.gradeOf(e.value);
      const top = Math.min(gy(3), gy(g)), h0 = Math.max(4, Math.abs(gy(g) - gy(3)));
      marks += `<rect x="${cx - bw / 2}" y="${g === 3 ? gy(3) - 2 : top}" width="${bw}" height="${h0}" rx="3" fill="var(--r${String(e.value).replace('-', 'm')})"><title>${fmtShort(e.date)}: ${M.ratingByV(e.value).sym}</title></rect>`;
    });
  } else {
    const x = (i) => L + 6 + ((W - L - 14) * i) / (n - 1);
    const pts = ratings.map((e, i) => {
      const win = ratings.slice(Math.max(0, i - 4), i + 1);
      return [x(i), gy(win.reduce((s, r) => s + M.gradeOf(r.value), 0) / win.length)];
    });
    ratings.forEach((e, i) => { marks += `<circle cx="${x(i)}" cy="${gy(M.gradeOf(e.value))}" r="3" fill="var(--r${String(e.value).replace('-', 'm')})" opacity=".75"><title>${fmtShort(e.date)}: ${M.ratingByV(e.value).sym}</title></circle>`; });
    marks += `<polyline class="trend" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
  }
  let grid = '';
  M.RATINGS.forEach((r) => { const g = M.gradeOf(r.v); grid += `<line class="grid" x1="${L}" x2="${W}" y1="${gy(g)}" y2="${gy(g)}"/><text class="axis" x="${L - 8}" y="${gy(g) + 4}" text-anchor="end">${r.sym}</text>`; });
  const avg = courseAvg != null ? `<line class="avgline" x1="${L}" x2="${W}" y1="${gy(courseAvg)}" y2="${gy(courseAvg)}"/><text class="axis" x="${W - 4}" y="${gy(courseAvg) - 5}" text-anchor="end">Kurs-Ø ${fmtNum(courseAvg)}</text>` : '';
  const d0 = ratings[0]?.date, d1 = ratings[n - 1]?.date;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf von ${n} Bewertungen${n >= 20 ? ', Linie als gleitender Durchschnitt über 5' : ''}">${grid}${avg}${marks}
    <text class="axis" x="${L}" y="${H - 6}">${d0 ? fmtShort(d0) : ''}</text><text class="axis" x="${W}" y="${H - 6}" text-anchor="end">${d1 ? fmtShort(d1) : ''}</text></svg>`;
}

function renderPerson(main, c, id) {
  const s = store.state;
  const p = c.students.find((x) => x.id === id);
  const range = curRange();
  const cs = M.courseStats(s, c, range);
  const st = cs.per[id];
  const markers = s.settings.markers;
  const dated = st.ratings.filter((e) => e.date);
  const entries = M.sortEntries(s.entries.filter((e) => e.courseId === c.id && e.studentId === id && M.inRange(e, range))).reverse();
  const max = Math.max(1, ...M.RATINGS.map((r) => st.dist[r.v]));
  const list = M.sortStudents(c.students);
  const idx = list.findIndex((x) => x.id === id);
  const prev = list[idx - 1], next = list[idx + 1];

  main.innerHTML = `<div class="page">
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <button class="btn small ghost back" data-back>${icon('back')}Alle in ${esc(c.name)}</button>
      <span style="flex:1"></span>
      <button class="iconbtn" data-person="${prev?.id || ''}" ${prev ? '' : 'disabled'} aria-label="Vorherige Person">${icon('back')}</button>
      <button class="iconbtn" data-person="${next?.id || ''}" ${next ? '' : 'disabled'} aria-label="Nächste Person" style="transform:scaleX(-1)">${icon('back')}</button>
      <button class="btn small" data-export>${icon('download')}Schülerbericht</button>
    </div>
    <h2>${esc(M.fullName(p))}</h2>
    ${periodsHtml()}
    <div class="kpis">
      <div><b>${st.n}</b><span>Bewertungen</span></div>
      <div><b class="${st.n < 3 ? 'pale' : ''}">${st.avg == null ? '–' : fmtNum(st.avg)}</b><span>Ø Tendenz${st.n && st.n < 3 ? ', unter 3 Bewertungen' : ''}</span></div>
      <div><b>${st.joker.available}</b><span>Joker verfügbar</span></div>
    </div>
    <div class="twocol">
      <div class="panel"><h3>Verteilung</h3><div class="distbars">${M.RATINGS.map((r) => `<div class="r"><span class="st ${vcls(r.v)}">${r.sym}</span><span class="track"><i style="width:${(st.dist[r.v] / max) * 100}%;background:var(--r${String(r.v).replace('-', 'm')})"></i></span><span class="n">${st.dist[r.v]}</span></div>`).join('')}</div></div>
      <div class="panel"><h3>Joker und Marker</h3>
        <p style="margin:0 0 8px">${st.joker.points} Joker-Punkte insgesamt (${c.jokerPoints} Punkte = 1 Joker), ${st.joker.earned} Joker erhalten, ${st.joker.redeemed} eingelöst. Im Zeitraum: ${st.jokerPointsInRange} Punkte.</p>
        ${markers.length ? `<div class="markers">${markers.map((m) => `<span class="chip"><b>${esc(m.short)}</b> ${st.markerCounts[m.id] || 0}×</span>`).join('')}</div>` : '<p class="hint">Keine Marker eingerichtet.</p>'}
      </div>
    </div>
    <div class="panel chart"><h3>Verlauf</h3>${dated.length >= 3 ? timelineSvg(dated, s.settings.showCourseAvg ? cs.avg : null) : `<p class="hint" style="margin:0">Der Verlauf erscheint ab 3 Bewertungen mit Datum.</p>`}
      ${dated.length >= 20 ? '<p class="hint" style="margin:6px 0 0">Ab 20 Bewertungen: Punkte sind einzelne Wertungen, die Linie ist der gleitende Durchschnitt über 5.</p>' : ''}</div>
    <div class="panel"><h3>Bemerkungen</h3>${st.notes.length ? `<ul class="entry-list">${st.notes.slice().reverse().map((e) => `<li><span class="d">${fmtShort(e.date)}</span><span class="tx">${esc(e.value)}</span></li>`).join('')}</ul>` : '<p class="hint" style="margin:0">Keine Bemerkungen im Zeitraum.</p>'}</div>
    <div class="panel"><h3>Alle Einträge im Zeitraum (${entries.length})</h3>
      ${entries.length ? `<ul class="entry-list">${entries.map((e) => `<li>
        <span class="d"><input type="date" value="${e.date || ''}" data-edate="${e.id}" aria-label="Datum ändern"></span>
        ${e.type === 'note' ? icon('note') : stampHtml(e, markers)}
        <span class="tx">${e.type === 'note' ? esc(e.value) : esc(R.entryLabel(e, s.settings).kind)}${e.reason ? `: ${esc(e.reason)}` : ''}</span>
        <span class="acts"><button class="iconbtn" data-del="${e.id}" aria-label="Eintrag löschen">${icon('trash')}</button></span></li>`).join('')}</ul>` : '<p class="hint" style="margin:0">Keine Einträge im Zeitraum.</p>'}
    </div>
  </div>`;
  bindPeriods(main);
  main.onclick = (e) => {
    if (e.target.closest('[data-back]')) { ui.stats.person = null; render(); return; }
    const pp = e.target.closest('[data-person]');
    if (pp && pp.dataset.person) { ui.stats.person = pp.dataset.person; render(); return; }
    const del = e.target.closest('[data-del]');
    if (del) { deleteEntry(del.dataset.del); return; }
    if (e.target.closest('[data-export]')) openExport({ type: 'student', person: id });
  };
  main.onchange = (e) => {
    const inp = e.target.closest('[data-edate]');
    if (inp) changeEntryDate(inp.dataset.edate, inp.value);
  };
}

/* ---------- Export ---------- */

const safe = (s) => s.replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/_+/g, '_');

export function openExport(pre = {}) {
  const c = course();
  if (!c) return;
  const names = M.sortStudents(c.students);
  const opts = { type: pre.type || 'course', person: pre.person || 'all', period: ui.stats.period, custom: { ...ui.stats.custom }, format: 'pdf', grouped: false,
    sec: { dist: true, timeline: true, joker: true, notes: true, events: true } };
  const body = h(`<div style="display:grid;gap:16px">
    <div><h3 style="margin:0 0 8px;font-size:var(--fs-s)">Bericht</h3><div class="seg" style="flex-wrap:wrap">
      <button data-type="student">Schülerbericht</button><button data-type="course">Kursübersicht</button><button data-type="protocol">Beobachtungsprotokoll</button></div></div>
    <div data-student-opts style="display:grid;gap:12px">
      <label class="field">Person<select data-person><option value="all">Alle (jede Person auf eigener Seite)</option>${names.map((p) => `<option value="${p.id}">${esc(M.fullName(p))}</option>`).join('')}</select></label>
      <div><h3 style="margin:0 0 4px;font-size:var(--fs-s)">Teile</h3>
        ${[['dist', 'Verteilung'], ['timeline', 'Verlauf'], ['joker', 'Joker und Marker'], ['notes', 'Bemerkungen'], ['events', 'Einzelereignisse']].map(([k, l]) => `<label class="switch"><span class="txt">${l}</span><input type="checkbox" data-sec="${k}" checked></label>`).join('')}
      </div>
    </div>
    <label class="switch" data-protocol-opts><span class="txt">Nach Person gruppieren</span><input type="checkbox" data-grouped></label>
    <label class="field">Zeitraum<select data-period>${PERIODS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <div class="custom-range" data-custom><label class="field">Von<input type="date" data-from></label><label class="field">Bis<input type="date" data-to></label></div>
    <div><h3 style="margin:0 0 8px;font-size:var(--fs-s)">Format</h3><div class="seg"><button data-format="pdf">PDF</button><button data-format="csv">CSV (Excel)</button></div></div>
    <p class="hint" style="margin:0">Die Datei entsteht nur auf diesem Gerät. Es wird nichts hochgeladen.</p>
  </div>`);
  const d = openDialog({ title: 'Export', sub: esc(c.name), body,
    foot: `<button class="btn" data-preview>${icon('eye')}Vorschau</button>${canShareFiles() ? `<button class="btn" data-share>${icon('share')}Teilen</button>` : ''}<button class="btn primary" data-save>${icon('download')}Speichern</button>` });
  const sync = () => {
    $$('[data-type]', body).forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === opts.type));
    $$('[data-format]', body).forEach((b) => b.setAttribute('aria-pressed', b.dataset.format === opts.format));
    $('[data-student-opts]', body).hidden = opts.type !== 'student';
    $('[data-protocol-opts]', body).hidden = opts.type !== 'protocol';
    $('[data-custom]', body).hidden = opts.period !== 'custom';
    $('[data-person]', body).value = opts.person;
    $('[data-period]', body).value = opts.period;
    $('[data-from]', body).value = opts.custom.from || '';
    $('[data-to]', body).value = opts.custom.to || '';
    $$('[data-sec]', body).forEach((x) => { x.closest('.switch').hidden = opts.format === 'csv'; });
  };
  body.addEventListener('click', (e) => {
    const t = e.target.closest('[data-type]'); if (t) { opts.type = t.dataset.type; sync(); }
    const f = e.target.closest('[data-format]'); if (f) { opts.format = f.dataset.format; sync(); }
  });
  body.addEventListener('change', (e) => {
    if (e.target.matches('[data-person]')) opts.person = e.target.value;
    if (e.target.matches('[data-period]')) { opts.period = e.target.value; sync(); }
    if (e.target.matches('[data-from]')) opts.custom.from = e.target.value;
    if (e.target.matches('[data-to]')) opts.custom.to = e.target.value;
    if (e.target.matches('[data-grouped]')) opts.grouped = e.target.checked;
    if (e.target.matches('[data-sec]')) opts.sec[e.target.dataset.sec] = e.target.checked;
  });
  const build = () => {
    const s = store.state;
    const range = M.periodRange(opts.period, s.settings, todayKey(), opts.custom);
    const label = rangeLabel(opts.period, opts.custom);
    const ids = opts.person === 'all' ? names.map((p) => p.id) : [opts.person];
    const who = opts.person === 'all' ? '' : `_${safe(M.fullName(c.students.find((p) => p.id === opts.person)))}`;
    const base = { student: `Schuelerbericht${who}`, course: 'Kursuebersicht', protocol: 'Beobachtungsprotokoll' }[opts.type];
    const filename = `${base}_${safe(c.name)}_${todayKey()}.${opts.format}`;
    let data;
    if (opts.format === 'pdf') {
      if (opts.type === 'student') data = R.studentReportPdf(s, c, ids, range, label, { ...opts.sec, courseAvg: s.settings.showCourseAvg });
      else if (opts.type === 'course') data = R.courseOverviewPdf(s, c, range, label);
      else data = R.protocolPdf(s, c, range, label, { grouped: opts.grouped });
    } else {
      if (opts.type === 'student') data = R.studentReportCsv(s, c, ids, range);
      else if (opts.type === 'course') data = R.courseOverviewCsv(s, c, range);
      else data = R.protocolCsv(s, c, range, { grouped: opts.grouped });
    }
    return { data, filename, type: opts.format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8' };
  };
  d.foot.addEventListener('click', async (e) => {
    if (!e.target.closest('button')) return;
    let out;
    try { out = build(); } catch (err) { console.error(err); toast('Der Bericht konnte nicht erstellt werden.'); return; }
    if (e.target.closest('[data-save]')) { saveFile(out.data, out.filename, out.type); toast(`Gespeichert: ${out.filename}`); }
    if (e.target.closest('[data-share]')) shareFile(out.data, out.filename, out.type);
    if (e.target.closest('[data-preview]')) preview(out);
  });
  sync();
}

function preview(out) {
  if (out.type.startsWith('text/csv')) {
    const text = out.data.replace(/^﻿/, '');
    openDialog({ title: 'Vorschau', sub: esc(out.filename), wide: true, body: `<pre style="margin:0;white-space:pre-wrap;font:13px/1.45 var(--cond)">${esc(text)}</pre>` });
    return;
  }
  const url = URL.createObjectURL(new Blob([out.data], { type: 'application/pdf' }));
  const d = openDialog({ title: 'Vorschau', sub: esc(out.filename), wide: true,
    body: `<iframe src="${url}" title="PDF-Vorschau" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:8px;background:#fff"></iframe><a class="btn small" href="${url}" target="_blank" rel="noopener">In neuem Tab öffnen</a>`,
    onClose: () => setTimeout(() => URL.revokeObjectURL(url), 60000) });
  return d;
}

export { collator };
