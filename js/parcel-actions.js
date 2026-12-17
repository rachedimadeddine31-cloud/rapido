// Actions sur un colis : appeler, WhatsApp, livré, retour, reporter, rappel,
// formulaire d'ajout / modification. Utilisé par "Colis du jour" et "Historique".
import { t, getLang, money, fmtDate, fmtTime } from './i18n.js';
import { esc, dayKey, addDays, waNumber, telHref, prettyPhone, ACTIVE } from './utils.js';
import { icon, toast, openSheet, confirmBox, chooseBox } from './ui.js';
import { state, saveParcel, updateParcel, deleteParcel, parcelById, companyById } from './store.js';

// Ouvre un lien externe (appel, WhatsApp) avec un vrai lien <a>,
// la méthode la plus fiable sur Android, iPhone et dans les aperçus.
function openLink(href) {
  const a = document.createElement('a');
  a.href = href;
  if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ---------- Choisir le numéro (si 2 numéros) ----------
async function pickPhone(p, iconName) {
  const nums = [p.phone, p.phone2].filter(Boolean);
  if (nums.length <= 1) return nums[0] || null;
  return chooseBox(t('parcel.whichNumber'), nums.map((n, i) => ({
    label: prettyPhone(n), sub: i === 0 ? t('parcel.phone') : t('parcel.phone2'), value: n, icon: iconName,
  })));
}

export async function callParcel(id) {
  const p = parcelById(id);
  const num = await pickPhone(p, 'phone');
  if (num) openLink(telHref(num));
}

export function whatsappMessage(p) {
  const c = companyById(p.companyId);
  const s = state.settings;
  const tpl = getLang() === 'ar' ? s.waTemplateAr : s.waTemplateFr;
  return (tpl || '')
    .split('{client}').join(p.clientName || '')
    .split('{societe}').join(c ? c.name : '')
    .split('{montant}').join(Math.round(p.amount || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' '));
}

export async function whatsappParcel(id) {
  const p = parcelById(id);
  const num = await pickPhone(p, 'chat');
  if (!num) return;
  const url = `https://wa.me/${waNumber(num)}?text=${encodeURIComponent(whatsappMessage(p))}`;
  openLink(url);
}

// ---------- Livré / Retour en 1 clic, avec "Annuler" ----------
export async function finishParcel(id, status) {
  const p = parcelById(id);
  const before = { status: p.status, finishedAt: p.finishedAt };
  await updateParcel(id, { status, finishedAt: new Date().toISOString() });
  toast(`${p.clientName || ''} → ${t('status.' + status)}`, {
    actionLabel: t('common.undo'),
    duration: 6000,
    onAction: () => updateParcel(id, before),
  });
}

// ---------- Pas de réponse +1 ----------
export async function noAnswer(id) {
  const p = parcelById(id);
  const count = (p.noAnswerCount || 0) + 1;
  await updateParcel(id, { noAnswerCount: count, status: 'noanswer' });
  const max = state.settings.missedCallsBeforeReturn || 3;
  if (count >= max) {
    const yes = await confirmBox(t('parcel.missedAsk', { n: count }), { ok: t('parcel.toReturn'), cancel: t('common.no') });
    if (yes) await finishParcel(id, 'returned');
  } else {
    toast(t('today.noAnswerTimes', { n: count }));
  }
}

// ---------- Reporter à une date ----------
export function postponeParcel(id) {
  const p = parcelById(id);
  const tomorrow = dayKey(addDays(new Date(), 1));
  const after = dayKey(addDays(new Date(), 2));
  const s = openSheet({
    title: t('parcel.postponeTo'),
    className: 'sheet-small',
    body: `
      <p class="muted">${esc(p.clientName)} · ${esc(p.commune || '')}</p>
      <div class="quick-row">
        <button class="btn btn-soft" data-d="${tomorrow}">${t('common.tomorrow')}</button>
        <button class="btn btn-soft" data-d="${after}">${t('common.afterTomorrow')}</button>
      </div>
      <label class="field"><span>${t('parcel.otherDate')}</span><input type="date" id="pp-date" value="${tomorrow}" min="${dayKey()}"></label>
      <div class="btn-row">
        <button class="btn btn-ghost" data-close>${t('common.cancel')}</button>
        <button class="btn btn-primary" id="pp-ok">${icon('calendar')}${t('parcel.postpone')}</button>
      </div>`,
  });
  const go = async (d) => {
    if (!d) return;
    s.close();
    await updateParcel(id, { status: 'postponed', postponedTo: d, date: d, postponedAt: new Date().toISOString() });
    toast(t('today.later', { d: fmtDate(d + 'T12:00', { weekday: 'long', day: 'numeric', month: 'long' }) }));
  };
  s.el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => go(b.dataset.d)));
  s.el.querySelector('#pp-ok').onclick = () => go(s.el.querySelector('#pp-date').value);
}

