// Point de départ de l'application : navigation, langue, thème, rappels.
import { t, setLang, getLang, fmtTime } from './i18n.js';
import { esc, ACTIVE } from './utils.js';
import { icon, openSheet, closeAllSheets, buzz } from './ui.js';
import { state, init, subscribe, loadDemo, updateParcel, localHasData, copyLocalToCloud, DEFAULT_SETTINGS } from './store.js';
import * as storage from './storage.js';
import { cloudEnabled, initFirebase, cloudStorageFor } from './firebase.js';
import { mountLogin } from './views/login.js';
import { callParcel, whatsappParcel } from './parcel-actions.js';
import { onInstallChange } from './install.js';
import * as today from './views/today.js';
import * as companies from './views/companies.js';
import * as report from './views/report.js';
import * as history from './views/history.js';
import * as settings from './views/settings.js';
import * as mock from './views/mockups.js';

const ROUTES = {
  today: { view: today, title: 'nav.today', tab: true },
  companies: { view: companies, title: 'nav.companies', tab: true },
  report: { view: report, title: 'nav.report', tab: true },
  history: { view: history, title: 'nav.history', tab: true },
  reglages: { view: settings, title: 'nav.settings', back: 'today' },
  'mock-login': { view: mock.login, title: 'mock.login', back: 'reglages' },
  'mock-scan': { view: mock.scan, title: 'mock.scan', back: 'reglages' },
  'mock-admin': { view: mock.admin, title: 'mock.admin', back: 'reglages' },
  'mock-expired': { view: mock.expired, title: 'mock.expired', back: 'reglages' },
};

let current = null;
let lastTab = 'today';
let renderedLang = null;

const $ = (s) => document.querySelector(s);

function routeName() {
  const r = location.hash.replace(/^#\/?/, '');
  return ROUTES[r] ? r : 'today';
}

function applyTheme() {
  const th = state.settings.theme;
  if (th === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', th);
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#111214' : '#EA580C');
}

function renderShell() {
  document.title = 'Rapido';
  $('#gear').setAttribute('aria-label', t('nav.settings'));
  $('#back').setAttribute('aria-label', t('common.back'));
  $('#tabbar').innerHTML = [
    ['today', 'box'], ['companies', 'building'], ['report', 'chart'], ['history', 'history'],
  ].map(([r, ic]) => `<a href="#${r}" data-r="${r}">${icon(ic)}<span>${t('nav.' + r)}</span></a>`).join('');
}

function show() {
  const name = routeName();
  const route = ROUTES[name];
  closeAllSheets();
  if (route.tab) lastTab = name;
  current = { name, route };
  $('#title').textContent = t(route.title);
  $('#back').hidden = !route.back;
  $('#gear').hidden = name === 'reglages';
  $('#brand').hidden = !!route.back;
  document.body.dataset.route = name;
  $('#tabbar').querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.r === name));
  const main = $('#view');
  main.innerHTML = '';
  main.className = 'view view-' + name;
  route.view.mount(main);
  window.scrollTo(0, 0);
}

function onStoreChange() {
  applyTheme();
  if (state.settings.lang !== renderedLang) {
    renderedLang = state.settings.lang;
    setLang(renderedLang);
    renderShell();
    show();
    return;
  }
  current?.route.view.update?.();
}

// ---------- Rappels : vérifiés toutes les 15 secondes ----------
const shownReminders = new Set();
function checkReminders() {
  const now = Date.now();
  state.parcels
    .filter((p) => p.reminderAt && !p.reminderDone && ACTIVE.includes(p.status) && new Date(p.reminderAt).getTime() <= now && !shownReminders.has(p.id))
    .forEach((p) => {
      shownReminders.add(p.id);
      buzz();
      const s = openSheet({
        title: `⏰ ${t('reminder.title')} ${fmtTime(p.reminderAt)}`,
        className: 'sheet-small reminder-alert',
        body: `
          <p class="big-text">${esc(t('reminder.text', { name: p.clientName || p.phone, commune: p.commune || '' }))}</p>
          ${p.note ? `<p class="p-note">${icon('note')}<span>${esc(p.note)}</span></p>` : ''}
          <div class="act-row act-main">
            <button class="btn btn-call" data-a="call">${icon('phone')}${t('today.call')}</button>
            <button class="btn btn-wa" data-a="wa">${icon('chat')}${t('today.whatsapp')}</button>
          </div>
          <button class="btn btn-ghost btn-block" data-close>${t('reminder.ok')}</button>`,
        onClose: () => { updateParcel(p.id, { reminderDone: true }); shownReminders.delete(p.id); },
      });
      s.el.querySelector('[data-a="call"]').onclick = () => { s.close(); callParcel(p.id); };
      s.el.querySelector('[data-a="wa"]').onclick = () => { s.close(); whatsappParcel(p.id); };
    });
}

