// Données d'exemple (pour tester). Effaçables dans Réglages > Tout effacer.
import { dayKey, addDays } from './utils.js';

// Catégories de frais par défaut (le livreur peut les renommer / supprimer)
export function defaultCategories() {
  const now = Date.now();
  return [
    { id: 'cat_fuel', key: 'fuel', icon: '⛽' },
    { id: 'cat_phone', key: 'phone', icon: '📱' },
    { id: 'cat_food', key: 'food', icon: '🍽️' },
    { id: 'cat_repair', key: 'repair', icon: '🔧' },
  ].map((c, i) => ({ ...c, createdAt: new Date(now + i).toISOString() }));
}

// Générateur pseudo-aléatoire : toujours les mêmes exemples
function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

const NAMES = ['Karim Benali', 'Amina Hadj', 'Yacine Boudiaf', 'Sara Meziane', 'Mohamed Larbi', 'Nadia Cherif',
  'Riad Khelifi', 'Lina Bouzid', 'Samir Taleb', 'Imane Saadi', 'Walid Mansouri', 'Fatima Zerrouki',
  'Bilal Ait Ali', 'Meriem Djebbar', 'Hichem Rahmani', 'Asma Belkacem', 'Sofiane Guerfi', 'Rania Ouali'];
const COMMUNES = ['Bir El Djir', 'Es Sénia', 'Hai Es Salam', 'Canastel', 'Aïn El Turck', 'Sidi Chami',
  'Hassi Bounif', 'Gdyel', 'Arzew', 'Mers El Kébir', 'Oran centre', 'USTO'];
const STREETS = ['Cité 1200 logements, bât. 12', 'Boulevard de la Soummam', 'Cité AADL, bloc C', 'Lotissement Les Palmiers',
  'Près de la mosquée', 'Cité 5 Juillet', 'Rue Larbi Ben M’hidi', 'En face de la pharmacie'];

export function buildDemoData() {
  const r = rng(7);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const phone = () => pick(['05', '06', '07']) + String(Math.floor(r() * 1e8)).padStart(8, '0');
  const now = new Date();
  const iso = (d) => new Date(d).toISOString();
  const at = (day, h, m = 0) => { const x = new Date(day); x.setHours(h, m, 0, 0); return x; };

  const companies = [
    { id: 'demo_yal', name: 'Yalidine', color: '#DC2626', feeDelivered: 250, feeReturn: 100 },
    { id: 'demo_zr', name: 'ZR Express', color: '#2563EB', feeDelivered: 300, feeReturn: 150 },
    { id: 'demo_noest', name: 'Noest', color: '#16A34A', feeDelivered: 200, feeReturn: 0 },
  ].map((c, i) => ({ ...c, demo: true, createdAt: iso(addDays(now, -40 + i)), updatedAt: iso(now) }));

  const parcels = [];
  let n = 1;
  const make = (day, extra = {}, communeIndex) => {
    const c = pick(companies);
    const created = at(day, 8, 30);
    parcels.push({
      id: 'demo_p' + n++,
      demo: true,
      companyId: c.id,
      tracking: c.name.replace(/\s/g, '').slice(0, 3).toUpperCase() + String(100000 + Math.floor(r() * 899999)),
      clientName: pick(NAMES),
      phone: phone(),
      phone2: r() < 0.2 ? phone() : '',
      wilaya: 'Oran',
      commune: communeIndex != null ? COMMUNES[communeIndex] : pick(COMMUNES),
      address: pick(STREETS),
      amount: Math.round((1500 + r() * 8000) / 50) * 50,
      gain: c.feeDelivered,
      gainReturn: c.feeReturn,
      note: '',
      status: 'todo',
      noAnswerCount: 0,
      date: dayKey(day),
      postponedTo: null,
      postponedAt: null,
      reminderAt: null,
      reminderDone: false,
      finishedAt: null,
      createdAt: iso(created),
      updatedAt: iso(created),
      ...extra,
    });
  };

  // ---- 12 colis du jour, statuts variés ----
  for (let i = 0; i < 12; i++) make(now, {}, i);
  const today = parcels.slice(0, 12);
  const remind = at(now, Math.min(now.getHours() + 2, 21));
  today[0].note = 'Appeler après 14h, il travaille le matin.';
  today[0].reminderAt = iso(remind);
  today[1].status = 'noanswer'; today[1].noAnswerCount = 2;
  today[2].status = 'noanswer'; today[2].noAnswerCount = 1; today[2].note = 'Sonner au 3e étage, porte gauche.';
  today[3].status = 'postponed'; today[3].postponedAt = iso(addDays(now, -1)); today[3].note = 'Reporté d’hier à sa demande.';
  for (const i of [5, 6, 7]) { today[i].status = 'delivered'; today[i].finishedAt = iso(at(now, 9 + i - 5, 20)); }
  today[8].status = 'returned'; today[8].noAnswerCount = 3; today[8].finishedAt = iso(at(now, 10, 5));
  // Un colis reporté à demain (n'apparaît pas aujourd'hui)
  make(addDays(now, 1), { status: 'postponed', postponedTo: dayKey(addDays(now, 1)), postponedAt: iso(now), note: 'Client absent, demain matin.' });

  // ---- Un petit historique sur les 10 derniers jours ----
  for (let d = 1; d <= 10; d++) {
    const day = addDays(now, -d);
    if (day.getDay() === 5) continue; // vendredi
    const count = 5 + Math.floor(r() * 6);
    for (let i = 0; i < count; i++) {
      const ret = r() < 0.15;
      make(day, { status: ret ? 'returned' : 'delivered', finishedAt: iso(at(day, 9 + Math.floor(r() * 8), Math.floor(r() * 60))), noAnswerCount: ret ? 3 : 0 });
    }
  }

  // ---- Quelques frais (essence, repas) ----
  const expenses = [];
  for (let d = 0; d <= 10; d++) {
    const day = addDays(now, -d);
    if (day.getDay() === 5) continue;
    expenses.push({ id: 'demo_e' + d + 'a', demo: true, categoryId: 'cat_fuel', amount: 600 + Math.floor(r() * 4) * 100, date: dayKey(day), note: '', createdAt: iso(at(day, 8)) });
    if (r() < 0.7) expenses.push({ id: 'demo_e' + d + 'b', demo: true, categoryId: 'cat_food', amount: 300 + Math.floor(r() * 4) * 50, date: dayKey(day), note: '', createdAt: iso(at(day, 13)) });
  }
  expenses.push({ id: 'demo_e_tel', demo: true, categoryId: 'cat_phone', amount: 1000, date: dayKey(addDays(now, -4)), note: 'Recharge', createdAt: iso(addDays(now, -4)) });

  return { companies, parcels, expenses };
}
