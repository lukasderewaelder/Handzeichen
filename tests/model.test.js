import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/model.js';
import { addDays } from '../js/util.js';

const S = (first, last, id = first + last) => ({ id, first, last });

test('Anzeigenamen unterscheiden gleiche Vornamen', () => {
  const list = [S('Tom', 'Mertens'), S('Tom', 'Pohl'), S('Mia', 'Marx'), S('Lea', 'Müller'), S('Lea', 'Maier')];
  const n = M.displayNames(list);
  assert.equal(n.TomMertens, 'Tom M.');
  assert.equal(n.TomPohl, 'Tom P.');
  assert.equal(n.MiaMarx, 'Mia');
  assert.equal(n.LeaMüller, 'Lea Mü.');
  assert.equal(n.LeaMaier, 'Lea Ma.');
  assert.equal(M.displayNames(list, 'full').TomPohl, 'Tom Pohl');
});

test('Gleiche vollständige Namen bekommen eine Nummer', () => {
  const n = M.displayNames([S('Ali', 'Kaya', 'a'), S('Ali', 'Kaya', 'b')]);
  assert.notEqual(n.a, n.b);
});

test('Schülerliste: drei Formate', () => {
  const l = M.parseStudentList('Anna Schmidt\nMüller, Ben\nKarl von der Heide\n\n');
  assert.deepEqual(l, [
    { first: 'Anna', last: 'Schmidt' },
    { first: 'Ben', last: 'Müller' },
    { first: 'Karl', last: 'von der Heide' },
  ]);
  const xl = M.parseStudentList('Nachname\tVorname\nSchulz\tSophie\nDemir\tDavid');
  assert.deepEqual(xl, [{ first: 'Sophie', last: 'Schulz' }, { first: 'David', last: 'Demir' }]);
  const xl2 = M.parseStudentList('Vorname\tNachname\nSophie\tSchulz');
  assert.deepEqual(xl2, [{ first: 'Sophie', last: 'Schulz' }]);
  const sw = M.parseStudentList('Schulz\tSophie', { swapColumns: true });
  assert.deepEqual(sw, [{ first: 'Schulz', last: 'Sophie' }]);
});

test('Joker-Punktzahl gilt rückwirkend', () => {
  const es = [1, 1, 1, 1, 1, 1, 1].map(() => ({ type: 'joker', value: 1 })).concat([{ type: 'redeem' }]);
  assert.deepEqual(M.jokerState(es, 5), { points: 7, earned: 1, redeemed: 1, available: 0, progress: 2, perJoker: 5 });
  assert.equal(M.jokerState(es, 3).available, 1);
});

test('Statistik: Ø Tendenz rechnet ++ als 1 und −− als 5', () => {
  const es = [2, 2, -2].map((v) => ({ type: 'rating', value: v, date: '2026-12-01', t: 1 }));
  const st = M.studentStats(es);
  assert.equal(st.n, 3);
  assert.ok(Math.abs(st.avg - 7 / 3) < 1e-9);
});

test('Abwesenheit hebt sich mit einem Eintrag am selben Tag auf', () => {
  const s = M.emptyState();
  M.setAbsent(s, 'c', 'p', '2026-12-14', true);
  assert.ok(M.isAbsent(s, 'c', 'p', '2026-12-14'));
  M.addEntry(s, M.makeEntry('c', 'p', 'rating', 1, '2026-12-13'));
  assert.ok(M.isAbsent(s, 'c', 'p', '2026-12-14'));
  M.addEntry(s, M.makeEntry('c', 'p', 'rating', 1, '2026-12-14'));
  assert.ok(!M.isAbsent(s, 'c', 'p', '2026-12-14'));
});

test('Abwesenheiten älter als 60 Tage fallen weg', () => {
  const s = M.emptyState();
  M.setAbsent(s, 'c', 'p', addDays('2026-12-14', -61), true);
  M.setAbsent(s, 'c', 'p', addDays('2026-12-14', -59), true);
  M.pruneAbsences(s, '2026-12-14');
  assert.deepEqual(Object.keys(s.absences.c), [addDays('2026-12-14', -59)]);
});

