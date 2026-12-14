// Datum und Nachtragen: Erfassungsdatum, Strichliste, Text-Import alter Daten.
import * as M from '../model.js';
import { store, commit } from '../store.js';
import { ui, course, captureDate, render, nameMap, undoToast } from '../ctx.js';
import { esc, fmtShort, fmtDate, todayKey, uid, plural } from '../util.js';
import { icon, h, openDialog, $, $$, toast } from '../ui.js';
import { stampHtml, vcls } from './lesson.js';

export function openCaptureSheet() {
  const c = course();
  if (!c) return;
  const today = todayKey();
  const used = M.datesWithEntries(store.state, c.id);
  const recent = M.recentCourseDays(c, today, 6);
  const cur = ui.capture;
  const isCur = (mode, date) => cur.mode === mode && (mode !== 'date' || cur.date === date) ? 'aria-current="true"' : '';
  const body = h(`<div style="display:grid;gap:14px">
    <div class="menu" style="padding:0">
      <button data-d="today" ${cur.mode === 'today' || (cur.mode === 'date' && cur.date === today) ? 'aria-current="true"' : ''}>${icon('calendar')}<span>Heute, ${fmtShort(today)}</span></button>
      ${recent.map((d) => `<button data-d="${d}" ${isCur('date', d)}><span style="width:20px"></span><span>${fmtShort(d)}</span><span class="hint">${used.has(d) ? '' : 'noch nichts eingetragen'}</span></button>`).join('')}
      <button data-d="none" ${isCur('none')}><span style="width:20px"></span><span>Ohne Datum erfassen</span></button>
    </div>
    <div style="display:flex;gap:8px;align-items:end">
      <label class="field" style="flex:1">Anderes Datum<input type="date" data-other max="${today}"></label>
      <button class="btn" data-other-ok>Übernehmen</button>
    </div>
    <p class="hint" style="margin:0">${c.days?.length ? 'Vorgeschlagen werden die letzten Kurstage.' : 'Ohne eingestellte Kurstage werden Mo bis Fr vorgeschlagen. Kurstage stellst du im Kurs ein.'}</p>
    <hr style="border:0;border-top:1px solid var(--line);margin:0">
    <div class="menu" style="padding:0">
      <button data-tally>${icon('tally')}<span>Strichliste übertragen</span><span class="hint">gezählte Wertungen gesammelt eintragen</span></button>
      <button data-import>${icon('import')}<span>Alte Daten aus Text importieren</span></button>
    </div>
  </div>`);
  const d = openDialog({ title: 'Datum und Nachtragen', sub: esc(c.name), body });
  const set = (cap) => { ui.capture = cap; d.close(); render(); };
  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (b) {
      const v = b.dataset.d;
      if (v === 'today') set({ mode: 'today' });
      else if (v === 'none') set({ mode: 'none' });
      else set({ mode: 'date', date: v });
    }
    if (e.target.closest('[data-other-ok]')) {
      const v = $('[data-other]', body).value;
      if (!v) return toast('Bitte ein Datum wählen.');
      set(v === today ? { mode: 'today' } : { mode: 'date', date: v });
    }
    if (e.target.closest('[data-tally]')) { d.close(); openTally(); }
    if (e.target.closest('[data-import]')) { d.close(); openImport(); }
  });
}

/* ---------- Strichliste ---------- */

