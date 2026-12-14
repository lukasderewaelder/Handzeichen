// Berichte als PDF und CSV: Schülerbericht, Kursübersicht, Beobachtungsprotokoll.
import { PdfDoc } from './pdf.js';
import {
  RATINGS, ratingByV, gradeOf, courseStats, inRange, sortEntries, fullName, sortStudents, studentStats,
} from './model.js';
import { fmtDate, fmtNum, todayKey } from './util.js';

export const RCOL = { 2: '#1f3fa6', 1: '#5a82e0', 0: '#8b9089', '-1': '#e39b25', '-2': '#b42318' };
const INK = '#18212e', MUTED = '#5b6676', LINE = '#d5dbe3', TAFEL = '#24433d';
const NOTE = 'Ø Tendenz rechnet die Wertungen als Noten (++ = 1 bis −− = 5). Sie ist keine Zeugnisnote.';

export function entryLabel(e, settings) {
  switch (e.type) {
    case 'rating': return { kind: 'Wertung', text: ratingByV(e.value)?.pdf ?? '' };
    case 'joker': return { kind: 'Joker-Punkt', text: e.reason || '' };
    case 'redeem': return { kind: 'Joker eingelöst', text: e.reason || '' };
    case 'marker': {
      const m = settings.markers.find((x) => x.id === e.value);
      return { kind: 'Marker', text: m ? `${m.short} (${m.name})` : 'gelöschter Marker' };
    }
    case 'note': return { kind: 'Bemerkung', text: e.value };
    default: return { kind: e.type, text: '' };
  }
}

/* ---------- PDF-Bausteine ---------- */

function header(doc, title, sub) {
  doc.rect(0, 0, doc.w, 6, { fill: TAFEL });
  doc.text(40, 44, title, { size: 18, bold: true });
  doc.text(40, 62, sub, { size: 9.5, color: MUTED });
  doc.text(doc.w - 40, 44, `Erstellt am ${fmtDate(todayKey())}`, { size: 8.5, color: MUTED, align: 'right' });
  return 84;
}

function footer(doc) {
  doc.pages.forEach((ops, i) => {
    doc.ops = ops;
    doc.text(40, doc.h - 24, NOTE, { size: 7.5, color: MUTED });
    doc.text(doc.w - 40, doc.h - 24, `Seite ${i + 1} von ${doc.pages.length}`, { size: 7.5, color: MUTED, align: 'right' });
  });
}

function sectionTitle(doc, y, t) {
  doc.text(40, y, t, { size: 11.5, bold: true, color: TAFEL });
  doc.line(40, y + 5, doc.w - 40, y + 5, { color: LINE });
  return y + 20;
}

function ensure(doc, y, need, again) {
  if (y + need > doc.h - 50) {
    doc.addPage();
    y = 50;
    if (again) y = again(y);
  }
  return y;
}

function distBars(doc, x, y, width, st) {
  const max = Math.max(1, ...RATINGS.map((r) => st.dist[r.v]));
  const rowH = 17;
  RATINGS.forEach((r, i) => {
    const yy = y + i * rowH;
    doc.text(x, yy + 11, r.pdf, { size: 10, bold: true, color: INK });
    const w = ((width - 80) * st.dist[r.v]) / max;
    doc.rect(x + 28, yy + 2, width - 80, 12, { fill: '#eef1f4' });
    if (w > 0) doc.rect(x + 28, yy + 2, w, 12, { fill: RCOL[r.v] });
    doc.text(x + width - 44, yy + 11, String(st.dist[r.v]), { size: 10, align: 'left' });
  });
  return y + RATINGS.length * rowH + 6;
}

