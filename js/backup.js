// Copias de seguridad (JSON) y exportaciones CSV compatibles con Excel y Numbers.
import { dumpAll, replaceAll, BACKUP_STORES, DATA_SCHEMA, put, getAll, del, setMeta } from './db.js';
import { fmtDate, fmtDateTime, keyOfISO, hmOfISO, uid } from './util.js';

export const APP_ID = 'romipool';

function blobToDataURL(blob) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
}
export async function dataURLToBlob(url) {
  const [head, b64] = url.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export async function buildBackup({ includePhotos = true } = {}) {
  const data = await dumpAll();
  if (includePhotos) {
    data.photos = await Promise.all(data.photos.map(async p => ({ ...p, blob: undefined, dataURL: p.blob instanceof Blob ? await blobToDataURL(p.blob) : p.dataURL })));
  } else {
    data.photos = [];
  }
  return { app: APP_ID, schema: DATA_SCHEMA, exportedAt: new Date().toISOString(), includesPhotos: includePhotos, data };
}

/** Valida una copia antes de importarla. Devuelve { ok, errors, summary }. */
export function validateBackup(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['El archivo no contiene datos válidos.'] };
  if (obj.app !== APP_ID) errors.push('El archivo no es una copia de seguridad de RomiPool.');
  if (typeof obj.schema !== 'number') errors.push('La copia no indica la versión de sus datos.');
  else if (obj.schema > DATA_SCHEMA) errors.push(`La copia fue hecha con una versión más nueva de RomiPool (formato ${obj.schema}). Actualizá la aplicación antes de importarla.`);
  if (!obj.data || typeof obj.data !== 'object') errors.push('La copia no tiene la sección de datos.');
  const summary = {};
  if (obj.data) {
    for (const s of BACKUP_STORES) {
      const v = obj.data[s];
      if (v === undefined) continue;
      if (!Array.isArray(v)) { errors.push(`La sección «${s}» tiene un formato inválido.`); continue; }
      const keyField = (s === 'meta' || s === 'settings') ? 'key' : 'id';
      if (v.some(x => !x || typeof x !== 'object' || x[keyField] === undefined)) errors.push(`La sección «${s}» tiene registros sin identificador.`);
      summary[s] = v.length;
    }
    if (!Array.isArray(obj.data.settings) || !obj.data.settings.some(x => x.key === 'main')) errors.push('La copia no contiene la configuración de la pileta.');
  }
  return { ok: errors.length === 0, errors, summary, exportedAt: obj.exportedAt };
}

/** Migraciones del formato de datos de copias antiguas (hoy solo existe el formato 1). */
export function migrateBackup(obj) {
  // Ejemplo para el futuro: if (obj.schema === 1) { ...; obj.schema = 2; }
  return obj;
}

