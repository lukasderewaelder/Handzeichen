// Seitenleiste Nachtragen: Datum der Einträge, Strichliste im Raum, Text-Import.
import * as M from '../model.js';
import { store, commit } from '../store.js';
import { ui, course, setCapture, render, undoToast } from '../ctx.js';
import { markHtml } from '../room.js';
import { startTally } from '../board.js';
import { esc, fmtShort, todayKey, uid, plural } from '../util.js';
import { icon, openPanel, toast, $ } from '../ui.js';

export function openBackfill() {
  const c = course();
  if (!c) return;
  const api = openPanel({ id: 'backfill', title: 'Nachtragen', sub: esc(c.name), live: true, render: (body) => {
    const today = todayKey();
    const used = M.datesWithEntries(store.state, c.id);
    const recent = M.recentCourseDays(c, today, 6);
    const cur = ui.capture;
    const curDate = cur.mode === 'today' ? today : cur.mode === 'date' ? cur.date : null;
    const day = (d, label, hint = '') => `<button class="dayrow" data-d="${d}" aria-pressed="${d === 'none' ? cur.mode === 'none' : curDate === d && cur.mode !== 'none'}"><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}</button>`;
    body.innerHTML = `
      <section>
        <h3>Für welchen Tag trägst du ein?</h3>
        <p class="hint">Was du danach im Raum bewertest, gilt für diesen Tag. Oben am Türschild siehst du ihn.</p>
        <div class="days">
          ${day(today, `Heute, ${fmtShort(today)}`)}
          ${recent.map((d) => day(d, fmtShort(d), used.has(d) ? '' : 'noch leer')).join('')}
          ${day('none', 'Ohne Datum')}
        </div>
        <div class="inline"><label class="field">Anderer Tag<input type="date" data-other max="${today}"></label><button class="btn" data-other-ok>Übernehmen</button></div>
        <p class="hint">${c.days?.length ? 'Vorgeschlagen sind die letzten Kurstage. „noch leer“: an dem Tag gibt es keine Einträge.' : 'Ohne Kurstage schlägt die App Montag bis Freitag vor. Kurstage stellst du unter Raum einrichten, Kurs bearbeiten ein.'}</p>
      </section>
      <section>
        <h3>Strichliste übertragen</h3>
        <p class="hint">Hast du auf Papier mitgezählt? Wähle oben den Tag, dann zählst du direkt im Raum: Wertung wählen, Namen antippen. Alles wird als ein Schritt eingetragen.</p>
        <button class="btn" data-tally>${icon('tally')}Strichliste im Raum beginnen</button>
      </section>
      <section>
        <h3>Aus Text importieren</h3>
        <p class="hint">Alte Notizen oder Summen aus Excel und CSV. Du siehst vorher eine Vorschau.</p>
        <button class="btn" data-import>${icon('import')}Text einfügen</button>
      </section>`;
  } });
  api.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (b) {
      const v = b.dataset.d;
      setCapture(v === 'none' ? { mode: 'none' } : { mode: 'date', date: v });
      if (innerWidth < 980) api.close(); // Handy: gleich zurück in den Raum
      toast(v === 'none' ? 'Neue Einträge ohne Datum' : `Neue Einträge für ${v === todayKey() ? 'heute' : fmtShort(v)}`);
      return;
    }
    if (e.target.closest('[data-other-ok]')) {
      const v = $('[data-other]', api.body).value;
      if (!v) { toast('Bitte einen Tag wählen.'); return; }
      setCapture({ mode: 'date', date: v });
      if (innerWidth < 980) api.close();
      return;
    }
    if (e.target.closest('[data-tally]')) {
      const used = M.datesWithEntries(store.state, c.id);
      const date = ui.capture.mode === 'none' ? null : ui.capture.mode === 'date' ? ui.capture.date : (M.recentCourseDays(c, todayKey(), 6).find((d) => !used.has(d)) || todayKey());
      api.close();
      startTally(date);
      return;
    }
    if (e.target.closest('[data-import]')) openImport();
  });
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
  const api = openPanel({ id: 'import', title: 'Aus Text importieren', sub: esc(c.name), wide: true, back: openBackfill, render: (body) => {
    body.innerHTML = `
      <p class="hint">Einzeleinträge: Name und Wertungen, auch „2x+“, Noten 1–5, Wörter wie „gut“, J für Joker-Punkt, Marker-Kürzel. Oder Summen je Person aus Excel bzw. CSV. Eine Zeile mit Datum gilt für die Zeilen darunter.</p>
      <label class="field">Text<textarea data-text rows="8" placeholder="${esc(EXAMPLE)}"></textarea></label>
      <label class="field">Tag für Summen und Zeilen ohne Datum<span class="inline"><input type="date" data-sumdate max="${todayKey()}"><button class="btn sm" data-clear-date type="button">ohne Datum</button></span><small class="hint">Leer lassen heißt: ohne Datum importieren.</small></label>
      <button class="btn" data-preview>${icon('eye')}Vorschau</button>
      <div data-out></div>
      <div class="acts"><button class="btn primary" data-go disabled>Importieren</button></div>`;
  } });
  const body = api.body;
  const go = $('[data-go]', body);
  const preview = () => {
    const text = $('[data-text]', body).value;
    if (!text.trim()) { toast('Bitte zuerst Text einfügen.'); return; }
    const sumsDate = $('[data-sumdate]', body).value || null;
    parsed = M.parseImport(text, { students: c.students, markers: s.settings.markers, sumsDate });
    parsed.rows.forEach((r) => { if (!r.date && r.items?.length) r.date = sumsDate; r.create = !r.student && !r.error && !!r.name; });
    draw();
  };
  const draw = () => {
    const rows = parsed.rows;
    const ok = rows.filter((r) => !r.error && (r.student || r.create)).reduce((a, r) => a + r.items.length, 0);
    const unknown = rows.filter((r) => !r.student && !r.error).length;
    $('[data-out]', body).innerHTML = `
      <p><b>${parsed.mode === 'sums' ? 'Summen je Person erkannt.' : 'Einzeleinträge erkannt.'}</b> ${plural(ok, 'Eintrag wird', 'Einträge werden')} importiert.${unknown ? ` ${unknown === 1 ? 'Ein Name ist' : `${unknown} Namen sind`} unbekannt.` : ''}</p>
      <div class="ptable">${rows.map((r, i) => `<div class="prow${r.error ? ' err' : ''}">
        <span class="pn">${r.student ? esc(M.fullName(r.student)) : r.error && !r.name ? esc(r.raw) :
          `<label class="check"><input type="checkbox" data-create="${i}" ${r.create ? 'checked' : ''} ${r.error ? 'disabled' : ''}>„${esc(r.name)}“ neu anlegen</label>`}</span>
        <span class="pd">${r.date ? fmtShort(r.date) : 'ohne Datum'}</span>
        <span class="pi">${r.error ? esc(r.error) : ''} ${(r.items || []).slice(0, 30).map((it) => markHtml(it, s.settings.markers)).join('')}${r.items?.length > 30 ? ` +${r.items.length - 30}` : ''}</span>
      </div>`).join('')}</div>`;
    go.disabled = ok === 0;
    go.textContent = ok ? `${plural(ok, 'Eintrag', 'Einträge')} importieren` : 'Importieren';
  };
  body.addEventListener('click', (e) => {
    if (e.target.closest('[data-preview]')) preview();
    if (e.target.closest('[data-clear-date]')) { $('[data-sumdate]', body).value = ''; if (parsed) preview(); }
  });
  body.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-create]');
    if (cb) { parsed.rows[Number(cb.dataset.create)].create = cb.checked; draw(); }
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
        for (const it of r.items) { M.addEntry(st, M.makeEntry(c.id, sid, it.type, it.value, r.date, { batch, imported: true })); n++; }
      }
    });
    api.close();
    render();
    undoToast(`${plural(n, 'Eintrag', 'Einträge')} importiert${created ? `, ${plural(created, 'Person', 'Personen')} neu angelegt` : ''}`);
  });
}