/** Verlauf: bis 19 Bewertungen als Balken, ab 20 als Linie (gleitender Ø über 5) */
function timeline(doc, x, y, width, ratings, courseAvg) {
  const h = 110;
  doc.rect(x, y, width, h, { stroke: LINE });
  // Skala 1..5 (1 oben)
  for (let g = 1; g <= 5; g++) {
    const yy = y + 8 + ((g - 1) * (h - 16)) / 4;
    doc.line(x, yy, x + width, yy, { color: '#edf0f3' });
    doc.text(x - 6, yy + 3, String(g), { size: 7, color: MUTED, align: 'right' });
  }
  const gy = (g) => y + 8 + ((g - 1) * (h - 16)) / 4;
  const nR = ratings.length;
  if (nR < 20) {
    const slot = width / nR;
    const bw = Math.min(18, slot * 0.7);
    ratings.forEach((e, i) => {
      const cx = x + slot * (i + 0.5);
      const g = gradeOf(e.value);
      const top = Math.min(gy(3), gy(g)), bot = Math.max(gy(3), gy(g));
      doc.rect(cx - bw / 2, top, bw, Math.max(2, bot - top), { fill: RCOL[e.value] });
    });
  } else {
    const pts = ratings.map((e, i) => {
      const from = Math.max(0, i - 4);
      const win = ratings.slice(from, i + 1);
      const avg = win.reduce((s, r) => s + gradeOf(r.value), 0) / win.length;
      return [x + 6 + ((width - 12) * i) / (nR - 1), gy(avg)];
    });
    ratings.forEach((e, i) => doc.circle(pts[i][0], gy(gradeOf(e.value)), 1.6, { fill: RCOL[e.value] }));
    doc.polyline(pts, { color: INK, width: 1.4 });
  }
  if (courseAvg != null) {
    doc.line(x, gy(courseAvg), x + width, gy(courseAvg), { color: TAFEL, width: 0.8, dash: [3, 2] });
    doc.text(x + width - 4, gy(courseAvg) - 3, `Kurs-Ø ${fmtNum(courseAvg)}`, { size: 7, color: TAFEL, align: 'right' });
  }
  const first = ratings[0]?.date, last = ratings[nR - 1]?.date;
  doc.text(x, y + h + 11, first ? fmtDate(first) : '', { size: 7.5, color: MUTED });
  doc.text(x + width, y + h + 11, last ? fmtDate(last) : '', { size: 7.5, color: MUTED, align: 'right' });
  return y + h + 22;
}

/* ---------- Schülerbericht ---------- */

export function studentReportPdf(state, course, studentIds, range, rangeLabel, opts) {
  const doc = new PdfDoc({ title: `Schülerbericht ${course.name}` });
  const cs = courseStats(state, course, range);
  studentIds.forEach((sid, idx) => {
    if (idx > 0) doc.addPage();
    const p = course.students.find((s) => s.id === sid);
    const st = cs.per[sid];
    const width = doc.w - 80;
    let y = header(doc, fullName(p), `${course.name}${course.subject ? `, ${course.subject}` : ''}. Zeitraum: ${rangeLabel}`);
    // Kennzahlen
    const kpis = [['Bewertungen', String(st.n)], ['Ø Tendenz', st.avg == null ? '–' : fmtNum(st.avg)], ['Joker verfügbar', String(st.joker.available)]];
    kpis.forEach(([k, v], i) => {
      const x = 40 + i * 140;
      doc.text(x, y + 16, v, { size: 20, bold: true, color: st.n < 3 && k === 'Ø Tendenz' ? MUTED : INK });
      doc.text(x, y + 30, k, { size: 8.5, color: MUTED });
    });
    y += 50;
    if (st.n > 0 && st.n < 3) { doc.text(40, y, 'Der Ø beruht auf weniger als 3 Bewertungen.', { size: 8.5, color: MUTED }); y += 16; }
    const again = (yy) => yy;
    if (opts.dist) {
      y = ensure(doc, y, 120, again);
      y = sectionTitle(doc, y + 6, 'Verteilung');
      y = distBars(doc, 40, y, Math.min(320, width), st);
    }
    if (opts.timeline && st.n >= 3) {
      y = ensure(doc, y, 160, again);
      y = sectionTitle(doc, y + 6, st.n >= 20 ? 'Verlauf (gleitender Ø über 5 Bewertungen)' : 'Verlauf');
      y = timeline(doc, 52, y, width - 12, st.ratings.filter((e) => e.date), opts.courseAvg ? cs.avg : null);
    }
    if (opts.joker) {
      y = ensure(doc, y, 80, again);
      y = sectionTitle(doc, y + 6, 'Joker und Marker');
      const j = st.joker;
      y = doc.para(40, y, `Joker-Punkte insgesamt: ${j.points} (${j.perJoker} Punkte = 1 Joker). Joker erhalten: ${j.earned}, eingelöst: ${j.redeemed}, verfügbar: ${j.available}. Im Zeitraum gesammelt: ${st.jokerPointsInRange} Punkte.`, width, { size: 9.5 });
      const mk = state.settings.markers.map((m) => `${m.short} (${m.name}): ${st.markerCounts[m.id] || 0}`).join('   ');
      if (mk) y = doc.para(40, y + 2, mk, width, { size: 9.5 });
      y += 6;
    }
    if (opts.notes) {
      y = ensure(doc, y, 60, again);
      y = sectionTitle(doc, y + 6, 'Bemerkungen');
      if (!st.notes.length) { doc.text(40, y, 'Keine Bemerkungen im Zeitraum.', { size: 9.5, color: MUTED }); y += 16; }
      for (const e of st.notes) {
        y = ensure(doc, y, 30, again);
        doc.text(40, y, fmtDate(e.date), { size: 8.5, color: MUTED });
        y = doc.para(110, y, e.value, width - 70, { size: 9.5 }) + 4;
      }
    }
    if (opts.events) {
      y = ensure(doc, y, 60, again);
      y = sectionTitle(doc, y + 6, 'Einzelereignisse');
      const list = sortEntries(state.entries.filter((e) => e.courseId === course.id && e.studentId === sid && inRange(e, range)));
      if (!list.length) { doc.text(40, y, 'Keine Einträge im Zeitraum.', { size: 9.5, color: MUTED }); y += 16; }
      for (const e of list) {
        y = ensure(doc, y, 16, again);
        const l = entryLabel(e, state.settings);
        doc.text(40, y, fmtDate(e.date), { size: 9, color: MUTED });
        if (e.type === 'rating') {
          doc.rect(110, y - 9, 22, 12, { fill: RCOL[e.value] });
          doc.text(121, y, l.text, { size: 9, bold: true, color: e.value === -1 ? INK : '#ffffff', align: 'center' });
          doc.text(140, y, 'Wertung', { size: 9, color: MUTED });
        } else {
          doc.text(110, y, l.kind, { size: 9, bold: true });
          doc.text(200, y, l.text, { size: 9, maxWidth: width - 160 });
        }
        y += 15;
      }
    }
  });
  footer(doc);
  return doc.bytes();
}

