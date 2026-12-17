// ============================================================
//  storage.js — TOUT l'accès aux données passe par ici.
// ============================================================
// Deux façons de garder les données, avec exactement les mêmes fonctions :
//  - storage-local.js : dans le téléphone (IndexedDB) — mode sans compte
//  - storage-cloud.js : en ligne avec Firebase (Firestore) — mode avec compte
// Le reste de l'application ne sait pas lequel est utilisé.
import * as local from './storage-local.js';

let impl = local;
export const useBackend = (backend) => { impl = backend; };
export const isCloud = () => impl !== local;
export { local };

export const newId = () => local.newId();

export const getParcels = () => impl.getParcels();
export const saveParcel = (p) => impl.saveParcel(p);
export const saveParcels = (arr) => impl.saveParcels(arr);
export const deleteParcel = (id) => impl.deleteParcel(id);

export const getCompanies = () => impl.getCompanies();
export const saveCompany = (c) => impl.saveCompany(c);
export const saveCompanies = (arr) => impl.saveCompanies(arr);
export const deleteCompany = (id) => impl.deleteCompany(id);

export const getExpenses = () => impl.getExpenses();
export const saveExpense = (e) => impl.saveExpense(e);
export const saveExpenses = (arr) => impl.saveExpenses(arr);
export const deleteExpense = (id) => impl.deleteExpense(id);

export const getCategories = () => impl.getCategories();
export const saveCategory = (c) => impl.saveCategory(c);
export const saveCategories = (arr) => impl.saveCategories(arr);
export const deleteCategory = (id) => impl.deleteCategory(id);

export const getSettings = () => impl.getSettings();
export const saveSettings = (s) => impl.saveSettings(s);

export const clearAll = () => impl.clearAll();
