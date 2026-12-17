// Frais et catégories de frais (formulaires)
import { t } from './i18n.js';
import { esc, dayKey } from './utils.js';
import { icon, openSheet, confirmBox, toast } from './ui.js';
import { state, saveExpense, deleteExpense, saveCategory, deleteCategory, categoryById } from './store.js';

export function catName(c) {
  if (!c) return t('cat.deleted');
  return c.name || t('cat.' + c.key);
}

export function openExpenseForm(expense, defaultDate) {
  const e = expense || null;
  let catId = e ? e.categoryId : state.categories[0]?.id;
  const s = openSheet({
    title: e ? t('expense.edit') : t('expense.title'),
    body: `
    <form id="ef" class="form" novalidate>
      <div class="field"><span>${t('expense.category')}</span>
        <div class="cat-pick">${state.categories.map((c) => `<button type="button" class="catb ${c.id === catId ? 'on' : ''}" data-cat="${c.id}"><span>${esc(c.icon || '•')}</span>${esc(catName(c))}</button>`).join('')}
          <button type="button" class="catb catb-add" id="ef-cats">${icon('edit')}${t('report.manageCats')}</button>
        </div>
      </div>
      <div class="grid2">
        <label class="field"><span>${t('expense.amount')} *</span><input name="amount" type="number" inputmode="numeric" min="0" value="${e ? esc(e.amount) : ''}" placeholder="0"></label>
        <label class="field"><span>${t('expense.date')}</span><input name="date" type="date" value="${esc(e ? e.date : defaultDate || dayKey())}"></label>
      </div>
      <label class="field"><span>${t('expense.note')}</span><input name="note" autocomplete="off" value="${esc(e?.note)}" placeholder="${t('common.optional')}"></label>
      <p class="form-error" id="ef-err" hidden></p>
      <div class="btn-row sticky-actions">
        ${e ? `<button type="button" class="btn btn-ghost danger-text" id="ef-del">${icon('trash')}${t('common.delete')}</button>` : `<button type="button" class="btn btn-ghost" data-close>${t('common.cancel')}</button>`}
        <button type="submit" class="btn btn-primary">${icon('check')}${t('common.save')}</button>
      </div>
    </form>`,
  });
  const form = s.el.querySelector('#ef');
  form.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => {
    catId = b.dataset.cat;
    form.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  form.querySelector('#ef-cats').onclick = () => { s.close(); openCategoriesManager(); };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const f = form.elements;
    const amount = Number(f.amount.value);
    const err = form.querySelector('#ef-err');
    if (!catId) { err.textContent = t('expense.errCat'); err.hidden = false; return; }
    if (!amount || amount <= 0) { err.textContent = t('expense.errAmount'); err.hidden = false; f.amount.focus(); return; }
    await saveExpense({ ...(e || {}), categoryId: catId, amount, date: f.date.value || dayKey(), note: f.note.value.trim() });
    s.close();
    toast(t('expense.saved'));
  };
  const del = form.querySelector('#ef-del');
  if (del) del.onclick = async () => {
    if (await confirmBox(t('expense.deleteConfirm'), { ok: t('common.delete'), danger: true })) {
      await deleteExpense(e.id); s.close(); toast(t('expense.deleted'));
    }
  };
}

const ICONS = ['⛽', '📱', '🍽️', '🔧', '🛵', '🚗', '🅿️', '☕', '💧', '🧾', '📦', '💡'];

export function openCategoriesManager() {
  const s = openSheet({ title: t('report.categories'), body: `<div id="cm"></div>` });
  const box = s.el.querySelector('#cm');
  const draw = () => {
    box.innerHTML = `
      <ul class="rows">${state.categories.map((c) => `
        <li class="row">
          <span class="row-ico">${esc(c.icon || '•')}</span>
          <span class="row-main"><b>${esc(catName(c))}</b></span>
          <button class="icon-btn" data-ren="${c.id}" aria-label="${esc(t('cat.rename'))}">${icon('edit')}</button>
          <button class="icon-btn danger-text" data-del="${c.id}" aria-label="${esc(t('common.delete'))}">${icon('trash')}</button>
        </li>`).join('')}</ul>
      <button class="btn btn-primary btn-block" id="cm-add">${icon('plus')}${t('cat.new')}</button>`;
    box.querySelector('#cm-add').onclick = () => editCategory(null, draw);
    box.querySelectorAll('[data-ren]').forEach((b) => (b.onclick = () => editCategory(b.dataset.ren, draw)));
    box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
      if (await confirmBox(t('cat.deleteConfirm'), { ok: t('common.delete'), danger: true })) { await deleteCategory(b.dataset.del); draw(); }
    }));
  };
  draw();
}

function editCategory(id, after) {
  const c = id ? categoryById(id) : null;
  let ic = c ? c.icon : ICONS[4];
  const s = openSheet({
    title: c ? t('cat.rename') : t('cat.new'),
    className: 'sheet-small',
    body: `
    <form id="catf" class="form" novalidate>
      <label class="field"><span>${t('cat.name')}</span><input name="name" autocomplete="off" value="${esc(c ? catName(c) : '')}"></label>
      <div class="field"><span>${t('cat.icon')}</span><div class="emoji-pick">${ICONS.map((x) => `<button type="button" class="emo ${x === ic ? 'on' : ''}" data-ic="${x}">${x}</button>`).join('')}</div></div>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-close>${t('common.cancel')}</button><button type="submit" class="btn btn-primary">${t('common.save')}</button></div>
    </form>`,
  });
  const form = s.el.querySelector('#catf');
  form.querySelectorAll('[data-ic]').forEach((b) => (b.onclick = () => { ic = b.dataset.ic; form.querySelectorAll('[data-ic]').forEach((x) => x.classList.toggle('on', x === b)); }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    if (!name) { form.elements.name.focus(); return; }
    await saveCategory({ ...(c || {}), name, icon: ic });
    s.close();
    after && after();
  };
}