/* ---------- Kursübersicht (quer) ---------- */

export function courseOverviewPdf(state, course, range, rangeLabel) {
  const doc = new PdfDoc({ landscape: true, title: `Kursübersicht ${course.name}` });
  const cs = courseStats(state, course, range);
  const markers = state.settings.markers;
  const cols = [
    { k: 'name', t: 'Name', w: 170, a: 'left' },
    { k: 'n', t: 'Anzahl', w: 46, a: 'right' },
    ...RATINGS.map((r) => ({ k: 'r' + r.v, t: r.pdf, w: 32, a: 'right', v: r.v })),
    { k: 'avg', t: 'Ø Tendenz', w: 62, a: 'right' },
    { k: 'bar', t: 'Verteilung', w: 150, a: 'left' },
    { k: 'joker', t: 'Joker', w: 46, a: 'right' },
    ...markers.slice(0, 4).map((m) => ({ k: 'm' + m.id, t: m.short, w: 40, a: 'right', m: m.id })),
  ];
  const drawHead = (y) => {
    let x = 40;
    for (const c of cols) {
      doc.text(c.a === 'right' ? x + c.w - 4 : x, y, c.t, { size: 8.5, bold: true, color: MUTED, align: c.a === 'right' ? 'right' : 'left' });
      x += c.w;
    }
    doc.line(40, y + 6, doc.w - 40, y + 6, { color: INK, width: 0.8 });
    return y + 20;
  };
  let y = header(doc, `Kursübersicht ${course.name}`, `Zeitraum: ${rangeLabel}. ${cs.rated} von ${cs.count} Personen bewertet, ${cs.total} Bewertungen, Ø Tendenz ${fmtNum(cs.avg)}.`);
  y = drawHead(y);
  sortStudents(course.students).forEach((p, i) => {
    y = ensure(doc, y, 18, drawHead);
    const st = cs.per[p.id];
    if (i % 2) doc.rect(36, y - 12, doc.w - 72, 18, { fill: '#f4f6f8' });
    let x = 40;
    for (const c of cols) {
      const right = x + c.w - 4;
      if (c.k === 'name') doc.text(x, y, fullName(p), { size: 9.5, maxWidth: c.w - 8 });
      else if (c.k === 'n') doc.text(right, y, String(st.n), { size: 9.5, align: 'right' });
      else if (c.v !== undefined) doc.text(right, y, String(st.dist[c.v]), { size: 9.5, align: 'right', color: st.dist[c.v] ? INK : '#b7bec8' });
      else if (c.k === 'avg') doc.text(right, y, st.avg == null ? '–' : fmtNum(st.avg), { size: 9.5, bold: true, align: 'right', color: st.n < 3 ? '#9aa3ae' : INK });
      else if (c.k === 'bar') {
        let bx = x + 6;
        const total = Math.max(1, st.n);
        for (const r of RATINGS) {
          const w = ((c.w - 16) * st.dist[r.v]) / total;
          if (w > 0) doc.rect(bx, y - 8, w, 9, { fill: RCOL[r.v] });
          bx += w;
        }
      } else if (c.k === 'joker') doc.text(right, y, `${st.joker.available}`, { size: 9.5, align: 'right' });
      else if (c.m) doc.text(right, y, String(st.markerCounts[c.m] || 0), { size: 9.5, align: 'right' });
      x += c.w;
    }
    y += 18;
  });
  footer(doc);
  return doc.bytes();
}

