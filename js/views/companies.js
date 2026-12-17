// Écran « Mes sociétés »
import { t, money } from '../i18n.js';
import { esc, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast } from '../ui.js';
import { state, saveCompany, deleteCompany, companyById } from '../store.js';

let root;

export function mount(el) {
  root = el;
  root.innerHTML = `
    <p class="intro">${t('companies.intro')}</p>
    <div id="c-list" class="list"></div>
    <button class="fab" id="c-add" aria-label="${esc(t('companies.add'))}">${icon('plus')}</button>`;
  root.querySelector('#c-add').onclick = () => openCompanyForm(null);
  root.querySelector('#c-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cid]');
    if (b) openCompanyForm(b.dataset.cid);
  });
  update();
}

export function update() {
  if (!root) return;
  const list = root.querySelector('#c-list');
  if (!state.companies.length) {
    list.innerHTML = `<div class="empty">${icon('building')}<p>${t('companies.empty')}</p></div>`;
    return;
  }
  list.innerHTML = state.companies.map((c) => {
    const n = state.parcels.filter((p) => p.companyId === c.id).length;
    return `
    <button class="card company-card" data-cid="${c.id}" style="--c:${c.color}">
      <span class="c-dot">${esc((c.name || '?').slice(0, 1).toUpperCase())}</span>
      <span class="c-info">
        <b>${esc(c.name)}</b>
        <span class="c-fees">
          <span class="fee fee-ok">${icon('check')}${money(c.feeDelivered)} <small>${t('companies.perDelivered')}</small></span>
          <span class="fee fee-ret">${icon('undo')}${money(c.feeReturn)} <small>${t('companies.perReturn')}</small></span>
        </span>
        <small class="muted">${t('companies.parcels', { n })}</small>
      </span>
      ${icon('edit', 'c-edit')}
    </button>`;
  }).join('');
}

function openCompanyForm(id) {
  const c = id ? companyById(id) : null;
  let color = c ? c.color : COLORS[state.companies.length % COLORS.length];
  const s = openSheet({
    title: c ? t('companies.edit') : t('companies.add'),
    body: `
    <form id="cf" class="form" novalidate>
      <label class="field"><span>${t('companies.name')} *</span><input name="name" autocomplete="off" value="${esc(c?.name)}" placeholder="Yalidine, ZR Express…"></label>
      <div class="field"><span>${t('companies.color')}</span>
        <div class="swatches">${COLORS.map((col) => `<button type="button" class="swatch ${col === color ? 'on' : ''}" data-col="${col}" style="--c:${col}" aria-label="${col}"></button>`).join('')}</div>
      </div>
      <div class="grid2">
        <label class="field"><span>${t('companies.feeDelivered')}</span><input name="feeDelivered" type="number" inputmode="numeric" min="0" value="${c ? esc(c.feeDelivered) : ''}" placeholder="250"></label>
        <label class="field"><span>${t('companies.feeReturn')}</span><input name="feeReturn" type="number" inputmode="numeric" min="0" value="${c ? esc(c.feeReturn) : ''}" placeholder="0"></label>
      </div>
      <p class="hint">${t('companies.feeHelp')}</p>
      <p class="form-error" id="cf-err" hidden></p>
      <div class="btn-row sticky-actions">
        ${c ? `<button type="button" class="btn btn-ghost danger-text" id="cf-del">${icon('trash')}${t('common.delete')}</button>` : `<button type="button" class="btn btn-ghost" data-close>${t('common.cancel')}</button>`}
        <button type="submit" class="btn btn-primary">${icon('check')}${t('common.save')}</button>
      </div>
    </form>`,
  });
  const form = s.el.querySelector('#cf');
  form.querySelectorAll('.swatch').forEach((b) => (b.onclick = () => {
    color = b.dataset.col;
    form.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b));
  }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.elements;
    if (!f.name.value.trim()) {
      const err = form.querySelector('#cf-err'); err.textContent = t('companies.errName'); err.hidden = false; f.name.focus(); return;
    }
    await saveCompany({ ...(c || {}), name: f.name.value.trim(), color, feeDelivered: Number(f.feeDelivered.value) || 0, feeReturn: Number(f.feeReturn.value) || 0 });
    s.close();
    toast(t('companies.saved'));
  };
  const del = form.querySelector('#cf-del');
  if (del) del.onclick = async () => {
    const n = state.parcels.filter((p) => p.companyId === c.id).length;
    const msg = n ? t('companies.deleteWarn', { n, name: c.name }) : t('companies.deleteConfirm');
    if (await confirmBox(msg, { ok: t('common.delete'), danger: true })) {
      await deleteCompany(c.id);
      s.close();
      toast(t('companies.deleted'));
    }
  };
}
