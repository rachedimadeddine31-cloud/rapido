// ============================================================
//  storage.js — TOUT l'accès aux données est ici, et seulement ici.
// ============================================================
// Aujourd'hui : les données sont gardées dans le téléphone (IndexedDB).
// Phase 2 : on remplacera CE fichier par une version Firebase qui garde
// exactement les mêmes fonctions (mêmes noms, mêmes paramètres, mêmes
// résultats). Le reste de l'application n'aura pas besoin de changer.
//
// Toutes les fonctions sont "async" (elles renvoient une promesse),
// comme le seront celles de Firebase.

const DB_NAME = 'rapido';
const DB_VERSION = 1;
const STORES = ['companies', 'parcels', 'expenses', 'categories', 'settings'];

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

// Secours : si le navigateur refuse IndexedDB (navigation privée, aperçu
// intégré…), les données sont gardées en mémoire le temps de la visite.
const memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
const memStore = (name) => {
  const m = memory[name];
  const req = (result) => ({ result });
  return {
    getAll: () => req([...m.values()].map((v) => structuredClone(v))),
    get: (id) => req(m.has(id) ? structuredClone(m.get(id)) : undefined),
    put: (o) => { m.set(o.id, structuredClone(o)); return req(o.id); },
    delete: (id) => { m.delete(id); return req(undefined); },
    clear: () => { m.clear(); return req(undefined); },
  };
};
let useMemory = (() => { try { return typeof indexedDB === 'undefined' || !indexedDB; } catch { return true; } })();
export const isPersistent = () => !useMemory;

async function run(store, mode, fn) {
  if (!useMemory) {
    try { await openDb(); } catch { useMemory = true; }
  }
  if (useMemory) return fn(memStore(store))?.result;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const all = (store) => run(store, 'readonly', (s) => s.getAll());
const one = (store, id) => run(store, 'readonly', (s) => s.get(id));
const del = (store, id) => run(store, 'readwrite', (s) => s.delete(id));
const putMany = (store, arr) => run(store, 'readwrite', (s) => { arr.forEach((o) => s.put(o)); return null; });

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Ajoute id / dates de création et de modification, puis enregistre.
async function save(store, obj) {
  const now = new Date().toISOString();
  const item = { ...obj, id: obj.id || newId(), createdAt: obj.createdAt || now, updatedAt: now };
  await run(store, 'readwrite', (s) => s.put(item));
  return item;
}

// ---------- Colis ----------
export const getParcels = () => all('parcels');
export const getParcel = (id) => one('parcels', id);
export const saveParcel = (p) => save('parcels', p);
export const saveParcels = (arr) => putMany('parcels', arr);
export const deleteParcel = (id) => del('parcels', id);

// ---------- Sociétés ----------
export const getCompanies = () => all('companies');
export const saveCompany = (c) => save('companies', c);
export const saveCompanies = (arr) => putMany('companies', arr);
export const deleteCompany = (id) => del('companies', id);

// ---------- Frais ----------
export const getExpenses = () => all('expenses');
export const saveExpense = (e) => save('expenses', e);
export const saveExpenses = (arr) => putMany('expenses', arr);
export const deleteExpense = (id) => del('expenses', id);

// ---------- Catégories de frais ----------
export const getCategories = () => all('categories');
export const saveCategory = (c) => save('categories', c);
export const saveCategories = (arr) => putMany('categories', arr);
export const deleteCategory = (id) => del('categories', id);

// ---------- Réglages ----------
// Renvoie null si l'application n'a jamais été ouverte sur ce téléphone.
export const getSettings = () => one('settings', 'main').then((s) => s || null);
export const saveSettings = (s) => run('settings', 'readwrite', (st) => st.put({ ...s, id: 'main' }));

// ---------- Tout effacer ----------
export async function clearAll() {
  for (const s of STORES) await run(s, 'readwrite', (st) => st.clear());
}
