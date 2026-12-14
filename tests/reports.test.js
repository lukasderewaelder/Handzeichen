import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as M from '../js/model.js';
import * as R from '../js/reports.js';
import { textWidth } from '../js/pdf.js';

function demoState() {
  const s = M.emptyState();
  const c = M.demoCourse();
  s.courses.push(c);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  s.entries.push(...M.demoEntries(c, '2026-12-14', rnd));
  s.entries.push(M.makeEntry(c.id, c.students[0].id, 'note', 'Hat die Lösung (a) an der Tafel erklärt – sehr klar. Umlaute: äöüß', '2026-12-10'));
  return { s, c };
}

/** Prüft, ob die xref-Tabelle auf die echten Objektpositionen zeigt */
function checkPdf(bytes) {
  const txt = Buffer.from(bytes).toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4'));
  assert.ok(txt.trimEnd().endsWith('%%EOF'));
  const startxref = Number(txt.match(/startxref\n(\d+)/)[1]);
  assert.equal(txt.slice(startxref, startxref + 4), 'xref');
  const offs = [...txt.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.equal(txt.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  for (const m of txt.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = m.index + m[0].length;
    assert.equal(txt.slice(start + Number(m[1]), start + Number(m[1]) + 10), '\nendstream');
  }
  return txt;
}

test('PDF: Schülerbericht, Kursübersicht und Protokoll sind gültig aufgebaut', () => {
  const { s, c } = demoState();
  const ids = c.students.map((p) => p.id);
  const all = { dist: true, timeline: true, joker: true, notes: true, events: true, courseAvg: true };
  const t1 = checkPdf(R.studentReportPdf(s, c, ids, null, 'Alles', all));
  assert.equal((t1.match(/\/Type \/Page /g) || []).length >= ids.length, true);
  assert.ok(t1.includes('Amira Aydin'));
  assert.ok(t1.includes('Umlaute: \xe4\xf6\xfc\xdf'), 'Umlaute als WinAnsi');
  checkPdf(R.courseOverviewPdf(s, c, null, 'Alles'));
  checkPdf(R.protocolPdf(s, c, null, 'Alles', { grouped: true }));
  checkPdf(R.protocolPdf(s, c, { from: '2030-01-01', to: '2030-02-01' }, 'leer'));
});

test('PDF: Teile lassen sich abschalten', () => {
  const { s, c } = demoState();
  const none = { dist: false, timeline: false, joker: false, notes: false, events: false };
  const txt = checkPdf(R.studentReportPdf(s, c, [c.students[0].id], null, 'Alles', none));
  assert.ok(!txt.includes('(Verteilung)'));
  assert.ok(!txt.includes('(Einzelereignisse)'));
});

test('CSV: Semikolon, BOM, Dezimalkomma', () => {
  const { s, c } = demoState();
  const csv = R.courseOverviewCsv(s, c, null);
  assert.ok(csv.startsWith('﻿Nachname;Vorname;Anzahl'));
  assert.equal(csv.trim().split('\r\n').length, c.students.length + 1);
  assert.ok(/;\d,\d\d;/.test(csv));
  const prot = R.protocolCsv(s, c, null, { grouped: true });
  assert.ok(prot.includes('"Hat die Lösung (a) an der Tafel erklärt – sehr klar. Umlaute: äöüß"') || prot.includes('Hat die Lösung'));
  assert.ok(R.studentReportCsv(s, c, [c.students[0].id], null).split('\r\n').length > 2);
});

test('Textbreite Helvetica', () => {
  assert.equal(textWidth('A', 10), 6.67);
  assert.ok(Math.abs(textWidth('Ä', 10, true) - 7.22) < 1e-9);
});

test('Service Worker kennt alle Dateien und dieselbe Version', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const ver = readFileSync(new URL('../js/version.js', import.meta.url), 'utf8').match(/'([^']+)'/)[1];
  assert.ok(sw.includes(`const VERSION = '${ver}'`), 'Version in sw.js und js/version.js gleich');
  const walk = (dir) => readdirSync(new URL(dir, import.meta.url)).flatMap((f) => {
    const rel = `${dir}${f}`;
    return statSync(new URL(rel, import.meta.url)).isDirectory() ? walk(`${rel}/`) : [rel.replace('../', '')];
  });
  for (const f of [...walk('../js/'), ...walk('../css/'), ...walk('../fonts/'), ...walk('../icons/')]) {
    if (f.endsWith('.md') || f.endsWith('.txt')) continue;
    assert.ok(sw.includes(`'${f}'`), `${f} fehlt in sw.js`);
  }
});
