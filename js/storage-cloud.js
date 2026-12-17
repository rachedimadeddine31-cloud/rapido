// ============================================================
//  storage-cloud.js — stockage EN LIGNE avec Firebase (Firestore)
// ============================================================
// Mêmes fonctions que storage-local.js. Chaque livreur a ses données dans
// users/{son identifiant}/... et ne peut voir que les siennes (firestore.rules).
//
// Hors connexion : Firestore garde une copie dans le téléphone. Les
// modifications sont enregistrées tout de suite sur le téléphone et envoyées
// en ligne dès que le réseau revient. C'est pour ça qu'on n'attend pas la
// réponse du serveur avant de continuer.
import { newId } from './storage-local.js';

const STORES = ['companies', 'parcels', 'expenses', 'categories', 'settings'];

export function createCloudStorage(F, db, uid) {
  const col = (s) => F.collection(db, 'users', uid, s);
  const ref = (s, id) => F.doc(db, 'users', uid, s, id);
  const clean = (o) => JSON.parse(JSON.stringify(o)); // enlève les valeurs vides
  const later = (promise) => { promise.catch((e) => console.warn('Rapido sync :', e)); };
  const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

  // Lecture : on demande au serveur ; si le réseau est lent ou absent,
  // on prend la copie du téléphone (si elle existe).
  async function all(s) {
    const server = F.getDocs(col(s));
    try {
      const snap = await Promise.race([server, timeout(6000)]);
      return snap.docs.map((d) => d.data());
    } catch {
      try {
        const snap = await F.getDocsFromCache(col(s));
        if (!snap.empty) return snap.docs.map((d) => d.data());
      } catch {}
      return (await server).docs.map((d) => d.data());
    }
  }

  async function one(s, id) {
    const server = F.getDoc(ref(s, id));
    let snap;
    try { snap = await Promise.race([server, timeout(6000)]); }
    catch {
      try { snap = await F.getDocFromCache(ref(s, id)); } catch { snap = await server; }
    }
    return snap.exists() ? snap.data() : null;
  }

  function save(s, obj) {
    const now = new Date().toISOString();
    const item = { ...obj, id: obj.id || newId(), createdAt: obj.createdAt || now, updatedAt: now };
    later(F.setDoc(ref(s, item.id), clean(item)));
    return Promise.resolve(item);
  }

  function putMany(s, arr) {
    for (let i = 0; i < arr.length; i += 400) {
      const batch = F.writeBatch(db);
      arr.slice(i, i + 400).forEach((o) => batch.set(ref(s, o.id), clean(o)));
      later(batch.commit());
    }
    return Promise.resolve();
  }

  function del(s, id) {
    later(F.deleteDoc(ref(s, id)));
    return Promise.resolve();
  }

  async function clearAll() {
    for (const s of STORES) {
      const docs = await all(s);
      for (let i = 0; i < docs.length; i += 400) {
        const batch = F.writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(ref(s, d.id)));
        later(batch.commit());
      }
    }
  }

  return {
    newId,
    getParcels: () => all('parcels'),
    saveParcel: (p) => save('parcels', p),
    saveParcels: (arr) => putMany('parcels', arr),
    deleteParcel: (id) => del('parcels', id),

    getCompanies: () => all('companies'),
    saveCompany: (c) => save('companies', c),
    saveCompanies: (arr) => putMany('companies', arr),
    deleteCompany: (id) => del('companies', id),

    getExpenses: () => all('expenses'),
    saveExpense: (e) => save('expenses', e),
    saveExpenses: (arr) => putMany('expenses', arr),
    deleteExpense: (id) => del('expenses', id),

    getCategories: () => all('categories'),
    saveCategory: (c) => save('categories', c),
    saveCategories: (arr) => putMany('categories', arr),
    deleteCategory: (id) => del('categories', id),

    getSettings: () => one('settings', 'main'),
    saveSettings: (st) => { later(F.setDoc(ref('settings', 'main'), clean({ ...st, id: 'main' }))); return Promise.resolve(); },

    clearAll,
  };
}
