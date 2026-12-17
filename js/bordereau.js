// Lecture d'un bordereau : à partir du texte lu sur la photo, on retrouve
// le nom du client, ses numéros, le montant, la wilaya, la commune, l'adresse,
// le numéro de suivi et la société. Fonctions pures (sans écran) : faciles à tester.

const WILAYAS = [
  ['Adrar', 'أدرار'], ['Chlef', 'الشلف'], ['Laghouat', 'الأغواط'], ['Oum El Bouaghi', 'أم البواقي'], ['Batna', 'باتنة'],
  ['Béjaïa', 'بجاية'], ['Biskra', 'بسكرة'], ['Béchar', 'بشار'], ['Blida', 'البليدة'], ['Bouira', 'البويرة'],
  ['Tamanrasset', 'تمنراست'], ['Tébessa', 'تبسة'], ['Tlemcen', 'تلمسان'], ['Tiaret', 'تيارت'], ['Tizi Ouzou', 'تيزي وزو'],
  ['Alger', 'الجزائر'], ['Djelfa', 'الجلفة'], ['Jijel', 'جيجل'], ['Sétif', 'سطيف'], ['Saïda', 'سعيدة'],
  ['Skikda', 'سكيكدة'], ['Sidi Bel Abbès', 'سيدي بلعباس'], ['Annaba', 'عنابة'], ['Guelma', 'قالمة'], ['Constantine', 'قسنطينة'],
  ['Médéa', 'المدية'], ['Mostaganem', 'مستغانم'], ["M'Sila", 'المسيلة'], ['Mascara', 'معسكر'], ['Ouargla', 'ورقلة'],
  ['Oran', 'وهران'], ['El Bayadh', 'البيض'], ['Illizi', 'إليزي'], ['Bordj Bou Arréridj', 'برج بوعريريج'], ['Boumerdès', 'بومرداس'],
  ['El Tarf', 'الطارف'], ['Tindouf', 'تندوف'], ['Tissemsilt', 'تيسمسيلت'], ['El Oued', 'الوادي'], ['Khenchela', 'خنشلة'],
  ['Souk Ahras', 'سوق أهراس'], ['Tipaza', 'تيبازة'], ['Mila', 'ميلة'], ['Aïn Defla', 'عين الدفلى'], ['Naâma', 'النعامة'],
  ['Aïn Témouchent', 'عين تموشنت'], ['Ghardaïa', 'غرداية'], ['Relizane', 'غليزان'], ['Timimoun', 'تيميمون'], ['Bordj Badji Mokhtar', 'برج باجي مختار'],
  ['Ouled Djellal', 'أولاد جلال'], ['Béni Abbès', 'بني عباس'], ['In Salah', 'عين صالح'], ['In Guezzam', 'عين قزام'], ['Touggourt', 'تقرت'],
  ['Djanet', 'جانت'], ["El M'Ghair", 'المغير'], ['El Meniaa', 'المنيعة'],
];

// Noms des sociétés connues écrits en arabe
const AR_NAMES = {
  yalidine: ['ياليدين', 'يالدين'], zr: ['زد ار', 'زد آر', 'زر اكسبرس'], noest: ['نوست', 'نواست', 'نويست'],
  ecotrack: ['ايكوتراك', 'إيكوتراك'], maystro: ['مايسترو', 'مايسترو'], guepex: ['غيبكس', 'قيبكس'],
  procolis: ['بروكوليس'], anderson: ['أندرسون', 'اندرسون'], worldexpress: ['وورلد اكسبرس'],
};

// minuscules, sans accents, apostrophes et tirets → espace
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’'`´\-_]/g, ' ').replace(/\s+/g, ' ').trim();

const KEY = {
  sender: /(exp[eé]diteur|vendeur|boutique|magasin|store|shop|sender|المرسل(?! إليه)|البائع)/i,
  recipient: /(destinataire|client|recipient|consignee|المرسل إليه|المستلم|الزبون)/i,
  name: /(nom(?: et pr[eé]nom| complet)?|pr[eé]nom|client|destinataire|الاسم|الإسم|اللقب|الزبون|المستلم|المرسل إليه)\s*[:：]?/i,
  phone: /(t[eé]l[eé]?phone|t[eé]l|tel|mobile|portable|num[eé]ro|n°\s*t[eé]l|الهاتف|رقم الهاتف|الجوال)/i,
  amount: /(montant|prix|total|cod|[aà] payer|[aà] encaisser|contre remboursement|المبلغ|السعر|المجموع|الثمن)/i,
  wilaya: /(wilaya|willaya|ولاية|الولاية)/i,
  commune: /(commune|ville|localit[eé]|daira|البلدية|بلدية|المدينة|الدائرة)/i,
  address: /(adresse|address|lieu de livraison|العنوان)/i,
  tracking: /(tracking|suivi|n°\s*(?:de\s*)?(?:colis|envoi|commande|suivi)|code|r[eé]f[eé]rence|ref\.?|رقم التتبع|رمز)/i,
};
// mots entiers seulement (« nom » ne doit pas trouver « nombre »)
for (const k of Object.keys(KEY)) KEY[k] = new RegExp(`(?<![a-zà-ÿ])(?:${KEY[k].source})(?![a-zà-ÿ])`, 'i');

// Valeur écrite après « Mot-clé : »
function afterKey(line, re) {
  const m = line.match(re);
  if (!m) return '';
  return line.slice(m.index + m[0].length).replace(/^[\s:：\-–=.]+/, '').trim();
}

function cleanPhone(raw) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00213')) d = d.slice(5);
  else if (d.startsWith('213')) d = d.slice(3);
  if (d.length === 9 && /^[567]/.test(d)) d = '0' + d;
  return /^0[567]\d{8}$/.test(d) ? d : '';
}

