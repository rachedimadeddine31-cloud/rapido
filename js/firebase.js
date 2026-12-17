// Connexion à Firebase : comptes (téléphone + mot de passe) et stockage en ligne.
// Les fichiers de Firebase ne sont chargés QUE si firebase-config.js est rempli.
import { firebaseConfig } from './firebase-config.js';
import { createCloudStorage } from './storage-cloud.js';

const VERSION = '13.5.1';
const CDN = `https://www.gstatic.com/firebasejs/${VERSION}/`;

// Réservé aux tests automatiques (émulateurs Firebase sur l'ordinateur).
const test = window.__RAPIDO_FIREBASE__;
const config = (test && test.config) || firebaseConfig;

let A, F, auth, db;

export const cloudEnabled = () => !!config;

// Charge Firebase et renvoie l'utilisateur connecté (ou null).
export async function initFirebase() {
  const [appMod, authMod, fsMod] = await Promise.all([
    import(CDN + 'firebase-app.js'),
    import(CDN + 'firebase-auth.js'),
    import(CDN + 'firebase-firestore.js'),
  ]);
  A = authMod; F = fsMod;
  const app = appMod.initializeApp(config);
  auth = A.getAuth(app);
  let localCache;
  try { localCache = F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }); } catch {}
  db = F.initializeFirestore(app, { ignoreUndefinedProperties: true, ...(localCache ? { localCache } : {}) });
  if (test && test.emulators) {
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
  return new Promise((resolve) => {
    const stop = A.onAuthStateChanged(auth, (user) => { stop(); resolve(user); });
  });
}

export const cloudStorageFor = (uid) => createCloudStorage(F, db, uid);

// Firebase demande un e-mail : on fabrique une adresse à partir du numéro.
// 0555 12 34 56  ->  213555123456@rapido.app
export function normalizePhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('213')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d; // 9 chiffres pour un mobile algérien
}
export const isValidPhone = (phone) => /^[567]\d{8}$/.test(normalizePhone(phone));
const phoneToEmail = (phone) => '213' + normalizePhone(phone) + '@rapido.app';
export const userPhone = (user) => '0' + String(user?.email || '').split('@')[0].slice(3);

export async function signUp(phone, password, name) {
  const cred = await A.createUserWithEmailAndPassword(auth, phoneToEmail(phone), password);
  if (name) await A.updateProfile(cred.user, { displayName: name });
  return cred.user;
}

export const signIn = (phone, password) => A.signInWithEmailAndPassword(auth, phoneToEmail(phone), password).then((c) => c.user);
export const signOut = () => A.signOut(auth);
export const currentUser = () => (auth ? auth.currentUser : null);

// Message d'erreur simple selon le code Firebase
export function authErrorKey(err) {
  const code = (err && err.code) || '';
  if (code.includes('email-already-in-use')) return 'auth.errExists';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found') || code.includes('invalid-email')) return 'auth.errWrong';
  if (code.includes('weak-password')) return 'auth.errWeak';
  if (code.includes('too-many-requests')) return 'auth.errTooMany';
  if (code.includes('network')) return 'auth.errNetwork';
  return 'auth.errOther';
}