// ---------- Premier lancement : proposer les exemples ----------
async function firstLaunchWelcome() {
  const canCopy = storage.isCloud() && (await localHasData().catch(() => false));
  const s = openSheet({
    className: 'sheet-small welcome',
    body: `
      <div class="welcome-logo">${icon('box')}</div>
      <h2>${t('welcome.title')}</h2>
      <p class="muted">${t('welcome.text')}</p>
      <div class="seg" id="w-lang"><button data-v="fr" class="${getLang() === 'fr' ? 'on' : ''}">Français</button><button data-v="ar" class="${getLang() === 'ar' ? 'on' : ''}">العربية</button></div>
      ${canCopy ? `<button class="btn btn-primary btn-block" id="w-copy">${icon('download')}${t('welcome.copy')}</button>` : ''}
      <button class="btn ${canCopy ? 'btn-soft' : 'btn-primary'} btn-block" id="w-demo">${icon('download')}${t('welcome.demo')}</button>
      <button class="btn btn-ghost btn-block" data-close>${t('welcome.empty')}</button>`,
  });
  s.el.querySelector('#w-lang').onclick = async (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    s.close();
    const { saveSettings } = await import('./store.js');
    await saveSettings({ lang: b.dataset.v });
    setTimeout(firstLaunchWelcome, 250);
  };
  s.el.querySelector('#w-demo').onclick = async () => { s.close(); await loadDemo(); };
  const copy = s.el.querySelector('#w-copy');
  if (copy) copy.onclick = async () => { s.close(); await copyLocalToCloud(); };
}

// Langue avant la connexion : celle gardée dans le téléphone
async function localLang() {
  try { return (await storage.local.getSettings())?.lang || 'fr'; } catch { return 'fr'; }
}

async function showLogin() {
  setLang(await localLang());
  document.body.dataset.route = 'login';
  $('#title').textContent = 'Rapido';
  $('#gear').hidden = true;
  $('#back').hidden = true;
  $('#tabbar').innerHTML = '';
  mountLogin($('#view'), {
    onLang: async (lang) => {
      const s = (await storage.local.getSettings()) || { ...DEFAULT_SETTINGS };
      await storage.local.saveSettings({ ...s, lang });
      showLogin();
    },
  });
}

async function start() {
  if (cloudEnabled()) {
    let user;
    try {
      user = await initFirebase();
    } catch (err) {
      setLang(await localLang());
      $('#view').innerHTML = `<div class="empty">${icon('globe')}<p>${t('auth.loadFail')}</p><button class="btn btn-primary" onclick="location.reload()">${t('auth.retry')}</button></div>`;
      return;
    }
    if (!user) { await showLogin(); registerSW(); return; }
    storage.useBackend(cloudStorageFor(user.uid));
  }
  try {
    await init();
  } catch (err) {
    document.getElementById('view').innerHTML = `<div class="empty"><p>Erreur de stockage : ${esc(err && err.message)}</p></div>`;
    return;
  }
  renderedLang = state.settings.lang;
  setLang(renderedLang);
  applyTheme();
  renderShell();

  $('#back').onclick = () => { location.hash = '#' + (current.route.back === 'today' ? lastTab : current.route.back); };
  window.addEventListener('hashchange', show);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  subscribe(onStoreChange);
  onInstallChange(() => current?.route.view.update?.());

  show();
  if (state.firstLaunch) firstLaunchWelcome();

  checkReminders();
  setInterval(checkReminders, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); current?.route.view.update?.(); } });

  registerSW();
}

function registerSW() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

start();
