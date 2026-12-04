// Dünne Schicht über IndexedDB (ohne Bibliothek).
// Stores: trips, levels, spots, items – die drei letzten mit Index "tripId".
// Bilder liegen als { type, data: ArrayBuffer } direkt im Datensatz.

const DB_NAME = 'stowmate';
const DB_VERSION = 1;
const CHILD_STORES = ['levels', 'spots', 'items'];
const ALL_STORES = ['trips', ...CHILD_STORES];

let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('trips')) db.createObjectStore('trips', { keyPath: 'id' });
        for (const name of CHILD_STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' }).createIndex('tripId', 'tripId');
          }
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
  }
  return dbPromise;
}

// Safari schließt die Verbindung manchmal, wenn die App im Hintergrund war.
// Dann einmal neu öffnen und wiederholen.
async function run(fn) {
  try {
    return await fn(await openDB());
  } catch (e) {
    if (e && (e.name === 'InvalidStateError' || /connection|closing|closed/i.test(e.message || ''))) {
      dbPromise = null;
      return fn(await openDB());
    }
    throw e;
  }
}

const done = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaktion abgebrochen'));
  });

const result = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export const get = (store, id) => run((db) => result(db.transaction(store).objectStore(store).get(id)));

export const getAll = (store) => run((db) => result(db.transaction(store).objectStore(store).getAll()));

export const getAllByTrip = (store, tripId) =>
  run((db) => result(db.transaction(store).objectStore(store).index('tripId').getAll(tripId)));

export const countByTrip = (store, tripId) =>
  run((db) => result(db.transaction(store).objectStore(store).index('tripId').count(tripId)));

/** Mehrere Änderungen in einer Transaktion: { put: {store: [records]}, del: {store: [ids]} } */
export function write({ put = {}, del = {} }) {
  const stores = [...new Set([...Object.keys(put), ...Object.keys(del)])];
  if (!stores.length) return Promise.resolve();
  return run((db) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const [s, ids] of Object.entries(del)) for (const id of ids) tx.objectStore(s).delete(id);
    for (const [s, recs] of Object.entries(put)) for (const r of recs) tx.objectStore(s).put(r);
    return done(tx);
  });
}

/** Ruft fn(storeName, store) für jeden Kind-Store auf, nachdem die Datensätze des Törns gelöscht sind. */
function deleteChildren(tx, tripId, then) {
  let pending = CHILD_STORES.length;
  for (const name of CHILD_STORES) {
    const store = tx.objectStore(name);
    const req = store.index('tripId').getAllKeys(tripId);
    req.onsuccess = () => {
      for (const key of req.result) store.delete(key);
      if (--pending === 0 && then) then();
    };
  }
}

export function deleteTrip(tripId) {
  return run((db) => {
    const tx = db.transaction(ALL_STORES, 'readwrite');
    tx.objectStore('trips').delete(tripId);
    deleteChildren(tx, tripId);
    return done(tx);
  });
}

/** Ganzen Törn schreiben; mit replaceTripId wird der alte Törn vorher in derselben Transaktion gelöscht. */
export function saveWholeTrip({ trip, levels, spots, items }, replaceTripId = null) {
  return run((db) => {
    const tx = db.transaction(ALL_STORES, 'readwrite');
    const putAll = () => {
      tx.objectStore('trips').put(trip);
      for (const r of levels) tx.objectStore('levels').put(r);
      for (const r of spots) tx.objectStore('spots').put(r);
      for (const r of items) tx.objectStore('items').put(r);
    };
    if (replaceTripId) {
      tx.objectStore('trips').delete(replaceTripId);
      deleteChildren(tx, replaceTripId, putAll);
    } else {
      putAll();
    }
    return done(tx);
  });
}
