// Écran de connexion : numéro de téléphone + mot de passe (Firebase)
import { t, getLang } from '../i18n.js';
import { esc } from '../utils.js';
import { icon } from '../ui.js';
import { signIn, signUp, isValidPhone, authErrorKey } from '../firebase.js';

let mode = 'signin';

export function mountLogin(el, { onLang }) {
  const draw = () => {
    el.innerHTML = `
    <div class="auth">
      <div class="logo-big">${icon('box')}</div>
      <h2>${t('auth.title')}</h2>
      <p class="muted">${t('auth.sub')}</p>
      <div class="seg" id="a-lang">
        <button data-v="fr" class="${getLang() === 'fr' ? 'on' : ''}">Français</button>
        <button data-v="ar" class="${getLang() === 'ar' ? 'on' : ''}">العربية</button>
      </div>
      <div class="seg" id="a-mode">
        <button data-m="signin" class="${mode === 'signin' ? 'on' : ''}">${t('auth.signin')}</button>
        <button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">${t('auth.signup')}</button>
      </div>
      <form id="a-form" class="form" novalidate>
        ${mode === 'signup' ? `<label class="field"><span>${t('auth.name')}</span><input name="name" autocomplete="name" placeholder="${esc(t('auth.namePh'))}"></label>` : ''}
        <label class="field"><span>${t('mock.phone')}</span>
          <div class="phone-input" dir="ltr"><span class="cc">🇩🇿 +213</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="0555 12 34 56"></div>
        </label>
        <label class="field"><span>${t('auth.password')}</span>
          <div class="pass-input">
            <input name="password" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="${esc(t('auth.passwordPh'))}">
            <button type="button" class="icon-btn" id="a-eye" aria-label="${esc(t('auth.show'))}">${icon('eye')}</button>
          </div>
        </label>
        <p class="form-error" id="a-err" hidden></p>
        <button type="submit" class="btn btn-primary btn-block" id="a-go">${icon('lock')}${mode === 'signup' ? t('auth.create') : t('auth.signin')}</button>
      </form>
      <p class="hint center">${mode === 'signin' ? t('auth.forgot') : t('auth.signupInfo')}</p>
    </div>`;

    el.querySelector('#a-lang').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) onLang(b.dataset.v); };
    el.querySelector('#a-mode').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { mode = b.dataset.m; draw(); } };
    const form = el.querySelector('#a-form');
    el.querySelector('#a-eye').onclick = () => {
      const p = form.elements.password;
      p.type = p.type === 'password' ? 'text' : 'password';
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = form.elements;
      const err = el.querySelector('#a-err');
      const fail = (key) => { err.textContent = t(key); err.hidden = false; };
      err.hidden = true;
      if (!isValidPhone(f.phone.value)) return fail('auth.errPhone');
      if (f.password.value.length < 6) return fail('auth.errWeak');
      const btn = el.querySelector('#a-go');
      btn.disabled = true;
      btn.textContent = t('auth.wait');
      try {
        if (mode === 'signup') await signUp(f.phone.value, f.password.value, f.name.value.trim());
        else await signIn(f.phone.value, f.password.value);
        location.hash = '';
        location.reload();
      } catch (ex) {
        fail(authErrorKey(ex));
        btn.disabled = false;
        btn.innerHTML = `${icon('lock')}${mode === 'signup' ? t('auth.create') : t('auth.signin')}`;
      }
    };
  };
  draw();
}
