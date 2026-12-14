// Seitenleisten Auswertung, Person und Export.
import * as M from '../model.js';
import { store } from '../store.js';
import {
  ui, course, render, nameMap, rate, jokerPoint, redeemJoker, addMarker, addNote, toggleAbsent, deleteEntry,
  changeEntryDate, captureDate, entriesOfCapture, vcls, isAbsent,
} from '../ctx.js';
import { markHtml } from '../room.js';
import { esc, fmtShort, fmtDate, fmtNum, todayKey } from '../util.js';
import { icon, h, openPanel, currentPanel, openModal, toast, saveFile, shareFile, canShareFiles, chooseAt, $, $$ } from '../ui.js';
import * as R from '../reports.js';

export const PERIODS = [
  ['today', 'Heute'], ['7d', '7 Tage'], ['30d', '30 Tage'], ['h1', '1. Hj.'], ['h2', '2. Hj.'], ['all', 'Alles'], ['custom', 'Zeitraum'],
];
const PERIOD_LONG = { today: 'Heute', '7d': '7 Tage', '30d': '30 Tage', h1: '1. Halbjahr', h2: '2. Halbjahr', all: 'Alles', custom: 'Zeitraum' };

export function rangeLabel(period, custom) {
  const r = M.periodRange(period, store.state.settings, todayKey(), custom);
  if (!r) return 'Alles (auch Einträge ohne Datum)';
  const from = r.from.startsWith('0000') ? 'Beginn' : fmtDate(r.from);
  const to = r.to.startsWith('9999') ? 'heute' : fmtDate(r.to);
  return `${period === 'custom' ? '' : `${PERIOD_LONG[period]}, `}${from} bis ${to}`;
}

const curRange = () => M.periodRange(ui.stats.period, store.state.settings, todayKey(), ui.stats.custom);

function periodsHtml() {
  const p = ui.stats.period;
  return `<div class="periods" role="group" aria-label="Zeitraum">${PERIODS.map(([k, l]) => `<button data-period="${k}" aria-pressed="${p === k}" title="${PERIOD_LONG[k]}">${l}</button>`).join('')}</div>
    ${p === 'custom' ? `<div class="two"><label class="field">Von<input type="date" data-from value="${ui.stats.custom.from || ''}"></label><label class="field">Bis<input type="date" data-to value="${ui.stats.custom.to || ''}"></label></div>` : ''}
    <p class="range">${esc(rangeLabel(p, ui.stats.custom))}</p>`;
}

function periodEvents(body) {
  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-period]');
    if (b) { ui.stats.period = b.dataset.period; render(); currentPanel()?.redraw(); }
  });
  body.addEventListener('change', (e) => {
    if (e.target.matches('[data-from]')) { ui.stats.custom.from = e.target.value; render(); currentPanel()?.redraw(); }
    if (e.target.matches('[data-to]')) { ui.stats.custom.to = e.target.value; render(); currentPanel()?.redraw(); }
  });
}

const distBar = (st) => `<span class="dbar" aria-hidden="true">${M.RATINGS.map((r) => st.dist[r.v] ? `<i class="${vcls(r.v)}" style="width:${(st.dist[r.v] / st.n) * 100}%"></i>` : '').join('')}</span>`;
const avgHtml = (st) => st.avg == null ? '<span class="pale">–</span>' : `<span class="${st.n < 3 ? 'pale' : ''}" ${st.n < 3 ? 'title="weniger als 3 Bewertungen"' : ''}>${fmtNum(st.avg)}</span>`;

/* ---------- Auswertung des Kurses ---------- */