// ---------- Rappel à une heure ----------
export function reminderParcel(id) {
  const p = parcelById(id);
  const base = new Date(); base.setMinutes(base.getMinutes() + 60 - (base.getMinutes() % 15), 0, 0);
  const cur = p.reminderAt ? new Date(p.reminderAt) : base;
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const plus = (min) => { const d = new Date(); d.setMinutes(d.getMinutes() + min, 0, 0); return d; };
  const s = openSheet({
    title: t('parcel.reminderAt'),
    className: 'sheet-small',
    body: `
      <p class="muted">${esc(p.clientName)} · ${esc(p.commune || '')}</p>
      <div class="quick-row">
        <button class="btn btn-soft" data-m="30">+30 min</button>
        <button class="btn btn-soft" data-m="60">+1 h</button>
        <button class="btn btn-soft" data-m="120">+2 h</button>
      </div>
      <label class="field"><span>${t('parcel.time')}</span><input type="time" id="rm-time" value="${hhmm(cur)}"></label>
      <p class="hint">${icon('bell')} ${t('reminder.info')}</p>
      <div class="btn-row">
        ${p.reminderAt ? `<button class="btn btn-ghost" id="rm-del">${t('parcel.removeReminder')}</button>` : `<button class="btn btn-ghost" data-close>${t('common.cancel')}</button>`}
        <button class="btn btn-primary" id="rm-ok">${icon('bell')}${t('common.save')}</button>
      </div>`,
  });
  const set = async (d) => {
    s.close();
    await updateParcel(id, { reminderAt: d.toISOString(), reminderDone: false });
    toast(t('parcel.reminderSet', { t: fmtTime(d) }));
  };
  s.el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => set(plus(+b.dataset.m))));
  s.el.querySelector('#rm-ok').onclick = () => {
    const v = s.el.querySelector('#rm-time').value;
    if (!v) return;
    const [h, m] = v.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    set(d);
  };
  const del = s.el.querySelector('#rm-del');
  if (del) del.onclick = async () => { s.close(); await updateParcel(id, { reminderAt: null, reminderDone: false }); };
}

// ---------- Bouton + : à la main ou photo ----------
export async function startAddParcel() {
  if (!state.companies.length) {
    const go = await confirmBox(t('parcel.needCompany'), { ok: t('nav.companies') });
    if (go) setTimeout(() => { location.hash = '#companies'; }, 300);
    return;
  }
  const how = await chooseBox(t('today.addTitle'), [
    { label: t('add.manual'), sub: t('add.manualSub'), value: 'manual', icon: 'edit' },
    { label: t('add.photo'), sub: t('add.photoSub'), value: 'photo', icon: 'camera' },
    { label: t('add.batch'), sub: t('add.batchSub'), value: 'batch', icon: 'image' },
  ]);
  if (how === 'manual') openParcelForm(null);
  if (how === 'photo') pickPhotoThenForm();
  if (how === 'batch') {
    const { openBatchScan } = await import('./batch-scan.js');
    openBatchScan({ openParcelForm });
  }
}

// Photo du bordereau : on lit l'écriture, on remplit le formulaire, et la
// photo n'est pas gardée.
export function pickPhotoThenForm() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files && input.files[0];
    if (file) readBordereau(file);
  };
  input.click();
}