export function openTally() {
  const c = course();
  const s = store.state;
  const names = nameMap(c);
  const students = M.orderStudents(s, c, 'last');
  const used = M.datesWithEntries(s, c.id);
  const suggest = ui.capture.mode === 'date' ? ui.capture.date : (M.recentCourseDays(c, todayKey(), 6).find((d) => !used.has(d)) || todayKey());
  const counts = {}; // sid → key → n
  let page = 'ratings';
  const cols = () => page === 'ratings'
    ? M.RATINGS.map((r) => ({ key: 'r' + r.v, head: `<span class="st ${vcls(r.v)}">${r.sym}</span>`, label: r.sym }))
    : [{ key: 'joker', head: '<span class="st jp">★</span>', label: 'Joker-Punkt' }, ...s.settings.markers.map((m) => ({ key: m.id, head: `<span class="st mk">${esc(m.short)}</span>`, label: m.short }))];
  const total = () => Object.values(counts).reduce((a, row) => a + Object.values(row).reduce((x, y) => x + y, 0), 0);
  const body = h(`<div style="display:grid;gap:12px">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
      <label class="field" style="flex:1;min-width:150px">Datum der Stunde<input type="date" data-date value="${suggest}" max="${todayKey()}"></label>
      <label class="switch" style="min-height:44px;padding:0"><span class="txt">Ohne Datum</span><input type="checkbox" data-nodate></label>
    </div>
    <div class="seg" role="group" aria-label="Spalten"><button data-page="ratings" aria-pressed="true">Wertungen</button><button data-page="extra" aria-pressed="false">Joker und Marker</button></div>
    <p class="hint" style="margin:0">Tippen zählt +1, langes Drücken zählt −1 (am PC auch Rechtsklick).</p>
    <table class="tally"><thead></thead><tbody></tbody></table>
  </div>`);
  const d = openDialog({ title: 'Strichliste übertragen', sub: esc(c.name), body, wide: true,
    foot: '<button class="btn" data-close>Abbrechen</button><button class="btn primary" data-save>Eintragen</button>' });
  const draw = () => {
    const cs = cols();
    $('thead', body).innerHTML = `<tr><th></th>${cs.map((x) => `<th scope="col" aria-label="${esc(x.label)}">${x.head}</th>`).join('')}</tr>`;
    $('tbody', body).innerHTML = students.map((p) => `<tr><td class="nm">${esc(names[p.id])}</td>${cs.map((x) => {
      const n = counts[p.id]?.[x.key] || 0;
      return `<td><button class="cnt${n ? ' has' : ''}" data-s="${p.id}" data-k="${x.key}" aria-label="${esc(names[p.id])}, ${esc(x.label)}: ${n}">${n || '·'}</button></td>`;
    }).join('')}</tr>`).join('');
    const n = total();
    d.foot.querySelector('[data-save]').textContent = n ? `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} eintragen` : 'Eintragen';
  };
  const bump = (btn, delta) => {
    const sid = btn.dataset.s, k = btn.dataset.k;
    const row = (counts[sid] ||= {});
    row[k] = Math.max(0, (row[k] || 0) + delta);
    btn.textContent = row[k] || '·';
    btn.classList.toggle('has', row[k] > 0);
    const n = total();
    d.foot.querySelector('[data-save]').textContent = n ? `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} eintragen` : 'Eintragen';
  };
  let timer = null, held = false;
  body.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.cnt');
    if (!b || e.button === 2) return;
    held = false;
    timer = setTimeout(() => { held = true; bump(b, -1); navigator.vibrate?.(20); }, 450);
  });
  const stop = () => clearTimeout(timer);
  body.addEventListener('pointerup', stop);
  body.addEventListener('pointercancel', stop);
  body.addEventListener('pointerleave', stop, true);
  body.addEventListener('click', (e) => {
    const b = e.target.closest('.cnt');
    if (b) { if (held) { held = false; return; } bump(b, e.shiftKey ? -1 : 1); return; }
    const pg = e.target.closest('[data-page]');
    if (pg) { page = pg.dataset.page; $$('[data-page]', body).forEach((x) => x.setAttribute('aria-pressed', x === pg)); draw(); }
  });
  body.addEventListener('contextmenu', (e) => { const b = e.target.closest('.cnt'); if (b) { e.preventDefault(); bump(b, -1); } });
  $('[data-nodate]', body).addEventListener('change', (e) => { $('[data-date]', body).disabled = e.target.checked; });
  d.foot.querySelector('[data-save]').addEventListener('click', () => {
    const n = total();
    if (!n) return toast('Noch nichts gezählt.');
    const date = $('[data-nodate]', body).checked ? null : ($('[data-date]', body).value || null);
    if (!date && !$('[data-nodate]', body).checked) return toast('Bitte ein Datum wählen.');
    const batch = uid();
    commit(`Strichliste ${date ? fmtShort(date) : 'ohne Datum'}`, (st) => {
      for (const e of M.tallyToEntries(counts, c.id, date, batch)) M.addEntry(st, e);
    });
    d.close();
    undoToast(`${plural(n, 'Eintrag', 'Einträge')} ${date ? `für ${fmtShort(date)}` : 'ohne Datum'} eingetragen`);
  });
  draw();
}

/* ---------- Text-Import ---------- */

const EXAMPLE = `8.12.2026
Mia Marx ++ +
Tom M.: 2x+ J
Ben Brandt 2 3 HA
9.12.
Mia gut`;

