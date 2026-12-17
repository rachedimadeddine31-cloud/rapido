// Écrans en MAQUETTE (visuels seulement, aucune vraie logique)
import { t, fmtDate } from '../i18n.js';
import { esc, addDays } from '../utils.js';
import { icon, toast } from '../ui.js';
import { pickPhotoThenForm } from '../parcel-actions.js';

const banner = () => `<div class="mock-banner">${icon('eye')}${t('common.mockup')}</div>`;
const notReal = () => toast(t('mock.notReal'));

// ---------- 1. Connexion par téléphone + code SMS ----------
export const login = {
  mount(el) {
    let step = 1;
    let phone = '';
    const draw = () => {
      el.innerHTML = `${banner()}
      <div class="mock-auth">
        <div class="logo-big">${icon('box')}</div>
        ${step === 1 ? `
          <h2>${t('mock.loginTitle')}</h2>
          <p class="muted">${t('mock.loginSub')}</p>
          <label class="field"><span>${t('mock.phone')}</span>
            <div class="phone-input" dir="ltr"><span class="cc">🇩🇿 +213</span><input id="m-phone" type="tel" inputmode="tel" placeholder="555 12 34 56" value="${esc(phone)}"></div>
          </label>
          <button class="btn btn-primary btn-block" id="m-send">${icon('sms')}${t('mock.sendCode')}</button>
          <p class="hint center">${t('mock.terms')}</p>` : `
          <h2>${t('mock.codeTitle')}</h2>
          <p class="muted">${t('mock.codeSub', { p: '+213 ' + esc(phone || '555 12 34 56') })}</p>
          <div class="otp" dir="ltr">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="1" data-i="${i}" aria-label="${i + 1}">`).join('')}</div>
          <button class="btn btn-primary btn-block" id="m-verify">${icon('check')}${t('mock.verify')}</button>
          <button class="link-btn center-block" disabled>${t('mock.resend')}</button>
          <button class="link-btn center-block" id="m-back">${t('mock.changeNumber')}</button>`}
      </div>`;
      if (step === 1) {
        el.querySelector('#m-send').onclick = () => { phone = el.querySelector('#m-phone').value; step = 2; draw(); };
      } else {
        const boxes = [...el.querySelectorAll('.otp input')];
        boxes.forEach((b, i) => b.addEventListener('input', () => { b.value = b.value.replace(/\D/g, ''); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); }));
        boxes[0].focus();
        el.querySelector('#m-verify').onclick = notReal;
        el.querySelector('#m-back').onclick = () => { step = 1; draw(); };
      }
    };
    draw();
  },
};

// ---------- 2. Lecture du bordereau par photo ----------
export const scan = {
  mount(el) {
    el.innerHTML = `${banner()}
    <div class="mock-scan">
      <h2>${t('mock.scanTitle')}</h2>
      <p class="muted">${t('mock.scanSub')}</p>
      <div class="scan-frame">
        <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>
        <div class="fake-slip">
          <div class="slip-head"><b>YALIDINE</b><span>YAL-482915</span></div>
          <div class="slip-line w80"></div><div class="slip-line w60"></div><div class="slip-line w70"></div>
          <div class="slip-bar"></div>
        </div>
        <div class="scan-line"></div>
      </div>
      <button class="btn btn-primary btn-block" id="m-photo">${icon('camera')}${t('mock.takePhoto')}</button>
      <p class="hint center">${t('add.autoSoon')}</p>
    </div>`;
    el.querySelector('#m-photo').onclick = pickPhotoThenForm;
  },
};

// ---------- 3. Espace administrateur ----------
const DRIVERS = [
  { name: 'Amine B.', phone: '0555 21 43 65', wilaya: 'Oran', active: true, days: 18, parcels: 34 },
  { name: 'Yacine K.', phone: '0661 09 87 12', wilaya: 'Alger', active: true, days: 25, parcels: 41 },
  { name: 'Sofiane M.', phone: '0770 33 22 11', wilaya: 'Oran', active: false, days: -3, parcels: 0 },
  { name: 'Rachid T.', phone: '0558 76 54 32', wilaya: 'Sétif', active: true, days: 6, parcels: 27 },
  { name: 'Nassim H.', phone: '0699 12 12 90', wilaya: 'Blida', active: true, days: 29, parcels: 38 },
  { name: 'Walid A.', phone: '0540 88 41 07', wilaya: 'Oran', active: false, days: -12, parcels: 0 },
];

export const admin = {
  mount(el) {
    const list = DRIVERS.map((d) => ({ ...d }));
    const draw = () => {
      const active = list.filter((d) => d.active).length;
      const perDay = list.reduce((s, d) => s + d.parcels, 0);
      el.innerHTML = `${banner()}
      <div class="tiles3">
        <div class="tile mini"><b>${list.length}</b><span>${t('mock.registered')}</span></div>
        <div class="tile mini c-ok"><b>${active}</b><span>${t('mock.active')}</span></div>
        <div class="tile mini c-rate"><b>${perDay}</b><span>${t('mock.perDay')}</span></div>
      </div>
      <h3 class="sec-title">${t('mock.drivers')}</h3>
      <div class="list">${list.map((d, i) => `
        <div class="card driver ${d.active ? '' : 'off'}">
          <span class="c-dot" style="--c:${d.active ? '#16A34A' : '#94A3B8'}">${esc(d.name[0])}</span>
          <span class="c-info">
            <b>${esc(d.name)}</b>
            <small class="muted" dir="ltr">${esc(d.phone)} · ${esc(d.wilaya)}</small>
            <span class="badge ${d.active ? 'b-delivered' : 'b-returned'}">${d.active
              ? t('mock.subActive', { d: fmtDate(addDays(new Date(), d.days), { day: 'numeric', month: 'short' }) })
              : t('mock.subExpired', { d: fmtDate(addDays(new Date(), d.days), { day: 'numeric', month: 'short' }) })}</span>
          </span>
          <button class="btn ${d.active ? 'btn-ghost danger-text' : 'btn-primary'} btn-sm" data-i="${i}">${d.active ? t('mock.block') : t('mock.activate')}</button>
        </div>`).join('')}</div>
      <button class="btn btn-soft btn-block" id="m-add">${icon('plus')}${t('mock.addDriver')}</button>`;
      el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const d = list[+b.dataset.i]; d.active = !d.active; d.days = d.active ? 30 : -1; draw(); }));
      el.querySelector('#m-add').onclick = notReal;
    };
    draw();
  },
};

// ---------- 4. Abonnement expiré ----------
export const expired = {
  mount(el) {
    el.innerHTML = `${banner()}
    <div class="mock-expired">
      <div class="lock-circle">${icon('lock')}</div>
      <h2>${t('mock.expiredTitle')}</h2>
      <p class="muted">${t('mock.expiredSub')}</p>
      <div class="price-card"><span>${t('mock.priceLabel')}</span><b>${t('mock.price')}</b></div>
      <button class="btn btn-wa btn-block" id="m-c1">${icon('chat')}${t('mock.contactWa')}</button>
      <button class="btn btn-call btn-block" id="m-c2">${icon('phone')}${t('mock.contactCall')}</button>
    </div>`;
    el.querySelector('#m-c1').onclick = notReal;
    el.querySelector('#m-c2').onclick = notReal;
  },
};