test('Bewertungsrunde: nur Unbewertete und Anwesende, neuer Tag = neue Runde', () => {
  const s = M.emptyState();
  const c = M.newCourse('K', { students: [S('A', 'a', 'a'), S('B', 'b', 'b'), S('C', 'c', 'c')] });
  s.courses.push(c);
  M.ensureRound(s, c, '2026-12-14');
  assert.equal(M.roundQueue(s, c, '2026-12-14').length, 3);
  M.addEntry(s, M.makeEntry(c.id, 'a', 'rating', 1, '2026-12-14'));
  M.setAbsent(s, c.id, 'b', '2026-12-14', true);
  assert.deepEqual(M.roundQueue(s, c, '2026-12-14'), ['c']);
  M.ensureRound(s, c, '2026-12-15');
  assert.equal(M.roundQueue(s, c, '2026-12-15').length, 3);
});

test('Sitzplan: alphabetisch verteilen, Größe ändern behält Plätze', () => {
  const c = M.newCourse('K', { students: [S('Zoe', 'Zander', 'z'), S('Anna', 'Abel', 'a'), S('Max', 'Mohr', 'm')] });
  c.seat.rows = 2; c.seat.benches = 1;
  const map = M.autoSeat(c);
  assert.equal(map['1-1-0'], 'a');
  assert.equal(map['1-1-1'], 'm');
  assert.equal(map['2-1-0'], 'z');
  const small = M.resizeSeats(map, 1, 1, ['a', 'm', 'z']);
  assert.deepEqual(small, { '1-1-0': 'a', '1-1-1': 'm' });
  c.seat.map = small;
  assert.deepEqual(M.unseated(c).map((p) => p.id), ['z']);
  const swapped = M.moveSeat(small, { seat: '1-1-0' }, { seat: '1-1-1' });
  assert.deepEqual(swapped, { '1-1-0': 'm', '1-1-1': 'a' });
  const fromTray = M.moveSeat(small, { tray: 'z' }, { seat: '1-1-0' });
  assert.equal(fromTray['1-1-0'], 'z');
});

test('Sicherungen: 20 neueste plus einer je Tag (14 Tage)', () => {
  const now = new Date(2026, 11, 14, 12).getTime();
  const list = [];
  for (let i = 0; i < 60; i++) list.push({ id: 'n' + i, t: now - i * 60000 });
  for (let d = 1; d <= 20; d++) list.push({ id: 'd' + d, t: now - d * 86400000 });
  const keep = M.backupsToKeep(list, now);
  assert.ok(keep.has('n0') && keep.has('n19') && !keep.has('n25'));
  assert.ok(keep.has('d13') && !keep.has('d16'));
});

test('Import: Einzeleinträge mit Datum, 2x+, Noten, Wörtern, Joker, Marker', () => {
  const students = [S('Tom', 'Mertens', 't1'), S('Tom', 'Pohl', 't2'), S('Mia', 'Marx', 'mia')];
  const markers = [{ id: 'm-ha', name: 'Hausaufgabe fehlt', short: 'HA' }];
  const txt = 'Mo 8.12.\nMia Marx ++ + -\nTom M.: 2x+ J\nTom Pohl 1 2 sehr gut HA\n9.12.2026\nMia gut\nUnbekannt Person ++\nMia ???';
  const r = M.parseImport(txt, { students, markers, today: '2026-12-14' });
  assert.equal(r.mode, 'entries');
  const [a, b, c, d, e, f] = r.rows;
  assert.equal(a.student.id, 'mia'); assert.equal(a.date, '2026-12-08');
  assert.deepEqual(a.items.map((i) => i.value), [2, 1, -1]);
  assert.equal(b.student.id, 't1');
  assert.deepEqual(b.items, [{ type: 'rating', value: 1 }, { type: 'rating', value: 1 }, { type: 'joker', value: 1 }]);
  assert.equal(c.student.id, 't2');
  assert.deepEqual(c.items.map((i) => i.type + i.value), ['rating2', 'rating1', 'rating2', 'markerm-ha']);
  assert.equal(d.date, '2026-12-09'); assert.deepEqual(d.items, [{ type: 'rating', value: 1 }]);
  assert.equal(e.student, null); assert.equal(e.name, 'Unbekannt Person');
  assert.ok(f.error);
});

test('Import: Datum ohne Jahr liegt nie in der Zukunft', () => {
  assert.equal(M.parseDateLine('20.12.', '2026-12-14'), '2025-12-20');
  assert.equal(M.parseDateLine('Dienstag, 1.12.', '2026-12-14'), '2026-12-01');
  assert.equal(M.parseDateLine('Mia ++', '2026-12-14'), null);
});