async function readBordereau(file) {
  let cancelled = false;
  const s = openSheet({
    className: 'sheet-small ocr-wait',
    body: `
      <div class="ocr-ico">${icon('camera')}</div>
      <h2>${t('ocr.reading')}</h2>
      <div class="progress ocr-bar"><i style="width:3%"></i></div>
      <p class="hint">${t('ocr.firstTime')}</p>
      <button class="btn btn-ghost btn-block" data-close>${t('common.cancel')}</button>`,
    onClose: () => { cancelled = true; },
  });
  const bar = s.el.querySelector('.ocr-bar i');
  try {
    const { readText } = await import('./ocr.js');
    const { parseBordereau } = await import('./bordereau.js');
    const text = await readText(file, (v) => { bar.style.width = Math.max(3, Math.round(v * 100)) + '%'; });
    if (cancelled) return;
    const found = parseBordereau(text, state.companies);
    // fermer l'attente et ouvrir le formulaire dans la foulée (même entrée d'historique)
    cancelled = true;
    s.close();
    openParcelForm(null, { prefill: found, ocrText: text });
  } catch (err) {
    if (cancelled) return;
    cancelled = true;
    s.close();
    toast(t('ocr.fail'));
    openParcelForm(null, { prefill: {}, ocrText: '' });
  }
}

// Message en haut du formulaire après lecture d'une photo
function ocrNotice(found, text) {
  const n = Object.keys(found).length;
  return `<div class="ocr-notice ${n ? '' : 'none'}">
    <p>${icon(n ? 'check' : 'camera')}<span>${n ? t('ocr.found', { n }) : t('ocr.nothing')}</span></p>
    ${text && text.trim() ? `<details><summary>${t('ocr.rawText')}</summary><pre>${esc(text.trim())}</pre></details>` : ''}
  </div>`;
}

