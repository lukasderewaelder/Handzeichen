// Zustand, Speichern im Gerät, Rückgängig/Wiederholen, automatische Sicherungen (IndexedDB).
import { emptyState, migrate, backupsToKeep, pruneAbsences } from './model.js';

const KEY = 'handzeichen.v1';
const UNDO_MAX = 50;
const BACKUP_EVERY_MS = 3 * 60 * 1000;

export const store = {
  state: emptyState(),
  undo: [],
  redo: [],
  listeners: new Set(),
  restoredFromBackup: false,
};

/* ---------- Laden / Speichern ---------- */

export async function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* privater Modus */ }
  if (raw) {
    try { store.state = migrate(JSON.parse(raw)); } catch { raw = null; }
  }
  if (!raw) {
    const last = await latestBackup().catch(() => null);
    if (last) {
      store.state = migrate(JSON.parse(last.data));
      store.restoredFromBackup = true;
      writeLocal();
    }
  }
  pruneAbsences(store.state);
  return store.state;
}

let saveTimer = null;
function writeLocal() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store.state));
    return true;
  } catch (err) {
    console.error('Speichern fehlgeschlagen', err);
    emit({ type: 'save-error' });
    return false;
  }
}

export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { writeLocal(); maybeBackup(); }, 250);
}

export function flush() {
  clearTimeout(saveTimer);
  writeLocal();
  return snapshotBackup();
}

/* ---------- Änderungen mit Rückgängig ---------- */

const dataPart = (s) => JSON.stringify({ courses: s.courses, entries: s.entries, absences: s.absences, rounds: s.rounds });

/** Änderung an Kursen/Einträgen: ein Schritt im Verlauf */
export function commit(label, fn) {
  const before = dataPart(store.state);
  const result = fn(store.state);
  if (dataPart(store.state) === before) return result;
  store.undo.push({ label, data: before });
  if (store.undo.length > UNDO_MAX) store.undo.shift();
  store.redo = [];
  save();
  emit({ type: 'change', label });
  return result;
}

/** Änderung ohne Verlaufsschritt (Einstellungen, Ansicht) */
export function update(fn) {
  fn(store.state);
  save();
  emit({ type: 'change', silent: true });
}

function applyData(json) {
  Object.assign(store.state, JSON.parse(json));
}

export function undo() {
  const step = store.undo.pop();
  if (!step) return null;
  store.redo.push({ label: step.label, data: dataPart(store.state) });
  applyData(step.data);
  save();
  emit({ type: 'change', label: step.label, undo: true });
  return step.label;
}

export function redo() {
  const step = store.redo.pop();
  if (!step) return null;
  store.undo.push({ label: step.label, data: dataPart(store.state) });
  applyData(step.data);
  save();
  emit({ type: 'change', label: step.label, redo: true });
  return step.label;
}

export function replaceState(newState, label = 'Sicherung geladen') {
  store.undo.push({ label, data: dataPart(store.state) });
  store.redo = [];
  store.state = migrate(newState);
  writeLocal();
  emit({ type: 'change', label });
}

export function resetAll() {
  store.state = emptyState();
  store.undo = [];
  store.redo = [];
  writeLocal();
  emit({ type: 'change', label: 'Alle Daten gelöscht' });
}

export function on(fn) { store.listeners.add(fn); return () => store.listeners.delete(fn); }
function emit(ev) { for (const fn of store.listeners) fn(ev); }

/* ---------- Automatische Sicherung (IndexedDB) ---------- */

let dbp = null;
function db() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('kein IndexedDB'));
  dbp ||= new Promise((resolve, reject) => {
    const req = indexedDB.open('handzeichen', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('backups', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction('backups', mode);
    const st = t.objectStore('backups');
    const out = fn(st);
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  }));
}

let lastBackupAt = 0;
let lastBackupData = '';
function maybeBackup() {
  if (Date.now() - lastBackupAt > BACKUP_EVERY_MS) snapshotBackup();
}

export async function snapshotBackup() {
  const data = JSON.stringify(store.state);
  if (data === lastBackupData || !store.state.courses.length) return;
  lastBackupAt = Date.now();
  lastBackupData = data;
  const t = Date.now();
  try {
    await tx('readwrite', (st) => st.put({ id: `b${t}`, t, size: data.length, data }));
    await pruneBackups();
  } catch (err) { console.warn('Sicherung im Gerät nicht möglich', err); }
}

export async function listBackups() {
  const all = await tx('readonly', (st) => st.getAll());
  return all.map(({ id, t, size }) => ({ id, t, size })).sort((a, b) => b.t - a.t);
}

export function getBackup(id) {
  return tx('readonly', (st) => st.get(id));
}

async function latestBackup() {
  const list = await listBackups();
  return list.length ? getBackup(list[0].id) : null;
}

async function pruneBackups() {
  const list = await listBackups();
  const keep = backupsToKeep(list);
  const drop = list.filter((b) => !keep.has(b.id));
  if (drop.length) await tx('readwrite', (st) => { for (const b of drop) st.delete(b.id); });
}

export function clearBackups() {
  return tx('readwrite', (st) => st.clear()).catch(() => {});
}
