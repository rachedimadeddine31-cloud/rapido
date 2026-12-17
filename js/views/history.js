// Écran « Historique »
import { t, money, fmtDate } from '../i18n.js';
import { esc, dayKey, addDays, STATUSES } from '../utils.js';
import { icon } from '../ui.js';
import { state } from '../store.js';
import { parcelCard, handleCardClick } from '../parcel-actions.js';
import { matches } from './today.js';

let query = '';
let status = 'all';
let company = 'all';
let periodDays = '30';
let root;
const PAGE = 150;
let limit = PAGE;

export function mount(el) {
  root = el;
  limit = PAGE;
  root.innerHTML = `
    <div class="toolbar">
      <label class="search">${icon('search')}<input type="search" id="h-q" placeholder="${esc(t('history.searchPh'))}" value="${esc(query)}" enterkeyhint="search"></label>
      <div class="chips-scroll" id="h-status"></div>
      <div class="grid2">
        <label class="select"><select id="h-company"></select></label>
        <label class="select"><select id="h-period">
          <option value="7">${t('history.period7')}</option>
          <option value="30">${t('history.period30')}</option>
          <option value="90">${t('history.period90')}</option>
          <option value="all">${t('history.periodAll')}</option>
        </select></label>
      </div>
    </div>
    <p class="count-line" id="h-count"></p>
    <div id="h-list" class="list"></div>`;
  root.querySelector('#h-q').addEventListener('input', (e) => { query = e.target.value; limit = PAGE; renderList(); });
  root.querySelector('#h-status').addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]'); if (b) { status = b.dataset.s; limit = PAGE; update(); }
  });
  root.querySelector('#h-company').onchange = (e) => { company = e.target.value; limit = PAGE; renderList(); };
  const per = root.querySelector('#h-period');
  per.value = periodDays;
  per.onchange = (e) => { periodDays = e.target.value; limit = PAGE; renderList(); };
  root.querySelector('#h-list').addEventListener('click', (e) => {
    if (e.target.closest('#h-more')) { limit += PAGE; renderList(); return; }
    handleCardClick(e);
  });
  update();
}

export function update() {
  if (!root) return;
  root.querySelector('#h-status').innerHTML = ['all', ...STATUSES].map((s) => `<button class="fchip ${status === s ? 'on' : ''} fc-${s}" data-s="${s}">${t('status.' + s)}</button>`).join('');
  const sel = root.querySelector('#h-company');
  if (company !== 'all' && !state.companies.some((c) => c.id === company)) company = 'all';
  sel.innerHTML = `<option value="all">${t('history.allCompanies')}</option>` + state.companies.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  sel.value = company;
  renderList();
}

function renderList() {
  const from = periodDays === 'all' ? '' : dayKey(addDays(new Date(), -Number(periodDays)));
  const items = state.parcels
    .filter((p) => (status === 'all' || p.status === status)
      && (company === 'all' || p.companyId === company)
      && (!from || (p.date || '') >= from)
      && matches(p, query))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.finishedAt || b.createdAt || '').localeCompare(a.finishedAt || a.createdAt || ''));

  root.querySelector('#h-count').textContent = t('history.count', { n: items.length });
  const listEl = root.querySelector('#h-list');
  if (!items.length) { listEl.innerHTML = `<div class="empty">${icon('history')}<p>${t('common.none')}</p></div>`; return; }

  const shown = items.slice(0, limit);
  const groups = [];
  shown.forEach((p) => {
    const g = groups[groups.length - 1];
    if (g && g.date === p.date) g.items.push(p); else groups.push({ date: p.date, items: [p] });
  });
  const today = dayKey();
  listEl.innerHTML = groups.map((g) => {
    const cash = g.items.filter((p) => p.status === 'delivered').reduce((s, p) => s + (p.amount || 0), 0);
    const lbl = g.date === today ? t('common.today') : fmtDate(g.date + 'T12:00', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<h3 class="day-head"><span>${esc(lbl)}</span><small>${g.items.length} · ${money(cash)}</small></h3>
      ${g.items.map((p) => parcelCard(p, { compact: true })).join('')}`;
  }).join('') + (items.length > limit ? `<button class="btn btn-soft btn-block" id="h-more">${t('history.more')}</button>` : '');
}
