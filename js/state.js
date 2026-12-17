// Estado en memoria sincronizado con IndexedDB.
import * as db from './db.js';
import { defaultSettings, defaultRoutines, defaultExtraTemplates, defaultShopping, defaultEquipment } from './seed.js';
import { todayKey, uid, clone } from './util.js';

export const S = {
  settings: null, routines: [], oneoffs: [], logs: new Map(), measurements: [], applications: [],
  products: [], stockMoves: [], shopping: [], expenses: [], equipment: [], maintenance: [],
  waterEvents: [], incidents: [], extraTemplates: [], startKey: null, lastBackup: null
};

const LIST_STORES = ['routines', 'oneoffs', 'measurements', 'applications', 'products', 'stockMoves', 'shopping', 'expenses', 'equipment', 'maintenance', 'waterEvents', 'incidents', 'extraTemplates'];

/** Combina la configuración guardada con los valores predeterminados nuevos (para actualizaciones). */
function mergeDefaults(saved, def) {
  if (Array.isArray(def)) return saved ?? def;
  if (def && typeof def === 'object') {
    const out = { ...(saved || {}) };
    for (const k of Object.keys(def)) out[k] = (saved && k in saved) ? mergeDefaults(saved[k], def[k]) : def[k];
    return out;
  }
  return saved === undefined ? def : saved;
}

export async function init() {
  await db.openDB();
  const seeded = await db.getMeta('seeded', false);
  if (!seeded) {
    await db.put('settings', defaultSettings());
    await db.putMany('routines', defaultRoutines());
    await db.putMany('extraTemplates', defaultExtraTemplates());
    const now = new Date().toISOString();
    await db.putMany('shopping', defaultShopping().map(s => ({ ...s, createdAt: now })));
    await db.putMany('equipment', defaultEquipment());
    await db.setMeta('startKey', todayKey());
    await db.setMeta('seeded', true);
  }
  await reload();
  await migrate();
}

/** Ajustes de datos entre versiones. Nunca borran registros. */
async function migrate() {
  if (!(await db.getMeta('mig_1_2', false))) {
    // 1.2: la dureza cálcica pasa a ser opcional; el control mide pH, cloro, alcalinidad y estabilizante.
    for (const r of S.routines) {
      if (r.measure === 'ch' && r.active) { await save('routines', { ...r, active: false, title: r.title.includes('opcional') ? r.title : r.title + ' (opcional)', notes: r.notes || 'Opcional en piletas de fibra. Activala si tenés cómo medirla o si aparecen sarro o agua blanquecina.' }); }
      if (r.measure === 'ph,cl,alk,ch,cya') await save('routines', { ...r, measure: 'ph,cl,alk,cya', title: 'Análisis completo del agua antes de la temporada (pH, cloro, alcalinidad y estabilizante)' });
    }
    await db.setMeta('mig_1_2', true);
  }
  if (!(await db.getMeta('mig_1_3', false))) {
    // 1.3: protocolos nuevos y revisados. Los que la persona editó (tienen updatedAt) no se tocan.
    for (const t of defaultExtraTemplates()) {
      const cur = S.extraTemplates.find(x => x.id === t.id);
      if (!cur || !cur.updatedAt) await save('extraTemplates', { ...t });
    }
    await db.setMeta('mig_1_3', true);
  }
}

/** Borra los registros (mediciones, tareas, aplicaciones, incidentes, movimientos de agua) y conserva
 *  configuración, Mis productos, inventario, compras, equipos y rutinas. */
export async function resetRecords() {
  for (const st of ['measurements', 'applications', 'taskLog', 'oneoffs', 'incidents', 'waterEvents', 'stockMoves']) {
    for (const r of await db.getAll(st)) await db.del(st, r.id);
  }
  for (const p of await db.getAll('photos')) await db.del('photos', p.id);
  await db.setMeta('startKey', todayKey());
  await reload();
}

export async function reload() {
  const saved = await db.get('settings', 'main');
  S.settings = mergeDefaults(saved, defaultSettings());
  for (const s of LIST_STORES) S[s] = await db.getAll(s);
  S.logs = new Map((await db.getAll('taskLog')).map(l => [l.id, l]));
  S.startKey = await db.getMeta('startKey', todayKey());
  S.lastBackup = await db.getMeta('lastBackup', null);
}

export async function saveSettings() { await db.put('settings', S.settings); }

export async function save(store, obj) {
  if (!obj.id) obj.id = uid(store.slice(0, 3));
  obj.updatedAt = new Date().toISOString();
  await db.put(store, obj);
  const arr = S[store];
  const i = arr.findIndex(x => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
  return obj;
}

export async function remove(store, id) {
  const arr = S[store];
  const i = arr.findIndex(x => x.id === id);
  const old = i >= 0 ? arr[i] : null;
  await db.del(store, id);
  if (i >= 0) arr.splice(i, 1);
  return old;
}

export async function setTaskStatus(task, status, extra = {}) {
  const log = {
    id: task.id, date: task.date, kind: task.kind, sourceId: task.sourceId, title: task.title, time: task.time,
    category: task.category, status, reason: extra.reason ?? task.log?.reason ?? '', postponedTo: extra.postponedTo || '',
    updatedAt: new Date().toISOString()
  };
  if (status === 'pendiente' && !log.reason) { await db.del('taskLog', task.id); S.logs.delete(task.id); return null; }
  await db.put('taskLog', log);
  S.logs.set(task.id, log);
  return log;
}

export function ctx() {
  return { routines: S.routines, oneoffs: S.oneoffs, logs: S.logs, settings: S.settings };
}

export function capacityL() { return Number(S.settings.pool.capacityL) || null; }

export async function savePhoto(blob) {
  const id = uid('ph');
  await db.put('photos', { id, blob, createdAt: new Date().toISOString(), type: blob.type });
  return id;
}
export async function getPhoto(id) { return db.get('photos', id); }
export async function deletePhoto(id) { return db.del('photos', id); }

export { clone };
