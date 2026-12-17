// Écran « Réglages »
import { t } from '../i18n.js';
import { esc } from '../utils.js';
import { icon, confirmBox, toast } from '../ui.js';
import { state, saveSettings, wipeAll, DEFAULT_SETTINGS } from '../store.js';
import { startTour } from '../tour.js';
import { openCategoriesManager, catName } from '../expenses.js';
import { canInstall, promptInstall, isStandalone, isIos } from '../install.js';
import { isCloud } from '../storage.js';
import { currentUser, signOut, userPhone } from '../firebase.js';

let root;
export const VERSION = '1.3.0';

export function mount(el) {
  root = el;
  const s = state.settings;
  const user = isCloud() ? currentUser() : null;
  root.innerHTML = `
    ${user ? `<section class="set-sec">
      <h3>${icon('users')}${t('auth.account')}</h3>
      <p class="acc-name">${esc(user.displayName || '')}</p>
      <p class="muted" dir="ltr">${esc(userPhone(user))}</p>
      <p class="ok-line">${icon('check')}${t('auth.synced')}</p>
      <button class="btn btn-ghost btn-block" id="s-logout">${icon('lock')}${t('auth.logout')}</button>
    </section>` : ''}
    <section class="set-sec" data-tour="lang">
      <h3>${icon('globe')}${t('settings.language')}</h3>
      <div class="seg" id="s-lang">
        <button data-v="fr">Français</button>
        <button data-v="ar" lang="ar">العربية</button>
      </div>
    </section>

    <section class="set-sec">
      <h3>${icon('sun')}${t('settings.theme')}</h3>
      <div class="seg" id="s-theme">
        <button data-v="light">${t('settings.light')}</button>
        <button data-v="dark">${t('settings.dark')}</button>
        <button data-v="auto">${t('settings.auto')}</button>
      </div>
    </section>

    <section class="set-sec" data-tour="wa">
      <h3>${icon('chat')}${t('settings.waTemplate')}</h3>
      <label class="field"><span>Français</span><textarea id="s-wa-fr" rows="3">${esc(s.waTemplateFr)}</textarea></label>
      <label class="field"><span lang="ar">العربية</span><textarea id="s-wa-ar" rows="3" dir="rtl" lang="ar">${esc(s.waTemplateAr)}</textarea></label>
      <p class="hint">${t('settings.waHelp')} <code>{client}</code> <code>{societe}</code> <code>{montant}</code></p>
      <button class="link-btn" id="s-wa-reset">${t('settings.waReset')}</button>
    </section>

    <section class="set-sec" data-tour="miss">
      <h3>${icon('phoneOff')}${t('settings.missed')}</h3>
      <div class="stepper">
        <button class="icon-btn big" id="s-miss-minus" aria-label="-">−</button>
        <b id="s-miss">${s.missedCallsBeforeReturn}</b>
        <button class="icon-btn big" id="s-miss-plus" aria-label="+">+</button>
      </div>
      <p class="hint">${t('settings.missedHelp')}</p>
    </section>

    <section class="set-sec">
      <h3>${icon('tag')}${t('report.categories')}</h3>
      <p class="muted" id="s-cats"></p>
      <button class="btn btn-soft btn-block" id="s-cats-btn">${icon('edit')}${t('report.manageCats')}</button>
    </section>

    <section class="set-sec">
      <h3>${icon('eye')}${t('settings.help')}</h3>
      <button class="btn btn-primary btn-block" id="s-tour">${icon('eye')}${t('settings.tour')}</button>
    </section>

    <section class="set-sec">
      <h3>${icon('download')}${t('settings.install')}</h3>
      <div id="s-install"></div>
    </section>

    <section class="set-sec">
      <h3>${icon('box')}${t('settings.data')}</h3>
      <p class="hint">${t(user ? 'settings.dataInfoCloud' : 'settings.dataInfo')}</p>
      <button class="btn btn-danger btn-block" id="s-wipe">${icon('trash')}${t('settings.wipe')}</button>
    </section>

    <section class="set-sec">
      <h3>${icon('eye')}${t('settings.mockups')}</h3>
      <p class="hint">${t('settings.mockupsInfo')}</p>
      <div class="link-list">
        <a href="#mock-login" class="link-card">${icon('sms')}<span>${t('mock.login')}</span>${icon('chevR', 'flip-rtl')}</a>
        <a href="#mock-scan" class="link-card">${icon('camera')}<span>${t('mock.scan')}</span>${icon('chevR', 'flip-rtl')}</a>
        <a href="#mock-admin" class="link-card">${icon('shield')}<span>${t('mock.admin')}</span>${icon('chevR', 'flip-rtl')}</a>
        <a href="#mock-expired" class="link-card">${icon('lock')}<span>${t('mock.expired')}</span>${icon('chevR', 'flip-rtl')}</a>
      </div>
    </section>

    <p class="version">Rapido · ${t('settings.version', { v: VERSION })}</p>`;

  root.querySelector('#s-lang').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) saveSettings({ lang: b.dataset.v }); };
  root.querySelector('#s-theme').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) saveSettings({ theme: b.dataset.v }); };

  let timer;
  const saveWa = () => { clearTimeout(timer); timer = setTimeout(() => saveSettings({ waTemplateFr: root.querySelector('#s-wa-fr').value, waTemplateAr: root.querySelector('#s-wa-ar').value }), 400); };
  root.querySelector('#s-wa-fr').addEventListener('input', saveWa);
  root.querySelector('#s-wa-ar').addEventListener('input', saveWa);
  root.querySelector('#s-wa-reset').onclick = async () => {
    root.querySelector('#s-wa-fr').value = DEFAULT_SETTINGS.waTemplateFr;
    root.querySelector('#s-wa-ar').value = DEFAULT_SETTINGS.waTemplateAr;
    await saveSettings({ waTemplateFr: DEFAULT_SETTINGS.waTemplateFr, waTemplateAr: DEFAULT_SETTINGS.waTemplateAr });
    toast(t('settings.saved'));
  };

  const setMiss = (d) => {
    const v = Math.min(10, Math.max(1, (state.settings.missedCallsBeforeReturn || 3) + d));
    saveSettings({ missedCallsBeforeReturn: v });
  };
  root.querySelector('#s-miss-minus').onclick = () => setMiss(-1);
  root.querySelector('#s-miss-plus').onclick = () => setMiss(1);

  root.querySelector('#s-cats-btn').onclick = openCategoriesManager;
  const lo = root.querySelector('#s-logout');
  if (lo) lo.onclick = async () => {
    if (await confirmBox(t('auth.logoutConfirm'), { ok: t('auth.logout') })) { await signOut(); location.hash = ''; location.reload(); }
  };

  root.querySelector('#s-tour').onclick = () => startTour();
  root.querySelector('#s-wipe').onclick = async () => {
    if (!(await confirmBox(t('settings.wipeConfirm'), { ok: t('settings.wipe'), danger: true }))) return;
    if (!(await confirmBox(t('settings.wipeConfirm2'), { ok: t('settings.wipeYes'), danger: true }))) return;
    await wipeAll();
    toast(t('settings.wiped'));
  };

  update();
}