export async function saveSnapshot(reason) {
  const b = await buildBackup({ includePhotos: false });
  const snap = { id: uid('snap'), createdAt: new Date().toISOString(), reason, backup: b };
  await put('snapshots', snap);
  const all = (await getAll('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const old of all.slice(3)) await del('snapshots', old.id);
  return snap;
}

export async function importBackup(obj) {
  const v = validateBackup(obj);
  if (!v.ok) throw new Error(v.errors.join(' '));
  obj = migrateBackup(obj);
  await saveSnapshot('Antes de importar una copia');
  const data = {};
  for (const s of BACKUP_STORES) data[s] = obj.data[s] || [];
  data.photos = await Promise.all((data.photos || []).map(async p => {
    if (p.dataURL) { const blob = await dataURLToBlob(p.dataURL); const { dataURL, ...rest } = p; return { ...rest, blob }; }
    return p;
  }));
  await replaceAll(data);
  await setMeta('lastImport', new Date().toISOString());
}

// ---------- CSV ----------
const num = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : (v ?? ''));
function cell(v) {
  const s = String(v ?? '');
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function toCSV(headers, rows) {
  return '﻿' + [headers, ...rows].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

export const CSV_EXPORTS = {
  mediciones: {
    label: 'Mediciones',
    async build() {
      const rows = (await getAll('measurements')).sort((a, b) => a.ts.localeCompare(b.ts));
      return toCSV(['Fecha', 'Hora', 'pH', 'Cloro libre (ppm)', 'Cloro combinado (ppm)', 'Alcalinidad (ppm)', 'Dureza cálcica (ppm)', 'Ácido cianúrico (ppm)', 'Temperatura (°C)', 'TDS (ppm)', 'EC (µS/cm)', 'Presión del filtro', 'Nivel', 'Transparencia', 'Algas', 'Sedimentos', 'Olor', 'Observaciones'],
        rows.map(m => [fmtDate(keyOfISO(m.ts)), hmOfISO(m.ts), num(m.ph), num(m.cl), num(m.cc), num(m.alk), num(m.ch), num(m.cya), num(m.temp), num(m.tds), num(m.ec), num(m.pressure), m.level, m.clarity, m.algae, m.sediment, m.odor, m.notes]));
    }
  },
  tareas: {
    label: 'Tareas registradas',
    async build() {
      const rows = (await getAll('taskLog')).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
      const ST = { realizada: 'Realizada', pendiente: 'Pendiente', pospuesta: 'Pospuesta', no_necesaria: 'No necesaria' };
      return toCSV(['Fecha', 'Hora programada', 'Tarea', 'Estado', 'Motivo u observación', 'Registrado el'],
        rows.map(t => [fmtDate(t.date), t.time || '', t.title, ST[t.status] || t.status, t.reason || '', fmtDateTime(t.updatedAt)]));
    }
  },
  aplicaciones: {
    label: 'Productos aplicados',
    async build() {
      const rows = (await getAll('applications')).sort((a, b) => a.ts.localeCompare(b.ts));
      return toCSV(['Fecha', 'Hora', 'Producto', 'Cantidad', 'Unidad', 'Motivo', 'Descontado del inventario', 'Observaciones'],
        rows.map(a => [fmtDate(keyOfISO(a.ts)), hmOfISO(a.ts), a.productName, num(a.qty), a.unit, a.reason || '', a.productId ? 'Sí' : 'No', a.notes || '']));
    }
  },
  inventario: {
    label: 'Inventario',
    async build() {
      const rows = await getAll('products');
      return toCSV(['Nombre', 'Marca', 'Tipo', 'Concentración', 'Presentación', 'Cantidad disponible', 'Unidad', 'Mínimo', 'Fecha de compra', 'Vencimiento', 'Precio', 'Lugar de compra', 'Enlace'],
        rows.map(p => [p.name, p.brand, p.typeLabel || p.type, p.concentration, p.presentation, num(p.qty), p.unit, num(p.minQty), fmtDate(p.buyDate), fmtDate(p.expiry), num(p.price), p.place, p.link]));
    }
  },
  compras: {
    label: 'Lista de compras',
    async build() {
      const rows = await getAll('shopping');
      const ST = { pendiente: 'Pendiente', comprado: 'Comprado', instaladores: 'Incluido por los instaladores', no_necesario: 'No necesario' };
      return toCSV(['Producto', 'Categoría', 'Prioridad', 'Cantidad', 'Precio estimado', 'Precio pagado', 'Estado', 'Lugar', 'Enlace', 'Nota'],
        rows.map(s => [s.name, s.category, s.priority, num(s.qty), num(s.priceEst), num(s.pricePaid), ST[s.status] || s.status, s.place, s.link, s.note]));
    }
  },
  gastos: {
    label: 'Gastos',
    async build() {
      const rows = (await getAll('expenses')).sort((a, b) => a.date.localeCompare(b.date));
      return toCSV(['Fecha', 'Concepto', 'Categoría', 'Importe (ARS)', 'Observaciones'], rows.map(e => [fmtDate(e.date), e.concept, e.category, num(e.amount), e.notes || '']));
    }
  },
  agua: {
    label: 'Movimientos de agua',
    async build() {
      const rows = (await getAll('waterEvents')).sort((a, b) => a.date.localeCompare(b.date));
      return toCSV(['Fecha', 'Tipo', 'Litros estimados', 'Motivo', 'Observaciones'], rows.map(w => [fmtDate(w.date), w.typeLabel || w.type, num(w.liters), w.reason || '', w.notes || '']));
    }
  },
  incidentes: {
    label: 'Incidentes y diagnósticos',
    async build() {
      const rows = (await getAll('incidents')).sort((a, b) => a.date.localeCompare(b.date));
      return toCSV(['Fecha', 'Tipo', 'Título', 'Tratamiento realizado', 'Observaciones'], rows.map(i => [fmtDate(i.date), i.type, i.title, i.treatment || '', i.notes || '']));
    }
  },
  mantenimiento: {
    label: 'Mantenimiento de equipos',
    async build() {
      const eq = Object.fromEntries((await getAll('equipment')).map(e => [e.id, e.name]));
      const rows = (await getAll('maintenance')).sort((a, b) => a.date.localeCompare(b.date));
      return toCSV(['Fecha', 'Equipo', 'Tarea', 'Observaciones'], rows.map(m => [fmtDate(m.date), eq[m.equipmentId] || '', m.title, m.notes || '']));
    }
  }
};