export function openStats() {
  const c = course();
  if (!c) return;
  ui.lens = true;
  render();
  openPanel({
    id: 'stats', title: 'Auswertung', sub: esc(c.name), wide: true, live: true,
    onClose: () => { ui.lens = false; render(); },
    render: (body) => drawStats(body),
  });
  periodEvents($('#panel .p-body'));
  $('#panel .p-body').addEventListener('click', (e) => {
    const p = e.target.closest('[data-person]');
    if (p) { openPerson(p.dataset.person, { back: openStats }); return; }
    const so = e.target.closest('[data-sort]');
    if (so) { ui.stats.sort = so.dataset.sort; currentPanel()?.redraw(); return; }
    if (e.target.closest('[data-export]')) openExport();
  });
}

function drawStats(body) {
  const c = course();
  if (!c) { body.innerHTML = '<p class="hint">Kein Kurs gewählt.</p>'; return; }
  const s = store.state;
  const range = curRange();
  const cs = M.courseStats(s, c, range);
  const names = nameMap(c);
  const watch = M.watchList(c, cs);
  const markers = s.settings.markers;
  const list = M.sortStudents(c.students);
  const sort = ui.stats.sort;
  if (sort === 'n') list.sort((a, b) => cs.per[a.id].n - cs.per[b.id].n);
  if (sort === 'avg') list.sort((a, b) => (cs.per[a.id].avg ?? 9) - (cs.per[b.id].avg ?? 9));
  body.innerHTML = `
    ${periodsHtml()}
    <div class="kpis">
      <div><b>${cs.total}</b><span>Bewertungen</span></div>
      <div><b class="${cs.total < 3 ? 'pale' : ''}">${cs.avg == null ? '–' : fmtNum(cs.avg)}</b><span>Ø Tendenz</span></div>
      <div><b>${cs.rated}<small> von ${cs.count}</small></b><span>bewertet</span></div>
    </div>
    ${watch.length ? `<section class="watch"><h3>Beobachten</h3><p class="hint">Ohne Bewertung oder deutlich seltener bewertet als die meisten (Median ${fmtNum(watch[0].median, 0)}). Im Raum gestrichelt umrandet.</p>
      <div class="chips">${watch.map((w) => `<button data-person="${w.id}">${esc(names[w.id])} <b>${w.n === 0 ? 'keine' : w.n}</b></button>`).join('')}</div></section>` : ''}
    <table class="stable">
      <thead><tr>
        <th><button class="sortbtn" data-sort="name" aria-pressed="${sort === 'name'}">Name</button></th>
        <th class="r"><button class="sortbtn" data-sort="n" aria-pressed="${sort === 'n'}">Anzahl</button></th>
        <th class="dist">Verteilung</th>
        <th class="r"><button class="sortbtn" data-sort="avg" aria-pressed="${sort === 'avg'}">Ø</button></th>
        <th class="r opt">★</th>
        ${markers.slice(0, 2).map((m) => `<th class="r opt" title="${esc(m.name)}">${esc(m.short)}</th>`).join('')}
      </tr></thead>
      <tbody>${list.map((p) => {
        const st = cs.per[p.id];
        return `<tr><td class="nm"><button data-person="${p.id}">${esc(c.view.names === 'full' ? M.fullName(p) : names[p.id])}</button></td>
          <td class="r">${st.n}</td><td class="dist">${st.n ? distBar(st) : ''}</td><td class="r">${avgHtml(st)}</td>
          <td class="r opt">${st.joker.available || '<span class="pale">0</span>'}</td>
          ${markers.slice(0, 2).map((m) => `<td class="r opt">${st.markerCounts[m.id] || '<span class="pale">0</span>'}</td>`).join('')}</tr>`;
      }).join('')}</tbody>
    </table>
    <p class="hint">Ø Tendenz rechnet die Wertungen als Noten (++ = 1 bis −− = 5). Sie ist keine Zeugnisnote. Blass: weniger als 3 Bewertungen.${range ? ' Einträge ohne Datum zählen nur unter „Alles“.' : ''} Abwesenheit wird nicht ausgewertet.</p>
    <button class="btn" data-export>${icon('download')}Export als PDF oder CSV</button>`;
}