// ---------- Formulaire ajout / modification ----------
export function openParcelForm(id, { prefill, ocrText, onSaved } = {}) {
  const p = id ? parcelById(id) : null;
  const companies = state.companies;
  const lastWilaya = [...state.parcels].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0]?.wilaya || '';
  let companyId = p ? p.companyId : (companies.length === 1 ? companies[0].id : '');
  let gainTouched = !!p;

  const statusOptions = ['todo', 'noanswer', 'postponed', 'delivered', 'returned']
    .map((st) => `<option value="${st}" ${p && p.status === st ? 'selected' : ''}>${t('status.' + st)}</option>`).join('');

  const s = openSheet({
    title: p ? t('today.editTitle') : t('today.addTitle'),
    className: 'sheet-tall',
    body: `
    <form id="pf" class="form" novalidate>
      ${prefill ? ocrNotice(prefill, ocrText) : ''}
      <div class="field">
        <span>${t('parcel.company')} *</span>
        <div class="company-pick">
          ${companies.map((c) => `<button type="button" class="cpick ${c.id === companyId ? 'on' : ''}" data-cid="${c.id}" style="--c:${c.color}"><i></i>${esc(c.name)}</button>`).join('')}
        </div>
        ${p && !companyById(p.companyId) ? `<small class="muted">${t('companies.deletedOne')}</small>` : ''}
      </div>
      <label class="field"><span>${t('parcel.client')}</span><input name="clientName" autocomplete="off" value="${esc(p?.clientName)}"></label>
      <div class="grid2">
        <label class="field"><span>${t('parcel.phone')} *</span><input name="phone" type="tel" inputmode="tel" autocomplete="off" value="${esc(p?.phone)}" placeholder="0555 12 34 56"></label>
        <label class="field"><span>${t('parcel.phone2')}</span><input name="phone2" type="tel" inputmode="tel" autocomplete="off" value="${esc(p?.phone2)}" placeholder="${t('common.optional')}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>${t('parcel.amount')}</span><input name="amount" type="number" inputmode="numeric" min="0" step="50" value="${p ? esc(p.amount) : ''}" placeholder="0"></label>
        <label class="field"><span>${t('parcel.gain')}</span><input name="gain" type="number" inputmode="numeric" min="0" value="${p ? esc(p.gain) : ''}" placeholder="0"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>${t('parcel.wilaya')}</span><input name="wilaya" autocomplete="off" value="${esc(p ? p.wilaya : lastWilaya)}"></label>
        <label class="field"><span>${t('parcel.commune')}</span><input name="commune" autocomplete="off" value="${esc(p?.commune)}" list="communes"></label>
      </div>
      <datalist id="communes">${[...new Set(state.parcels.map((x) => x.commune).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <label class="field"><span>${t('parcel.address')}</span><input name="address" autocomplete="off" value="${esc(p?.address)}"></label>
      <label class="field"><span>${t('parcel.tracking')}</span><input name="tracking" autocomplete="off" value="${esc(p?.tracking)}" placeholder="${t('common.optional')}"></label>
      <label class="field"><span>${t('parcel.note')}</span><textarea name="note" rows="2" placeholder="${t('parcel.notePh')}">${esc(p?.note)}</textarea></label>
      <div class="grid2">
        <label class="field"><span>${t('parcel.date')}</span><input name="date" type="date" value="${esc(p ? p.date : dayKey())}"></label>
        ${p ? `<label class="field"><span>${t('parcel.status')}</span><select name="status">${statusOptions}</select></label>` : ''}
      </div>
      ${p ? `<p class="hint">${t('parcel.created')} ${esc(fmtDate(p.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${t('parcel.updated')} ${esc(fmtDate(p.updatedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
      <p class="form-error" id="pf-err" hidden></p>
      <div class="btn-row sticky-actions">
        ${p ? `<button type="button" class="btn btn-ghost danger-text" id="pf-del">${icon('trash')}${t('common.delete')}</button>` : `<button type="button" class="btn btn-ghost" data-close>${t('common.cancel')}</button>`}
        <button type="submit" class="btn btn-primary">${icon('check')}${t('common.save')}</button>
      </div>
    </form>`,
  });

  const form = s.el.querySelector('#pf');
  const gainInput = form.elements.gain;
  gainInput.addEventListener('input', () => { gainTouched = true; });
  const setCompany = (cid) => {
    companyId = cid;
    form.querySelectorAll('.cpick').forEach((b) => b.classList.toggle('on', b.dataset.cid === cid));
    const c = companyById(cid);
    if (c && !gainTouched) gainInput.value = c.feeDelivered;
  };
  form.querySelectorAll('.cpick').forEach((b) => (b.onclick = () => { gainTouched = false; setCompany(b.dataset.cid); }));
  if (!p && companyId) setCompany(companyId);
  if (prefill) {
    if (prefill.companyId) { gainTouched = false; setCompany(prefill.companyId); }
    ['clientName', 'phone', 'phone2', 'amount', 'wilaya', 'commune', 'address', 'tracking'].forEach((k) => {
      if (prefill[k] === undefined || !form.elements[k]) return;
      form.elements[k].value = prefill[k];
      form.elements[k].closest('.field').classList.add('from-photo');
    });
    if (prefill.companyId) form.querySelector('.company-pick').closest('.field').classList.add('from-photo');
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.elements;
    const err = form.querySelector('#pf-err');
    if (!companyId) { err.textContent = t('parcel.errCompany'); err.hidden = false; return; }
    if (!f.phone.value.trim()) { err.textContent = t('parcel.errPhone'); err.hidden = false; f.phone.focus(); return; }
    const c = companyById(companyId);
    const status = f.status ? f.status.value : (p ? p.status : 'todo');
    const wasFinished = p && ['delivered', 'returned'].includes(p.status);
    const isFinished = ['delivered', 'returned'].includes(status);
    const data = {
      ...(p || { status: 'todo', noAnswerCount: 0, reminderAt: null, reminderDone: false, postponedTo: null, postponedAt: null }),
      companyId,
      clientName: f.clientName.value.trim(),
      phone: f.phone.value.trim(),
      phone2: f.phone2.value.trim(),
      amount: Number(f.amount.value) || 0,
      gain: f.gain.value === '' ? (c ? c.feeDelivered : 0) : Number(f.gain.value) || 0,
      gainReturn: p && p.companyId === companyId && p.gainReturn != null ? p.gainReturn : (c ? c.feeReturn : 0),
      wilaya: f.wilaya.value.trim(),
      commune: f.commune.value.trim(),
      address: f.address.value.trim(),
      tracking: f.tracking.value.trim(),
      note: f.note.value.trim(),
      date: f.date.value || dayKey(),
      status,
      finishedAt: isFinished ? (wasFinished ? p.finishedAt : new Date().toISOString()) : null,
    };
    if (status === 'postponed' && (!p || p.status !== 'postponed')) { data.postponedAt = new Date().toISOString(); data.postponedTo = data.date; }
    const saved = await saveParcel(data);
    s.close();
    toast(t('parcel.saved'));
    if (onSaved) onSaved(saved);
  };

  const del = form.querySelector('#pf-del');
  if (del) del.onclick = async () => {
    if (await confirmBox(t('parcel.deleteConfirm'), { ok: t('common.delete'), danger: true })) {
      const copy = { ...p };
      await deleteParcel(p.id);
      s.close();
      toast(t('parcel.deleted'), { actionLabel: t('common.undo'), duration: 6000, onAction: () => saveParcel(copy) });
    }
  };
}

// ---------- Carte d'un colis ----------
export function parcelCard(p, { compact = false } = {}) {
  const c = companyById(p.companyId);
  const color = c ? c.color : '#94A3B8';
  const active = ACTIVE.includes(p.status);
  const chips = [];
  if (p.noAnswerCount) chips.push(`<span class="chip chip-warn">${icon('phoneOff')}${p.noAnswerCount}</span>`);
  if (p.reminderAt && active) chips.push(`<span class="chip chip-info ${p.reminderDone ? '' : 'pulse'}">${icon('bell')}${t('parcel.reminderShort')} ${fmtTime(p.reminderAt)}</span>`);
  if (p.status === 'postponed' && p.postponedAt) chips.push(`<span class="chip">${icon('calendar')}${esc(fmtDate(p.date + 'T12:00', { day: 'numeric', month: 'short' }))}</span>`);
  if (p.tracking) chips.push(`<span class="chip chip-plain">${icon('tag')}${esc(p.tracking)}</span>`);

  const actions = active && !compact ? `
    <div class="card-actions">
      <div class="act-row act-main">
        <button class="btn btn-call" data-act="call" data-id="${p.id}">${icon('phone')}${t('today.call')}</button>
        <button class="btn btn-wa" data-act="wa" data-id="${p.id}">${icon('chat')}${t('today.whatsapp')}</button>
      </div>
      <div class="act-row act-3">
        <button class="btn btn-ok" data-act="delivered" data-id="${p.id}">${icon('check')}${t('btn.delivered')}</button>
        <button class="btn btn-ret" data-act="returned" data-id="${p.id}">${icon('undo')}${t('btn.returned')}</button>
        <button class="btn btn-na" data-act="noanswer" data-id="${p.id}">${icon('phoneOff')}+1</button>
      </div>
      <div class="act-row act-2">
        <button class="btn btn-soft" data-act="postpone" data-id="${p.id}">${icon('calendar')}${t('parcel.postpone')}</button>
        <button class="btn btn-soft" data-act="reminder" data-id="${p.id}">${icon('bell')}${t('parcel.reminder')}</button>
      </div>
    </div>` : '';

  return `
  <article class="card parcel st-${p.status} ${active ? '' : 'finished'}" style="--c:${color}">
    <div class="card-tap" data-act="open" data-id="${p.id}" role="button" tabindex="0">
      <div class="p-top">
        <span class="company-tag"><i></i>${esc(c ? c.name : t('companies.deletedOne'))}</span>
        <span class="badge b-${p.status}">${t('status.' + p.status)}</span>
      </div>
      <div class="p-mid">
        <div class="p-who">
          <div class="p-name">${esc(p.clientName || prettyPhone(p.phone))}</div>
          <div class="p-place">${icon('pin')}${esc([p.commune, p.address].filter(Boolean).join(' · ') || '—')}</div>
        </div>
        <div class="p-amount">${money(p.amount)}</div>
      </div>
      ${p.note ? `<div class="p-note">${icon('note')}<span>${esc(p.note)}</span></div>` : ''}
      ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
    </div>
    ${actions}
  </article>`;
}

// Gère les clics sur les boutons des cartes (délégation)
export function handleCardClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return false;
  const id = el.dataset.id;
  switch (el.dataset.act) {
    case 'call': callParcel(id); break;
    case 'wa': whatsappParcel(id); break;
    case 'delivered': finishParcel(id, 'delivered'); break;
    case 'returned': finishParcel(id, 'returned'); break;
    case 'noanswer': noAnswer(id); break;
    case 'postpone': postponeParcel(id); break;
    case 'reminder': reminderParcel(id); break;
    case 'open': openParcelForm(id); break;
    default: return false;
  }
  return true;
}
