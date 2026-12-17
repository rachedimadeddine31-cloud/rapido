// Petites fonctions utiles partout.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Date locale au format AAAA-MM-JJ
export function dayKey(d = new Date()) {
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

export function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

// En Algérie, la semaine commence le samedi.
export function startOfWeek(d) {
  const x = startOfDay(d);
  const diff = (x.getDay() + 1) % 7; // samedi = 0
  x.setDate(x.getDate() - diff);
  return x;
}

export function startOfMonth(d) { const x = startOfDay(d); x.setDate(1); return x; }

// Valeur pour <input type="datetime-local">
export function toLocalInput(d) {
  const x = new Date(d);
  return dayKey(x) + 'T' + String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
}

export const ACTIVE = ['todo', 'noanswer', 'postponed'];
export const FINISHED = ['delivered', 'returned'];
export const STATUSES = ['todo', 'noanswer', 'postponed', 'delivered', 'returned'];

// Téléphone algérien -> format international pour WhatsApp (213…)
export function waNumber(phone) {
  let p = String(phone || '').replace(/\D/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('0')) p = '213' + p.slice(1);
  return p;
}

export function telHref(phone) { return 'tel:' + String(phone || '').replace(/[^\d+]/g, ''); }

export function prettyPhone(phone) {
  const p = String(phone || '').replace(/\D/g, '');
  if (p.length === 10) return p.replace(/(\d{4})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4');
  return phone || '';
}

export const COLORS = ['#EA580C', '#DC2626', '#2563EB', '#16A34A', '#9333EA', '#0891B2', '#CA8A04', '#DB2777', '#475569'];