/* ---------- Person ---------- */

function timelineSvg(ratings, courseAvg, width) {
  const W = Math.max(260, Math.min(760, width)), H = 170, L = 30, T = 10, B = 24;
  const gy = (g) => T + ((g - 1) * (H - T - B)) / 4;
  const n = ratings.length;
  let marks = '';
  if (n < 20) {
    const slot = (W - L - 8) / n;
    const bw = Math.min(24, slot * 0.66);
    ratings.forEach((e, i) => {
      const cx = L + slot * (i + 0.5);
      const g = M.gradeOf(e.value);
      const top = Math.min(gy(3), gy(g)), h0 = Math.max(4, Math.abs(gy(g) - gy(3)));
      marks += `<rect class="${vcls(e.value)}" x="${cx - bw / 2}" y="${g === 3 ? gy(3) - 2 : top}" width="${bw}" height="${h0}" rx="3"><title>${fmtShort(e.date)}: ${M.ratingByV(e.value).sym}</title></rect>`;
    });
  } else {
    const x = (i) => L + 6 + ((W - L - 14) * i) / (n - 1);
    const pts = ratings.map((e, i) => {
      const win = ratings.slice(Math.max(0, i - 4), i + 1);
      return [x(i), gy(win.reduce((s, r) => s + M.gradeOf(r.value), 0) / win.length)];
    });
    ratings.forEach((e, i) => { marks += `<circle class="${vcls(e.value)}" cx="${x(i)}" cy="${gy(M.gradeOf(e.value))}" r="3" opacity=".75"><title>${fmtShort(e.date)}: ${M.ratingByV(e.value).sym}</title></circle>`; });
    marks += `<polyline class="trend" points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`;
  }
  let grid = '';
  M.RATINGS.forEach((r) => { const g = M.gradeOf(r.v); grid += `<line class="grid" x1="${L}" x2="${W}" y1="${gy(g)}" y2="${gy(g)}"/><text class="axis" x="${L - 8}" y="${gy(g) + 4}" text-anchor="end">${r.sym}</text>`; });
  const avg = courseAvg != null ? `<line class="avgline" x1="${L}" x2="${W}" y1="${gy(courseAvg)}" y2="${gy(courseAvg)}"/><text class="axis" x="${W - 4}" y="${gy(courseAvg) - 5}" text-anchor="end">Kurs-Ø ${fmtNum(courseAvg)}</text>` : '';
  const d0 = ratings[0]?.date, d1 = ratings[n - 1]?.date;
  return `<svg class="tline" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-width:${W}px" role="img" aria-label="Verlauf von ${n} Bewertungen${n >= 20 ? ', Linie als gleitender Durchschnitt über 5' : ''}">${grid}${avg}${marks}
    <text class="axis" x="${L}" y="${H - 6}">${d0 ? fmtShort(d0) : ''}</text><text class="axis" x="${W}" y="${H - 6}" text-anchor="end">${d1 ? fmtShort(d1) : ''}</text></svg>`;
}

export function currentPersonId() {
  const p = currentPanel();
  return p?.id === 'person' ? p.personId : null;
}