export function update() {
  if (!root) return;
  const s = state.settings;
  root.querySelectorAll('#s-lang [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === s.lang));
  root.querySelectorAll('#s-theme [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === s.theme));
  root.querySelector('#s-miss').textContent = s.missedCallsBeforeReturn;
  root.querySelector('#s-cats').textContent = state.categories.map((c) => `${c.icon || ''} ${catName(c)}`).join(' · ') || '—';

  const inst = root.querySelector('#s-install');
  if (isStandalone()) {
    inst.innerHTML = `<p class="ok-line">${icon('check')}${t('settings.installed')}</p>`;
  } else {
    inst.innerHTML = `
      ${canInstall() ? `<button class="btn btn-primary btn-block" id="s-inst">${icon('download')}${t('settings.installBtn')}</button>` : ''}
      <div class="guide ${isIos() ? 'first' : ''}">
        <h4>iPhone (Safari)</h4>
        <ol><li>${t('install.ios1')}</li><li>${t('install.ios2')}</li><li>${t('install.ios3')}</li></ol>
      </div>
      <div class="guide">
        <h4>Android (Chrome)</h4>
        <ol><li>${t('install.and1')}</li><li>${t('install.and2')}</li><li>${t('install.and3')}</li></ol>
      </div>`;
    const b = inst.querySelector('#s-inst');
    if (b) b.onclick = promptInstall;
  }
}
