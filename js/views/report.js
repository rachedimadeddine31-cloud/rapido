// Écran « Bilan »
import { t, money, fmtDate } from '../i18n.js';
import { esc, dayKey, addDays, startOfDay, startOfWeek, startOfMonth } from '../utils.js';
import { icon } from '../ui.js';
import { state, companyById, categoryById } from '../store.js';
import { openExpenseForm, openCategoriesManager, catName } from '../expenses.js';

let period = 'day';
let anchor = new Date();
let root;

function range() {
  let start, end;
  if (period === 'day') { start = startOfDay(anchor); end = addDays(start, 1); }
  else if (period === 'week') { start = startOfWeek(anchor); end = addDays(start, 7); }
  else { start = startOfMonth(anchor); end = new Date(start); end.setMonth(end.getMonth() + 1); }
  return { start, end };
}

function shift(dir) {
  const d = new Date(anchor);
  if (period === 'day') d.setDate(d.getDate() + dir);
  else if (period === 'week') d.setDate(d.getDate() + 7 * dir);
  else { d.setDate(1); d.setMonth(d.getMonth() + dir); }
  anchor = d;
  update();
}

function label({ start, end }) {
  if (period === 'day') return fmtDate(start);
  if (period === 'week') return t('report.weekOf', { a: fmtDate(start, { day: 'numeric', month: 'short' }), b: fmtDate(addDays(end, -1), { day: 'numeric', month: 'short' }) });
  return fmtDate(start, { month: 'long', year: 'numeric' });
}

export function mount(el) {
  root = el;
  root.innerHTML = `
    <div class="seg" id="r-seg">
      ${['day', 'week', 'month'].map((p) => `<button data-p="${p}">${t('report.' + p)}</button>`).join('')}
    </div>
    <div class="period-nav">
      <button class="icon-btn big" id="r-prev" aria-label="${esc(t('report.prev'))}">${icon('chevL', 'flip-rtl')}</button>
      <div class="period-label" id="r-label"></div>
      <button class="icon-btn big" id="r-next" aria-label="${esc(t('report.next'))}">${icon('chevR', 'flip-rtl')}</button>
    </div>
    <div id="r-body"></div>`;
  root.querySelector('#r-seg').onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (b) { period = b.dataset.p; anchor = new Date(); update(); }
  };
  root.querySelector('#r-prev').onclick = () => shift(-1);
  root.querySelector('#r-next').onclick = () => shift(1);
  root.querySelector('#r-body').addEventListener('click', (e) => {
    if (e.target.closest('#r-addexp')) openExpenseForm(null, dayKey(Math.min(Date.now(), range().end - 1)));
    else if (e.target.closest('#r-cats')) openCategoriesManager();
    else {
      const row = e.target.closest('[data-eid]');
      if (row) openExpenseForm(state.expenses.find((x) => x.id === row.dataset.eid));
    }
  });
  update();
}