test('Import: Summen aus Excel mit und ohne Kopfzeile', () => {
  const students = [S('Mia', 'Marx', 'mia'), S('Ben', 'Brandt', 'ben')];
  const withHead = 'Name\t++\t+\to\t-\t--\tJoker\nMia Marx\t2\t1\t0\t0\t1\t3';
  const r = M.parseImport(withHead, { students, markers: [], sumsDate: null });
  assert.equal(r.mode, 'sums');
  assert.equal(r.rows[0].student.id, 'mia');
  assert.equal(r.rows[0].items.filter((i) => i.type === 'rating').length, 4);
  assert.equal(r.rows[0].items.filter((i) => i.type === 'joker').length, 3);
  const noHead = 'Brandt;Ben;1;0;0;0;0\nMarx;Mia;0;2;0;0;0';
  const r2 = M.parseImport(noHead, { students, markers: [] });
  assert.equal(r2.mode, 'sums');
  assert.equal(r2.rows[0].student.id, 'ben');
  assert.deepEqual(r2.rows[1].items.map((i) => i.value), [1, 1]);
});

test('Strichliste erzeugt Einträge je Zählung', () => {
  const es = M.tallyToEntries({ p: { r2: 2, 'r-1': 1, 'm-ha': 1, joker: 1 } }, 'c', '2026-12-10', 'b1');
  assert.equal(es.length, 5);
  assert.ok(es.every((e) => e.date === '2026-12-10' && e.batch === 'b1'));
});

test('Beobachten: keine oder deutlich weniger Bewertungen', () => {
  const c = M.newCourse('K', { students: ['a', 'b', 'c', 'd'].map((x) => S(x, x, x)) });
  const per = { a: { n: 8 }, b: { n: 7 }, c: { n: 2 }, d: { n: 0 } };
  const w = M.watchList(c, { per });
  assert.deepEqual(w.map((x) => x.id + x.reason), ['cfew', 'dnone']);
});

test('Letzte Kurstage', () => {
  const c = M.newCourse('K', { days: [1, 4] }); // Mo, Do
  assert.deepEqual(M.recentCourseDays(c, '2026-12-14', 3), ['2026-12-10', '2026-12-07', '2026-12-03']);
});

test('Halbjahre ab 1. August', () => {
  assert.deepEqual(M.schoolYearTerms('2026-12-14').h1, { start: '2026-08-01', end: '2027-01-31' });
  assert.deepEqual(M.schoolYearTerms('2027-03-01').h2, { start: '2027-02-01', end: '2027-07-31' });
});

test('Sicherungserinnerung nach 7 Tagen', () => {
  const s = M.defaultSettings();
  assert.ok(!M.needsBackupReminder(s, '2026-12-14', null));
  assert.ok(!M.needsBackupReminder(s, '2026-12-14', '2026-12-10'));
  assert.ok(M.needsBackupReminder(s, '2026-12-17', '2026-12-10'));
  s.lastFileBackup = '2026-12-12T10:00:00Z';
  assert.ok(!M.needsBackupReminder(s, '2026-12-17', '2026-12-01'));
  assert.ok(M.needsBackupReminder(s, '2026-12-19', '2026-12-01'));
  s.backupReminderSnoozed = '2026-12-19';
  assert.ok(!M.needsBackupReminder(s, '2026-12-19', '2026-12-01'));
});