/* ---------- Beobachtungsprotokoll ---------- */

export function protocolPdf(state, course, range, rangeLabel, { grouped = false } = {}) {
  const doc = new PdfDoc({ title: `Beobachtungsprotokoll ${course.name}` });
  const names = Object.fromEntries(course.students.map((p) => [p.id, fullName(p)]));
  const list = sortEntries(state.entries.filter((e) => e.courseId === course.id && names[e.studentId] && inRange(e, range)));
  let y = header(doc, `Beobachtungsprotokoll ${course.name}`, `Zeitraum: ${rangeLabel}. ${list.length} Einträge.`);
  const row = (e, showName) => {
    y = ensure(doc, y, 16);
    const l = entryLabel(e, state.settings);
    doc.text(40, y, fmtDate(e.date), { size: 9, color: MUTED });
    let x = 110;
    if (showName) { doc.text(x, y, names[e.studentId], { size: 9, maxWidth: 140 }); x = 260; }
    doc.text(x, y, l.kind, { size: 9, bold: true });
    const lines = doc.wrap(l.text, doc.w - 40 - (x + 90), 9);
    lines.forEach((ln, i) => { if (i) y = ensure(doc, y + 12, 12) ; doc.text(x + 90, y, ln, { size: 9 }); });
    y += 15;
  };
  if (!list.length) doc.text(40, y, 'Keine Einträge im Zeitraum.', { size: 10, color: MUTED });
  if (grouped) {
    for (const p of sortStudents(course.students)) {
      const own = list.filter((e) => e.studentId === p.id);
      if (!own.length) continue;
      y = ensure(doc, y, 50);
      y = sectionTitle(doc, y + 8, `${fullName(p)} (${own.length})`);
      own.forEach((e) => row(e, false));
    }
  } else {
    list.forEach((e) => row(e, true));
  }
  footer(doc);
  return doc.bytes();
}

/* ---------- CSV ---------- */

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';

export function studentReportCsv(state, course, studentIds, range) {
  const rows = [['Name', 'Datum', 'Art', 'Wert', 'Grund']];
  for (const sid of studentIds) {
    const p = course.students.find((s) => s.id === sid);
    const list = sortEntries(state.entries.filter((e) => e.courseId === course.id && e.studentId === sid && inRange(e, range)));
    for (const e of list) {
      const l = entryLabel(e, state.settings);
      rows.push([fullName(p), e.date ? fmtDate(e.date) : '', l.kind, e.type === 'rating' ? l.text : (e.type === 'note' ? e.value : l.text), e.reason || '']);
    }
  }
  return csv(rows);
}

export function courseOverviewCsv(state, course, range) {
  const cs = courseStats(state, course, range);
  const markers = state.settings.markers;
  const rows = [['Nachname', 'Vorname', 'Anzahl', ...RATINGS.map((r) => r.pdf), 'Ø Tendenz', 'Joker-Punkte', 'Joker verfügbar', ...markers.map((m) => m.short)]];
  for (const p of sortStudents(course.students)) {
    const st = cs.per[p.id];
    rows.push([p.last, p.first, st.n, ...RATINGS.map((r) => st.dist[r.v]), st.avg == null ? '' : fmtNum(st.avg, 2), st.joker.points, st.joker.available, ...markers.map((m) => st.markerCounts[m.id] || 0)]);
  }
  return csv(rows);
}

export function protocolCsv(state, course, range, { grouped = false } = {}) {
  const names = Object.fromEntries(course.students.map((p) => [p.id, p]));
  let list = sortEntries(state.entries.filter((e) => e.courseId === course.id && names[e.studentId] && inRange(e, range)));
  if (grouped) {
    const order = sortStudents(course.students).map((p) => p.id);
    list = list.slice().sort((a, b) => order.indexOf(a.studentId) - order.indexOf(b.studentId));
  }
  const rows = [['Datum', 'Nachname', 'Vorname', 'Art', 'Inhalt', 'Grund']];
  for (const e of list) {
    const l = entryLabel(e, state.settings);
    const p = names[e.studentId];
    rows.push([e.date ? fmtDate(e.date) : '', p.last, p.first, l.kind, e.type === 'note' ? e.value : l.text, e.reason || '']);
  }
  return csv(rows);
}

export { studentStats };