export function update() {
  if (!root) return;
  const r = range();
  root.querySelectorAll('#r-seg [data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === period));
  root.querySelector('#r-label').textContent = label(r);
  root.querySelector('#r-next').disabled = r.end > new Date();

  const inRange = (iso) => { if (!iso) return false; const d = new Date(iso); return d >= r.start && d < r.end; };
  const k0 = dayKey(r.start), k1 = dayKey(addDays(r.end, -1));

  const finished = state.parcels.filter((p) => (p.status === 'delivered' || p.status === 'returned') && inRange(p.finishedAt));
  const delivered = finished.filter((p) => p.status === 'delivered');
  const returned = finished.filter((p) => p.status === 'returned');
  const postponed = state.parcels.filter((p) => inRange(p.postponedAt));
  const expenses = state.expenses.filter((e) => e.date >= k0 && e.date <= k1).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));

  const gains = delivered.reduce((s, p) => s + (p.gain || 0), 0) + returned.reduce((s, p) => s + (p.gainReturn || 0), 0);
  const totalExp = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const net = gains - totalExp;
  const rate = delivered.length + returned.length ? Math.round((delivered.length / (delivered.length + returned.length)) * 100) : 0;

  // Par société
  const byCo = new Map();
  finished.forEach((p) => {
    if (!byCo.has(p.companyId)) byCo.set(p.companyId, { d: 0, r: 0, gains: 0, toReturn: 0 });
    const o = byCo.get(p.companyId);
    if (p.status === 'delivered') { o.d++; o.gains += p.gain || 0; o.toReturn += p.amount || 0; }
    else { o.r++; o.gains += p.gainReturn || 0; }
  });
  const coRows = [...byCo.entries()].sort((a, b) => b[1].toReturn - a[1].toReturn);
  const totalToReturn = coRows.reduce((s, [, o]) => s + o.toReturn, 0);

  // Par catégorie
  const byCat = new Map();
  expenses.forEach((e) => byCat.set(e.categoryId, (byCat.get(e.categoryId) || 0) + e.amount));
  const catRows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...catRows.map(([, v]) => v));

  root.querySelector('#r-body').innerHTML = `
    <section class="net-card ${net < 0 ? 'neg' : ''}">
      <span>${t('report.net')}</span>
      <b>${money(net)}</b>
      <small>${t('report.formula')}</small>
    </section>

    <div class="tiles2">
      <div class="tile tile-gain"><span>${icon('wallet')}${t('report.earnings')}</span><b>${money(gains)}</b></div>
      <div class="tile tile-exp"><span>${icon('tag')}${t('report.expenses')}</span><b>${money(totalExp)}</b></div>
    </div>
    <button class="btn btn-primary btn-block" id="r-addexp">${icon('plus')}${t('report.addExpense')}</button>

    <h3 class="sec-title">${t('report.byCompany')}</h3>
    ${coRows.length ? `
      <div class="card co-table">
        ${coRows.map(([id, o]) => {
          const c = companyById(id);
          return `<div class="co-row" style="--c:${c ? c.color : '#94A3B8'}">
            <div class="co-name"><i></i><b>${esc(c ? c.name : t('companies.deletedOne'))}</b></div>
            <div class="co-stats">
              <span>${icon('check')}${o.d} ${t('report.deliveredShort')}</span>
              <span>${icon('undo')}${o.r} ${t('report.returnedShort')}</span>
              <span>${t('report.earnings')} : <b>${money(o.gains)}</b></span>
            </div>
            <div class="co-return"><span>${t('report.toReturn')}</span><b>${money(o.toReturn)}</b></div>
          </div>`;
        }).join('')}
        <div class="co-total"><span>${t('report.toReturnTotal')}</span><b>${money(totalToReturn)}</b></div>
      </div>
      <p class="hint">${t('report.toReturnHelp')}</p>` : `<p class="empty small">${t('report.noActivity')}</p>`}

    <h3 class="sec-title">${t('report.expByCat')} <button class="link-btn" id="r-cats">${t('report.manageCats')}</button></h3>
    ${catRows.length ? `<div class="card bars">${catRows.map(([id, v]) => {
      const c = categoryById(id);
      return `<div class="bar-row"><span class="bar-label">${esc(c?.icon || '•')} ${esc(catName(c))}</span><span class="bar"><i style="width:${Math.max(4, Math.round((v / maxCat) * 100))}%"></i></span><b>${money(v)}</b></div>`;
    }).join('')}</div>` : `<p class="empty small">${t('report.noExpenses')}</p>`}

    <h3 class="sec-title">${t('report.counters')}</h3>
    <div class="tiles4">
      <div class="tile mini c-ok"><b>${delivered.length}</b><span>${t('report.delivered')}</span></div>
      <div class="tile mini c-ret"><b>${returned.length}</b><span>${t('report.returned')}</span></div>
      <div class="tile mini c-pp"><b>${postponed.length}</b><span>${t('report.postponed')}</span></div>
      <div class="tile mini c-rate"><b>${rate}%</b><span>${t('report.rate')}</span></div>
    </div>

    ${expenses.length ? `
      <h3 class="sec-title">${t('report.expList')}</h3>
      <ul class="rows card">${expenses.map((e) => {
        const c = categoryById(e.categoryId);
        return `<li class="row tap" data-eid="${e.id}">
          <span class="row-ico">${esc(c?.icon || '•')}</span>
          <span class="row-main"><b>${esc(catName(c))}</b><small>${esc(fmtDate(e.date + 'T12:00', { weekday: 'short', day: 'numeric', month: 'short' }))}${e.note ? ' · ' + esc(e.note) : ''}</small></span>
          <b class="row-amt">${money(e.amount)}</b>
        </li>`;
      }).join('')}</ul>` : ''}
  `;
}
