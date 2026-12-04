// Almacenamiento local con IndexedDB. Todo queda en el dispositivo.
// Versionado: DB_VERSION sube cuando cambia la estructura; las migraciones nunca borran datos.

export const DB_NAME = 'romipool';
export const DB_VERSION = 1;
export const DATA_SCHEMA = 1; // versión del formato de datos (para copias de seguridad)

export const STORES = {
  meta: { keyPath: 'key' },
  settings: { keyPath: 'key' },
  routines: { keyPath: 'id' },
  taskLog: { keyPath: 'id', indexes: ['date'] },
  oneoffs: { keyPath: 'id', indexes: ['date'] },
  measurements: { keyPath: 'id', indexes: ['ts'] },
  applications: { keyPath: 'id', indexes: ['ts'] },
  products: { keyPath: 'id' },
  stockMoves: { keyPath: 'id', indexes: ['productId'] },
  shopping: { keyPath: 'id' },
  expenses: { keyPath: 'id', indexes: ['date'] },
  equipment: { keyPath: 'id' },
  maintenance: { keyPath: 'id', indexes: ['equipmentId'] },
  waterEvents: { keyPath: 'id', indexes: ['date'] },
  incidents: { keyPath: 'id', indexes: ['date'] },
  photos: { keyPath: 'id' },
  extraTemplates: { keyPath: 'id' },
  snapshots: { keyPath: 'id' }
};

// Tiendas que forman parte de una copia de seguridad (snapshots queda afuera).
export const BACKUP_STORES = Object.keys(STORES).filter(s => s !== 'snapshots');

let dbPromise = null;

/** Migraciones de estructura. Cada paso solo agrega; nunca elimina tiendas con datos. */
function upgrade(db, oldVersion, tx) {
  for (const [name, def] of Object.entries(STORES)) {
    let store;
    if (!db.objectStoreNames.contains(name)) {
      store = db.createObjectStore(name, { keyPath: def.keyPath });
    } else {
      store = tx.objectStore(name);
    }
    for (const idx of def.indexes || []) {
      if (!store.indexNames.contains(idx)) store.createIndex(idx, idx, { unique: false });
    }
  }
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) { reject(new Error('Este navegador no permite guardar datos locales (IndexedDB no disponible).')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion, req.transaction);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(new Error('No se pudo abrir la base de datos local: ' + (req.error?.message || 'error desconocido')));
    req.onblocked = () => reject(new Error('La base de datos está bloqueada por otra pestaña de RomiPool. Cerrala y volvé a intentar.'));
  });
  return dbPromise;
}

function wrap(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

export async function getAll(store) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).getAll());
}
export async function get(store, key) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).get(key));
}
export async function put(store, value) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  return new Promise((res, rej) => { tx.oncomplete = () => res(value); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Operación cancelada')); });
}
export async function putMany(store, values) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  return new Promise((res, rej) => { tx.oncomplete = () => res(values.length); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Operación cancelada')); });
}
export async function del(store, key) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
export async function byIndexRange(store, index, lower, upper) {
  const db = await openDB();
  const range = IDBKeyRange.bound(lower, upper);
  return wrap(db.transaction(store).objectStore(store).index(index).getAll(range));
}

/** Reemplaza el contenido de varias tiendas en una sola transacción (todo o nada). */
export async function replaceAll(data) {
  const db = await openDB();
  const names = BACKUP_STORES;
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) {
    const os = tx.objectStore(n);
    os.clear();
    for (const v of data[n] || []) os.put(v);
  }
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('La importación se canceló y no se modificó nada.')); });
}

export async function dumpAll() {
  const out = {};
  for (const n of BACKUP_STORES) out[n] = await getAll(n);
  return out;
}

export async function getMeta(key, def = null) {
  const r = await get('meta', key);
  return r ? r.value : def;
}
export async function setMeta(key, value) { return put('meta', { key, value }); }
