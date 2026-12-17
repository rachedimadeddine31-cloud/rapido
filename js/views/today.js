// Écran « Colis du jour »
import { t, money, fmtDate } from '../i18n.js';
import { esc, dayKey, ACTIVE, STATUSES } from '../utils.js';
import { icon } from '../ui.js';
import { state, saveSettings, companyById } from '../store.js';
import { parcelCard, handleCardClick, startAddParcel } from '../parcel-actions.js';

let filter = 'all';
let query = '';
let root;

// Colis à afficher aujourd'hui :
// - ceux prévus aujourd'hui (y compris livrés / retours du jour)
// - ceux pas encore terminés des jours précédents
// Les colis reportés à une date future n'apparaissent que ce jour-là.
export function todayParcels() {
  const k = dayKey();
  return state.parcels.filter((p) => p.date === k || (ACTIVE.includes(p.status) && p.date < k));
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function matches(p, q) {
  if (!q) return true;
  const qq = norm(q);
  const digits = q.replace(/\D/g, '');
  return [p.clientName, p.commune, p.address, p.wilaya, p.tracking].some((v) => norm(v).includes(qq)) ||
    (digits.length >= 3 && [p.phone, p.phone2].some((v) => String(v || '').replace(/\D/g, '').includes(digits)));
}

export function mount(el) {
  root = el;
  root.innerHTML = `
    <section class="summary" id="t-sum"></section>
    <div class="toolbar">
      <label class="search">${icon('search')}<input type="search" id="t-q" placeholder="${esc(t('today.searchPh'))}" value="${esc(query)}" enterkeyhint="search"></label>
      <div class="chips-scroll" id="t-filters"></div>
      <div class="toggles">
        <button class="toggle" id="t-sort" aria-pressed="false">${icon('pin')}${t('today.sortCommune')}</button>
        <button class="toggle" id="t-group" aria-pressed="false">${icon('building')}${t('today.groupCompany')}</button>
      </div>
    </div>
    <div id="t-list" class="list"></div>
    <button class="fab" id="t-add" aria-label="${esc(t('today.addTitle'))}">${icon('plus')}</button>`;

  root.querySelector('#t-q').addEventListener('input', (e) => { query = e.target.value; renderList(); });
  root.querySelector('#t-filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { filter = b.dataset.f; update(); }
  });
  root.querySelector('#t-sort').onclick = () => saveSettings({ ui: { ...state.settings.ui, sortCommune: !state.settings.ui.sortCommune } });
  root.querySelector('#t-group').onclick = () => saveSettings({ ui: { ...state.settings.ui, groupCompany: !state.settings.ui.groupCompany } });
  root.querySelector('#t-add').onclick = startAddParcel;
  root.querySelector('#t-list').addEventListener('click', handleCardClick);
  update();
}

export function update() {
  if (!root) return;
  const all = todayParcels();
  const delivered = all.filter((p) => p.status === 'delivered');
  const returned = all.filter((p) => p.status === 'returned');
  const cash = delivered.reduce((s, p) => s + (p.amount || 0), 0);
  const gains = delivered.reduce((s, p) => s + (p.gain || 0), 0) + returned.reduce((s, p) => s + (p.gainReturn || 0), 0);
  const left = all.filter((p) => ACTIVE.includes(p.status)).length;

  root.querySelector('#t-sum').innerHTML = `
    <div class="sum-date">${esc(fmtDate(new Date()))}</div>
    <div class="sum-grid">
      <div class="sum-item"><b>${delivered.length}<small>/${all.length}</small></b><span>${t('today.delivered')}</span></div>
      <div class="sum-item"><b>${money(cash)}</b><span>${t('today.cash')}</span></div>
      <div class="sum-item"><b>${money(gains)}</b><span>${t('today.gains')}</span></div>
    </div>
    <div class="progress"><i style="width:${all.length ? Math.round(((all.length - left) / all.length) * 100) : 0}%"></i></div>`;

  const counts = { all: all.length };
  STATUSES.forEach((s) => (counts[s] = all.filter((p) => p.status === s).length));
  root.querySelector('#t-filters').innerHTML = ['all', ...STATUSES].map((f) => `
    <button class="fchip ${filter === f ? 'on' : ''} fc-${f}" data-f="${f}">${t('status.' + f)} <em>${counts[f]}</em></button>`).join('');

  root.querySelector('#t-sort').setAttribute('aria-pressed', String(!!state.settings.ui.sortCommune));
  root.querySelector('#t-group').setAttribute('aria-pressed', String(!!state.settings.ui.groupCompany));
  renderList();
}

function renderList() {
  const listEl = root.querySelector('#t-list');
  const all = todayParcels();
  let items = all.filter((p) => (filter === 'all' || p.status === filter) && matches(p, query));

  const order = { todo: 0, noanswer: 1, postponed: 2, delivered: 3, returned: 4 };
  const { sortCommune, groupCompany } = state.settings.ui;
  items.sort((a, b) => {
    const fa = ACTIVE.includes(a.status) ? 0 : 1, fb = ACTIVE.includes(b.status) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    if (sortCommune) {
      const c = (a.commune || '').localeCompare(b.commune || '', 'fr');
      if (c) return c;
    }
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  if (!all.length) {
    listEl.innerHTML = `<div class="empty">${icon('box')}<p>${t('today.empty')}</p></div>`;
    return;
  }
  if (!items.length) {
    listEl.innerHTML = `<div class="empty small"><p>${t('common.none')}</p></div>`;
    return;
  }

  if (groupCompany) {
    const groups = new Map();
    items.forEach((p) => { if (!groups.has(p.companyId)) groups.set(p.companyId, []); groups.get(p.companyId).push(p); });
    const ids = [...groups.keys()].sort((a, b) => (companyById(a)?.name || '~').localeCompare(companyById(b)?.name || '~'));
    listEl.innerHTML = ids.map((id) => {
      const c = companyById(id);
      const arr = groups.get(id);
      const sum = arr.reduce((s, p) => s + (p.amount || 0), 0);
      return `<h3 class="group-head" style="--c:${c ? c.color : '#94A3B8'}"><i></i>${esc(c ? c.name : t('companies.deletedOne'))}<span>${arr.length} · ${money(sum)}</span></h3>
        ${arr.map((p) => parcelCard(p)).join('')}`;
    }).join('');
  } else {
    listEl.innerHTML = items.map((p) => parcelCard(p)).join('');
  }
}