export function openPerson(id, { back } = {}) {
  const c = course();
  const p = c?.students.find((x) => x.id === id);
  if (!p) return;
  const api = openPanel({
    id: 'person', title: M.fullName(p), sub: esc(c.name), wide: true, live: true, back,
    render: (body) => drawPerson(body, id),
  });
  api.personId = id;
  const body = api.body;
  periodEvents(body);
  body.addEventListener('click', async (e) => {
    const t = e.target;
    const after = () => { if (store.state.settings.closeAfterAction) api.close(); };
    const r = t.closest('[data-p-rate]');
    if (r) { rate([id], Number(r.dataset.pRate)); after(); return; }
    const mk = t.closest('[data-marker]');
    if (mk) { addMarker([id], mk.dataset.marker); after(); return; }
    const del = t.closest('[data-del]');
    if (del) { deleteEntry(del.dataset.del); return; }
    const nb = t.closest('[data-nav]');
    if (nb && nb.dataset.nav) { openPerson(nb.dataset.nav, { back }); return; }
    const a = t.closest('[data-p]')?.dataset.p;
    if (a === 'joker') {
      const reasons = store.state.settings.jokerReasons;
      const b = t.closest('[data-p]').getBoundingClientRect();
      const v = reasons.length ? await chooseAt({ x: b.left + b.width / 2, y: b.top, title: 'Joker-Punkt', items: [{ label: 'Ohne Grund', value: '' }, ...reasons.map((x) => ({ label: x, value: x }))] }) : '';
      if (v !== undefined) { jokerPoint([id], v); after(); }
    }
    if (a === 'redeem') { redeemJoker(id); after(); }
    if (a === 'absent') { toggleAbsent([id], !isAbsent(id)); after(); }
    if (a === 'note-save') {
      const tx = $('[data-note]', body).value.trim();
      if (!tx) { toast('Bitte zuerst eine Bemerkung schreiben.'); return; }
      $('[data-note]', body).value = '';
      addNote(id, tx);
      after();
    }
    if (a === 'report') openExport({ type: 'student', person: id });
  });
  body.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-edate]');
    if (inp) changeEntryDate(inp.dataset.edate, inp.value);
  });
}