export function openImport() {
  const c = course();
  const s = store.state;
  let parsed = null;
  const body = h(`<div style="display:grid;gap:12px">
    <p class="hint" style="margin:0">Füge Einzeleinträge ein (Name und Wertungen, auch „2x+“, Noten 1–5, Wörter wie „gut“, J für Joker, Marker-Kürzel) oder Summen je Person aus Excel bzw. CSV. Zeilen mit einem Datum gelten für die folgenden Zeilen.</p>
    <label class="field">Text<textarea data-text rows="8" placeholder="${esc(EXAMPLE)}"></textarea></label>
    <label class="field">Datum für Summen und Zeilen ohne Datum<span style="display:flex;gap:8px"><input type="date" data-sumdate max="${todayKey()}"><button class="btn small" data-clear-date type="button">ohne Datum</button></span><span class="hint">Leer lassen, um ohne Datum zu importieren.</span></label>
    <button class="btn" data-preview>${icon('eye')}Vorschau</button>
    <div data-out></div>
  </div>`);
  const d = openDialog({ title: 'Alte Daten importieren', sub: esc(c.name), body, wide: true,
    foot: '<button class="btn" data-close>Abbrechen</button><button class="btn primary" data-go disabled>Importieren</button>' });
  const go = d.foot.querySelector('[data-go]');

  const preview = () => {
    const text = $('[data-text]', body).value;
    if (!text.trim()) return toast('Bitte zuerst Text einfügen.');
    const sumsDate = $('[data-sumdate]', body).value || null;
    parsed = M.parseImport(text, { students: c.students, markers: s.settings.markers, sumsDate });
    parsed.rows.forEach((r) => { if (!r.date && r.items?.length) r.date = sumsDate; r.create = !r.student && !r.error && !!r.name; });
    drawPreview();
  };
  const drawPreview = () => {
    const out = $('[data-out]', body);
    const rows = parsed.rows;
    const ok = rows.filter((r) => !r.error && (r.student || r.create)).reduce((a, r) => a + r.items.length, 0);
    const unknown = rows.filter((r) => !r.student && !r.error).length;
    out.innerHTML = `
      <p style="margin:0 0 8px"><b>${parsed.mode === 'sums' ? 'Summen je Person erkannt.' : 'Einzeleinträge erkannt.'}</b> ${plural(ok, 'Eintrag wird', 'Einträge werden')} importiert.${unknown ? ` ${unknown === 1 ? '1 Name ist' : `${unknown} Namen sind`} unbekannt.` : ''}</p>
      <table class="preview-table"><thead><tr><th>Name</th><th>Datum</th><th>Einträge</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr>
        <td>${r.student ? esc(M.fullName(r.student)) : r.error && !r.name ? `<span class="err">${esc(r.raw)}</span>` :
          `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-create="${i}" ${r.create ? 'checked' : ''} ${r.error ? 'disabled' : ''}>„${esc(r.name)}“ neu anlegen</label>`}</td>
        <td>${r.date ? fmtShort(r.date) : '<span class="new">ohne</span>'}</td>
        <td>${r.error ? `<span class="err">${esc(r.error)}</span>` : ''} ${(r.items || []).slice(0, 30).map((it) => stampHtml(it, s.settings.markers)).join(' ')}${r.items?.length > 30 ? ` +${r.items.length - 30}` : ''}</td>
      </tr>`).join('')}</tbody></table>`;
    go.disabled = ok === 0;
    go.textContent = ok ? `${plural(ok, 'Eintrag', 'Einträge')} importieren` : 'Importieren';
  };
  body.addEventListener('click', (e) => {
    if (e.target.closest('[data-preview]')) preview();
    if (e.target.closest('[data-clear-date]')) { $('[data-sumdate]', body).value = ''; if (parsed) preview(); }
  });
  body.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-create]');
    if (cb) { parsed.rows[Number(cb.dataset.create)].create = cb.checked; drawPreview(); }
  });
  go.addEventListener('click', () => {
    const batch = uid();
    let n = 0, created = 0;
    commit('Import', (st) => {
      const cc = st.courses.find((x) => x.id === c.id);
      const newByName = new Map();
      for (const r of parsed.rows) {
        if (r.error || !r.items?.length) continue;
        let sid = r.student?.id;
        if (!sid && r.create) {
          const key = r.name.toLowerCase();
          if (!newByName.has(key)) {
            const p = { id: uid(), ...M.splitName(r.name) };
            cc.students.push(p);
            newByName.set(key, p.id);
            created++;
          }
          sid = newByName.get(key);
        }
        if (!sid) continue;
        for (const it of r.items) {
          M.addEntry(st, M.makeEntry(c.id, sid, it.type, it.value, r.date, { batch, imported: true }));
          n++;
        }
      }
    });
    d.close();
    undoToast(`${plural(n, 'Eintrag', 'Einträge')} importiert${created ? `, ${plural(created, 'Person', 'Personen')} neu angelegt` : ''}`);
  });
}

export { fmtDate };
