// État de l'application en mémoire + actions.
// Les écrans lisent `state` et appellent les actions ci-dessous.
// Les actions passent toujours par storage.js pour enregistrer.
import * as storage from './storage.js';
import { buildDemoData, defaultCategories } from './seed.js';

export const state = {
  companies: [],
  parcels: [],
  expenses: [],
  categories: [],
  settings: null,
  firstLaunch: false,
};

export const DEFAULT_SETTINGS = {
  lang: 'fr',
  theme: 'auto', // 'light' | 'dark' | 'auto'
  waTemplateFr: 'Bonjour {client}, je suis le livreur de votre colis {societe}. Montant : {montant} DA. Vous êtes disponible aujourd’hui ?',
  waTemplateAr: 'السلام عليكم {client}، أنا موزع الطرد تاعك من {societe}. المبلغ: {montant} دج. واش راك متوفر اليوم؟',
  missedCallsBeforeReturn: 3,
  ui: { sortCommune: false, groupCompany: false },
};

const listeners = new Set();
export const subscribe = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

const byCreated = (a, b) => (a.createdAt || '').localeCompare(b.createdAt || '');

export async function init() {
  const saved = await storage.getSettings();
  state.firstLaunch = !saved;
  state.settings = { ...DEFAULT_SETTINGS, ...(saved || {}), ui: { ...DEFAULT_SETTINGS.ui, ...(saved?.ui || {}) } };
  if (!saved) {
    await storage.saveSettings(state.settings);
    await storage.saveCategories(defaultCategories());
  }
  await reload();
}

export async function reload() {
  const [companies, parcels, expenses, categories] = await Promise.all([
    storage.getCompanies(), storage.getParcels(), storage.getExpenses(), storage.getCategories(),
  ]);
  state.companies = companies.sort(byCreated);
  state.parcels = parcels;
  state.expenses = expenses;
  state.categories = categories.sort(byCreated);
  emit();
}

function replace(list, item) {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);
}

// ----- Colis -----
export const parcelById = (id) => state.parcels.find((p) => p.id === id);
export async function saveParcel(p) { const item = await storage.saveParcel(p); replace(state.parcels, item); emit(); return item; }
export async function updateParcel(id, patch) { return saveParcel({ ...parcelById(id), ...patch }); }
export async function deleteParcel(id) { await storage.deleteParcel(id); state.parcels = state.parcels.filter((p) => p.id !== id); emit(); }

// ----- Sociétés -----
export const companyById = (id) => state.companies.find((c) => c.id === id);
export async function saveCompany(c) { const item = await storage.saveCompany(c); replace(state.companies, item); emit(); return item; }
export async function deleteCompany(id) { await storage.deleteCompany(id); state.companies = state.companies.filter((c) => c.id !== id); emit(); }

// ----- Frais -----
export async function saveExpense(e) { const item = await storage.saveExpense(e); replace(state.expenses, item); emit(); return item; }
export async function deleteExpense(id) { await storage.deleteExpense(id); state.expenses = state.expenses.filter((e) => e.id !== id); emit(); }

// ----- Catégories -----
export const categoryById = (id) => state.categories.find((c) => c.id === id);
export async function saveCategory(c) { const item = await storage.saveCategory(c); replace(state.categories, item); emit(); return item; }
export async function deleteCategory(id) { await storage.deleteCategory(id); state.categories = state.categories.filter((c) => c.id !== id); emit(); }

// ----- Réglages -----
export async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await storage.saveSettings(state.settings);
  emit();
}

// ----- Exemples / effacement -----
export async function loadDemo() {
  const demo = buildDemoData();
  await storage.saveCompanies(demo.companies);
  await storage.saveParcels(demo.parcels);
  await storage.saveExpenses(demo.expenses);
  state.firstLaunch = false;
  await reload();
}

// Copie les données gardées dans le téléphone vers le compte en ligne
export async function localHasData() {
  const [c, p] = await Promise.all([storage.local.getCompanies(), storage.local.getParcels()]);
  return c.length + p.length > 0;
}
export async function copyLocalToCloud() {
  const L = storage.local;
  const [companies, parcels, expenses, categories] = await Promise.all([L.getCompanies(), L.getParcels(), L.getExpenses(), L.getCategories()]);
  await storage.saveCompanies(companies);
  await storage.saveParcels(parcels);
  await storage.saveExpenses(expenses);
  if (categories.length) await storage.saveCategories(categories);
  state.firstLaunch = false;
  await reload();
}

export async function wipeAll() {
  await storage.clearAll();
  await storage.saveCategories(defaultCategories());
  await storage.saveSettings(state.settings);
  state.firstLaunch = false;
  await reload();
}