function drawPerson(body, id) {
  const s = store.state;
  const c = course();
  const p = c?.students.find((x) => x.id === id);
  if (!p) { body.innerHTML = '<p class="hint">Diese Person gibt es nicht mehr.</p>'; return; }
  const markers = s.settings.markers;
  const date = captureDate();
  const all = s.entries.filter((e) => e.courseId === c.id && e.studentId === id);
  const todays = entriesOfCapture(c, date).filter((e) => e.studentId === id);
  const js = M.jokerState(all, c.jokerPoints);
  const absent = isAbsent(id);
  const dayLabel = date ? (date === todayKey() ? 'Heute' : fmtShort(date)) : 'Ohne Datum';
  const markerToday = (mid) => todays.filter((e) => e.type === 'marker' && e.value === mid).length;
  const note = $('[data-note]', body)?.value || '';

  const range = curRange();
  const cs = M.courseStats(s, c, range);
  const st = cs.per[id];
  const dated = st.ratings.filter((e) => e.date);
  const entries = M.sortEntries(all.filter((e) => M.inRange(e, range))).reverse();
  const max = Math.max(1, ...M.RATINGS.map((r) => st.dist[r.v]));
  const list = M.sortStudents(c.students);
  const idx = list.findIndex((x) => x.id === id);
  const prev = list[idx - 1], next = list[idx + 1];
  const width = (body.clientWidth || 360) - 34;

  body.innerHTML = `
    <div class="pnav">
      <button class="btn sm ghost" data-nav="${prev?.id || ''}" ${prev ? '' : 'disabled'}>${icon('back')}<span>${prev ? esc(nameMap(c)[prev.id]) : 'Anfang'}</span></button>
      <button class="btn sm ghost" data-nav="${next?.id || ''}" ${next ? '' : 'disabled'}><span>${next ? esc(nameMap(c)[next.id]) : 'Ende'}</span>${icon('next')}</button>
    </div>
    <section class="now">
      <h3>${dayLabel}</h3>
      <p class="now-status" aria-live="polite">${absent ? '<b>abwesend</b>' : todays.filter((e) => e.type !== 'note').map((e) => markHtml(e, markers)).join(' ') || '<span class="hint">noch nichts eingetragen</span>'}</p>
      <div class="scale" role="group" aria-label="Wertung">${M.RATINGS.map((r) => `<button class="${vcls(r.v)}" data-p-rate="${r.v}" aria-label="${r.sym} ${r.label} (Taste ${r.key})"><span>${r.sym}</span></button>`).join('')}</div>
      <div class="jbar">
        <span class="pips" aria-hidden="true">${Array.from({ length: Math.min(c.jokerPoints, 20) }, (_, i) => `<i class="${i < js.progress ? 'on' : ''}"></i>`).join('')}</span>
        <span>${js.progress} von ${c.jokerPoints} Punkten${js.available ? `, <b>${js.available} Joker</b> frei` : ''}</span>
      </div>
      <div class="acts">
        <button class="btn" data-p="joker"><span class="star">★</span>Joker-Punkt</button>
        <button class="btn" data-p="redeem" ${js.available ? '' : 'disabled'}>Joker einlösen</button>
        ${markers.map((m) => `<button class="btn" data-marker="${m.id}" title="${esc(m.name)}"><b>${esc(m.short)}</b>${markerToday(m.id) ? ` <span class="cnt">${markerToday(m.id)}</span>` : ''}</button>`).join('')}
        <button class="btn" data-p="absent" aria-pressed="${absent}">${icon('absent')}${absent ? 'Doch da' : 'Abwesend'}</button>
      </div>
      <div class="notebox"><label class="field">Bemerkung<textarea data-note rows="2" placeholder="Was ist dir aufgefallen?">${esc(note)}</textarea></label><button class="btn sm" data-p="note-save">Speichern</button></div>
      ${todays.length ? `<ul class="elist">${todays.slice().reverse().map((e) => `<li>${e.type === 'note' ? icon('note') : markHtml(e, markers)}<span class="tx">${e.type === 'note' ? esc(e.value) : e.reason ? esc(e.reason) : ''}</span><button class="iconbtn sm" data-del="${e.id}" aria-label="Eintrag löschen">${icon('trash')}</button></li>`).join('')}</ul>` : ''}
    </section>
    <section>
      <h3>Auswertung</h3>
      ${periodsHtml()}
      <div class="kpis">
        <div><b>${st.n}</b><span>Bewertungen</span></div>
        <div><b class="${st.n < 3 ? 'pale' : ''}">${st.avg == null ? '–' : fmtNum(st.avg)}</b><span>Ø Tendenz${st.n && st.n < 3 ? ' (unter 3)' : ''}</span></div>
        <div><b>${st.joker.available}</b><span>Joker frei</span></div>
      </div>
      <h4>Verteilung</h4>
      <div class="distrows">${M.RATINGS.map((r) => `<div><span class="m ${vcls(r.v)}">${r.sym}</span><span class="track"><i class="${vcls(r.v)}" style="width:${(st.dist[r.v] / max) * 100}%"></i></span><span class="n">${st.dist[r.v]}</span></div>`).join('')}</div>
      <h4>Verlauf</h4>
      ${dated.length >= 3 ? `<div class="tlwrap">${timelineSvg(dated, s.settings.showCourseAvg ? cs.avg : null, width)}</div>${dated.length >= 20 ? '<p class="hint">Ab 20 Bewertungen: Punkte sind einzelne Wertungen, die Linie ist der gleitende Durchschnitt über 5.</p>' : ''}` : '<p class="hint">Der Verlauf erscheint ab 3 Bewertungen mit Datum.</p>'}
      <h4>Joker und Marker</h4>
      <p>${st.joker.points} Joker-Punkte insgesamt (${c.jokerPoints} Punkte = 1 Joker), ${st.joker.earned} Joker erhalten, ${st.joker.redeemed} eingelöst. Im Zeitraum ${st.jokerPointsInRange} Punkte.${markers.length ? ` ${markers.map((m) => `${esc(m.short)}: ${st.markerCounts[m.id] || 0}`).join(', ')}.` : ''}</p>
      <h4>Bemerkungen</h4>
      ${st.notes.length ? `<ul class="elist">${st.notes.slice().reverse().map((e) => `<li><span class="d">${e.date ? fmtShort(e.date) : 'o. D.'}</span><span class="tx">${esc(e.value)}</span></li>`).join('')}</ul>` : '<p class="hint">Keine Bemerkungen im Zeitraum.</p>'}
      <h4>Alle Einträge im Zeitraum (${entries.length})</h4>
      ${entries.length ? `<ul class="elist">${entries.map((e) => `<li>
        <input type="date" value="${e.date || ''}" data-edate="${e.id}" aria-label="Datum ändern">
        ${e.type === 'note' ? icon('note') : markHtml(e, markers)}
        <span class="tx">${e.type === 'note' ? esc(e.value) : esc(R.entryLabel(e, s.settings).kind)}${e.reason ? `: ${esc(e.reason)}` : ''}</span>
        <button class="iconbtn sm" data-del="${e.id}" aria-label="Eintrag löschen">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="hint">Keine Einträge im Zeitraum.</p>'}
      <button class="btn" data-p="report">${icon('download')}Schülerbericht</button>
    </section>`;
}

/* ---------- Export ---------- */

const safe = (x) => x.replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/_+/g, '_');

export function openExport(pre = {}) {
  const c = course();
  if (!c) return;
  const people = M.sortStudents(c.students);
  const o = { type: pre.type || 'course', person: pre.person || 'all', period: ui.stats.period, custom: { ...ui.stats.custom }, format: 'pdf', grouped: false,
    sec: { dist: true, timeline: true, joker: true, notes: true, events: true } };
  const back = currentPanel()?.id === 'person' ? () => openPerson(o.person === 'all' ? people[0].id : o.person) : currentPanel()?.id === 'stats' ? openStats : undefined;
  const api = openPanel({ id: 'export', title: 'Export', sub: esc(c.name), back, render: (body) => {
    body.innerHTML = `
      <fieldset class="seg-f"><legend>Bericht</legend><div class="seg wrap">
        <button data-type="student">Schülerbericht</button><button data-type="course">Kursübersicht</button><button data-type="protocol">Beobachtungsprotokoll</button></div></fieldset>
      <div data-student-opts class="stack">
        <label class="field">Person<select data-person><option value="all">Alle, jede Person auf eigener Seite</option>${people.map((p) => `<option value="${p.id}">${esc(M.fullName(p))}</option>`).join('')}</select></label>
        <fieldset class="seg-f" data-secs><legend>Teile des Berichts</legend>
          ${[['dist', 'Verteilung'], ['timeline', 'Verlauf'], ['joker', 'Joker und Marker'], ['notes', 'Bemerkungen'], ['events', 'Einzelereignisse']].map(([k, l]) => `<label class="switch"><span>${l}</span><input type="checkbox" data-sec="${k}" checked></label>`).join('')}
        </fieldset>
      </div>
      <label class="switch" data-protocol-opts><span>Nach Person gruppieren</span><input type="checkbox" data-grouped></label>
      <label class="field">Zeitraum<select data-period>${PERIODS.map(([k]) => `<option value="${k}">${PERIOD_LONG[k]}</option>`).join('')}</select></label>
      <div class="two" data-custom><label class="field">Von<input type="date" data-from></label><label class="field">Bis<input type="date" data-to></label></div>
      <fieldset class="seg-f"><legend>Format</legend><div class="seg"><button data-format="pdf">PDF</button><button data-format="csv">CSV für Excel</button></div></fieldset>
      <p class="hint">Die Datei entsteht nur auf diesem Gerät. Es wird nichts hochgeladen.</p>
      <div class="acts">
        <button class="btn" data-out="preview">${icon('eye')}Vorschau</button>
        ${canShareFiles() ? `<button class="btn" data-out="share">${icon('share')}Teilen</button>` : ''}
        <button class="btn primary" data-out="save">${icon('download')}Speichern</button>
      </div>`;
  } });
  const body = api.body;
  const sync = () => {
    $$('[data-type]', body).forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === o.type));
    $$('[data-format]', body).forEach((b) => b.setAttribute('aria-pressed', b.dataset.format === o.format));
    $('[data-student-opts]', body).hidden = o.type !== 'student';
    $('[data-protocol-opts]', body).hidden = o.type !== 'protocol';
    $('[data-custom]', body).hidden = o.period !== 'custom';
    $('[data-secs]', body).hidden = o.format === 'csv';
    $('[data-person]', body).value = o.person;
    $('[data-period]', body).value = o.period;
    $('[data-from]', body).value = o.custom.from || '';
    $('[data-to]', body).value = o.custom.to || '';
  };
  body.addEventListener('click', (e) => {
    const t = e.target.closest('[data-type]'); if (t) { o.type = t.dataset.type; sync(); }
    const f = e.target.closest('[data-format]'); if (f) { o.format = f.dataset.format; sync(); }
    const out = e.target.closest('[data-out]')?.dataset.out;
    if (!out) return;
    let file;
    try { file = build(c, o, people); } catch (err) { console.error(err); toast('Der Bericht konnte nicht erstellt werden.'); return; }
    if (out === 'save') { saveFile(file.data, file.filename, file.type); toast(`Gespeichert: ${file.filename}`); }
    if (out === 'share') shareFile(file.data, file.filename, file.type);
    if (out === 'preview') preview(file);
  });
  body.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-person]')) o.person = t.value;
    if (t.matches('[data-period]')) { o.period = t.value; sync(); }
    if (t.matches('[data-from]')) o.custom.from = t.value;
    if (t.matches('[data-to]')) o.custom.to = t.value;
    if (t.matches('[data-grouped]')) o.grouped = t.checked;
    if (t.matches('[data-sec]')) o.sec[t.dataset.sec] = t.checked;
  });
  sync();
}