test('Sicherung aus LessonObserver: Kurse, Sitzplan, Einträge, Einstellungen', () => {
  const lo = {
    v: 1,
    settings: { activeCourse: 'c2', firstOnly: true, cols: 3, compact: 1, jokerReasons: ['Fleiß'], tags: [{ id: 't1', name: 'HA fehlt', short: 'H' }], lastBackup: 1792773658940 },
    courses: [
      { id: 'c1', name: '7a', subject: 'Mathe', jokerEvery: 4, archived: false, days: [1, 3, 0], color: '#2F5FD0',
        students: [{ id: 'a', first: 'Ada', last: 'Lovelace' }, { id: 'b', first: 'Bo', last: '' }],
        plan: { on: true, rows: 2, desks: 2, pos: { a: 0, b: 7 }, init: true }, absent: { '2026-10-20': ['b', 'x'] } },
      { id: 'c2', name: '9b', students: [{ id: 'c', first: 'Cem', last: 'Can' }], plan: { on: false, rows: 4, desks: 3, pos: {} } },
    ],
    events: [
      { id: 'e1', cid: 'c1', sid: 'a', ts: 1792700000000, date: '2026-10-20', type: 'rate', val: 2 },
      { id: 'e2', cid: 'c1', sid: 'a', ts: 0, date: null, type: 'joker', bd: 1, imp: 1, n: 3 },
      { id: 'e3', cid: 'c1', sid: 'a', ts: 1792700001000, date: '2026-10-20', type: 'joker', reason: 'Fleiß' },
      { id: 'e4', cid: 'c1', sid: 'a', ts: 1792700002000, date: '2026-10-20', type: 'redeem' },
      { id: 'e5', cid: 'c1', sid: 'b', ts: 1792700003000, date: '2026-10-20', type: 'tag', tag: 't1', tn: 'HA fehlt', sh: 'H' },
      { id: 'e6', cid: 'c1', sid: 'b', ts: 1792700004000, date: '2026-10-20', type: 'tag', tag: 't9', tn: 'Lob', sh: 'L' },
      { id: 'e7', cid: 'c2', sid: 'c', ts: 1792700005000, date: '2026-10-21', type: 'note', note: ' arbeitet gut ' },
      { id: 'e8', cid: 'c2', sid: 'zz', ts: 1, date: '2026-10-21', type: 'rate', val: 1 },
      { id: 'e9', cid: 'c2', sid: 'c', ts: 1, date: '2026-10-21', type: 'pick' },
    ],
  };
  assert.equal(M.isLessonObserverBackup(lo), true);
  assert.equal(M.isLessonObserverBackup({ courses: [], entries: [] }), false);
  const { state, report } = M.fromLessonObserver(lo);
  const c1 = state.courses[0];
  assert.equal(c1.jokerPoints, 4);
  assert.deepEqual(c1.days, [1, 3, 7]);
  assert.equal(c1.view.mode, 'seat');
  assert.equal(c1.view.size, 'compact');
  // Platz 0 = vorderste Reihe, ganz links; Platz 7 bei 2 Bänken = Reihe 2, Bank 2, rechts
  assert.deepEqual(c1.seat.map, { '1-1-0': 'a', '2-2-1': 'b' });
  assert.deepEqual(state.absences, { c1: { '2026-10-20': ['b'] } });
  assert.equal(state.ui.courseId, 'c2');
  assert.equal(state.settings.markers.find((m) => m.id === 't1').short, 'H');
  assert.equal(state.settings.markers.find((m) => m.id === 't9').name, 'Lob');
  assert.deepEqual(state.settings.jokerReasons, ['Fleiß']);
  assert.equal(report.entries, 7);
  assert.deepEqual(report.byType, { rating: 1, joker: 2, redeem: 1, marker: 2, note: 1 });
  assert.equal(report.undated, 1);
  assert.equal(Object.values(report.skipped).reduce((a, b) => a + b, 0), 2);
  const st = M.studentStats(state.entries.filter((e) => e.studentId === 'a'), { markers: state.settings.markers, perJoker: 4, allEntries: state.entries.filter((e) => e.studentId === 'a') });
  assert.equal(st.n, 1);
  assert.equal(state.entries.find((e) => e.id === 'e7').value, 'arbeitet gut');
  assert.equal(state.entries.find((e) => e.id === 'e3').reason, 'Fleiß');
  assert.equal(M.jokerState(state.entries.filter((e) => e.studentId === 'a'), 4).points, 4);
});

test('Weiche Trennstellen in langen Namen', async () => {
  const { softHyphenate } = await import('../js/util.js');
  const show = (n) => softHyphenate(n).replace(/­/g, '-');
  assert.equal(show('Maximilian'), 'Maxi-mi-lian');
  assert.equal(show('Florentina'), 'Flo-ren-ti-na');
  assert.equal(show('Noah'), 'Noah');
  assert.equal(show('Lena H.'), 'Lena H.');
  assert.equal(show('Fischer'), 'Fischer');
  assert.equal(softHyphenate('Annalena').replace(/­/g, ''), 'Annalena');
});