function findPhones(text) {
  const out = [];
  const re = /(?:\+|00)?(?:213[\s.\-]*)?0?[\s.\-]*[567](?:[\s.\-]*\d){8}/g;
  let m;
  while ((m = re.exec(text))) {
    const p = cleanPhone(m[0]);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

function parseAmount(s) {
  // « 3 200,00 », « 3.200 », « 3200 DA »
  const m = String(s).replace(/(\d)[\s.\u00a0\u202f](?=\d{3}\b)/g, '$1').match(/\d{2,7}(?:[.,]\d{1,2})?/g);
  if (!m) return 0;
  const vals = m.map((x) => Math.round(parseFloat(x.replace(',', '.')))).filter((v) => v >= 50 && v <= 1000000);
  return vals.length ? Math.max(...vals) : 0;
}

function findWilaya(text) {
  const n = norm(text);
  for (const [fr, ar] of [...WILAYAS].sort((a, b) => b[0].length - a[0].length)) {
    if (new RegExp(`(^|[^a-z])${norm(fr)}([^a-z]|$)`).test(n)) return fr;
    if (text.includes(ar)) return fr;
  }
  return '';
}

const looksLikeName = (s) => s && s.length >= 3 && s.length <= 60 && !/\d{3}/.test(s) && /[a-zA-Z\u0600-\u06FF]{2}/.test(s);

export function parseBordereau(text, companies = []) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const res = {};

  // Partie « destinataire » et partie « expéditeur » du bordereau
  let section = '';
  const recipientLines = [];
  const senderLines = [];
  lines.forEach((l) => {
    if (KEY.recipient.test(l) && !KEY.sender.test(l)) section = 'r';
    else if (KEY.sender.test(l)) section = 's';
    (section === 's' ? senderLines : recipientLines).push(l);
  });
  const hasRecipient = lines.some((l) => KEY.recipient.test(l));
  const main = hasRecipient ? recipientLines : lines;
  const mainText = main.join('\n');

  // Téléphones : d'abord ceux du destinataire
  const senderPhones = findPhones(senderLines.join('\n'));
  let phones = findPhones(mainText).filter((p) => !(hasRecipient && senderPhones.includes(p)));
  if (!phones.length) phones = findPhones(lines.join('\n'));
  if (phones[0]) res.phone = phones[0];
  if (phones[1]) res.phone2 = phones[1];

  // Nom du client
  for (let i = 0; i < main.length && !res.clientName; i++) {
    const l = main[i];
    if (!KEY.name.test(l)) continue;
    let v = afterKey(l, KEY.name).replace(KEY.recipient, '').replace(/^[\s:：\-–]+/, '').trim();
    if (!v && main[i + 1] && !Object.values(KEY).some((re) => re.test(main[i + 1]))) v = main[i + 1];
    v = v.replace(/\s*(t[eé]l|tel|0[567]\d).*$/i, '').trim();
    if (looksLikeName(v)) res.clientName = v;
  }

  // Montant
  for (const l of lines) {
    if (KEY.amount.test(l)) {
      const v = parseAmount(afterKey(l, KEY.amount) || l);
      if (v) { res.amount = v; break; }
    }
  }
  if (!res.amount) {
    const m = lines.join(' ').match(/(\d[\d\s.,]{1,10})\s*(?:da|dzd|دج|د\.ج)\b/i);
    if (m) res.amount = parseAmount(m[1]) || undefined;
  }

  // Wilaya, commune, adresse
  const wl = main.find((l) => KEY.wilaya.test(l));
  res.wilaya = (wl && findWilaya(afterKey(wl, KEY.wilaya) || wl)) || findWilaya(mainText) || undefined;
  const cl = main.find((l) => KEY.commune.test(l));
  if (cl) {
    const v = afterKey(cl, KEY.commune).split(/\s{2,}|\||,|wilaya|ولاية/i)[0].trim();
    if (looksLikeName(v)) res.commune = v;
  }
  const al = main.find((l) => KEY.address.test(l));
  if (al) {
    const v = afterKey(al, KEY.address);
    if (v.length >= 3) res.address = v;
  }

  // Numéro de suivi
  const tl = lines.find((l) => KEY.tracking.test(l) && /[a-z0-9]{6,}/i.test(afterKey(l, KEY.tracking).replace(/[\s\-]/g, '')));
  const tokenRe = /\b(?=(?:[A-Z\-]*\d){4})(?=[A-Z0-9\-]*[A-Z])[A-Z0-9][A-Z0-9\-]{6,22}\b/i;
  let tr = tl ? (afterKey(tl, KEY.tracking).match(tokenRe) || afterKey(tl, KEY.tracking).match(/\b\d{8,20}\b/) || [])[0] : '';
  if (!tr) tr = (lines.join(' ').match(new RegExp(tokenRe.source, 'gi')) || []).find((x) => !cleanPhone(x)) || '';
  if (tr) res.tracking = tr.toUpperCase();

  // Société : un nom de société de l'utilisateur écrit sur le bordereau
  // (en lettres latines, ou en arabe pour les sociétés connues)
  const flat = norm(lines.join(' ')).replace(/\s/g, '');
  const co = companies.find((c) => {
    const k = norm(c.name).replace(/\s/g, '');
    if (k.length >= 3 && flat.includes(k)) return true;
    return Object.entries(AR_NAMES).some(([latin, ars]) => k.includes(latin) && ars.some((a) => flat.includes(a.replace(/\s/g, ''))));
  });
  if (co) res.companyId = co.id;

  Object.keys(res).forEach((k) => (res[k] === undefined || res[k] === '') && delete res[k]);
  return res;
}