function build(c, o, people) {
  const s = store.state;
  const range = M.periodRange(o.period, s.settings, todayKey(), o.custom);
  const label = rangeLabel(o.period, o.custom);
  const ids = o.person === 'all' ? people.map((p) => p.id) : [o.person];
  const who = o.person === 'all' ? '' : `_${safe(M.fullName(c.students.find((p) => p.id === o.person)))}`;
  const base = { student: `Schuelerbericht${who}`, course: 'Kursuebersicht', protocol: 'Beobachtungsprotokoll' }[o.type];
  const filename = `${base}_${safe(c.name)}_${todayKey()}.${o.format}`;
  let data;
  if (o.format === 'pdf') {
    if (o.type === 'student') data = R.studentReportPdf(s, c, ids, range, label, { ...o.sec, courseAvg: s.settings.showCourseAvg });
    else if (o.type === 'course') data = R.courseOverviewPdf(s, c, range, label);
    else data = R.protocolPdf(s, c, range, label, { grouped: o.grouped });
  } else if (o.type === 'student') data = R.studentReportCsv(s, c, ids, range);
  else if (o.type === 'course') data = R.courseOverviewCsv(s, c, range);
  else data = R.protocolCsv(s, c, range, { grouped: o.grouped });
  return { data, filename, type: o.format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8' };
}

function preview(file) {
  if (file.type.startsWith('text/csv')) {
    openModal({ title: `Vorschau: ${file.filename}`, wide: true, body: `<pre class="csv">${esc(file.data.replace(/^﻿/, ''))}</pre>` });
    return;
  }
  const url = URL.createObjectURL(new Blob([file.data], { type: 'application/pdf' }));
  openModal({ title: `Vorschau: ${file.filename}`, wide: true,
    body: h(`<div class="stack"><iframe class="pdf" src="${url}" title="PDF-Vorschau"></iframe><a class="btn sm" href="${url}" target="_blank" rel="noopener">In neuem Tab öffnen</a></div>`),
    onClose: () => setTimeout(() => URL.revokeObjectURL(url), 60000) });
}
