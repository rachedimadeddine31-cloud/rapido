// Guide pas à pas : montre au nouveau livreur où appuyer, une étape à la fois.
// Une zone éclairée + une flèche montrent le bouton. Le reste de l'écran est
// assombri et bloqué, sauf pendant qu'un formulaire est ouvert.
import { t, getLang } from './i18n.js';
import { state, saveSettings } from './store.js';

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M5 12l7-7 7 7"/></svg>';

// type : 'card' (au centre), 'next' (montre un endroit, bouton Suivant),
//        'tap' (il faut toucher l'endroit montré), 'wait' (formulaire ouvert)
function buildSteps() {
  const S = [
    { id: 'hello', type: 'card', text: 'tour.hello', lang: true },
    { id: 'gear', type: 'tap', target: '#gear', text: 'tour.gear' },
    { id: 'lang', type: 'next', target: '[data-tour="lang"]', text: 'tour.lang' },
    { id: 'wa', type: 'next', target: '[data-tour="wa"]', text: 'tour.wa' },
    { id: 'miss', type: 'next', target: '[data-tour="miss"]', text: 'tour.miss' },
    { id: 'back', type: 'tap', target: '#back', text: 'tour.back' },
    { id: 'tabCo', type: 'tap', target: '.tabbar [data-r="companies"]', text: 'tour.tabCo' },
    { id: 'addCo', type: 'tap', target: '#c-add', text: 'tour.addCo' },
    { id: 'formCo', type: 'wait', text: 'tour.formCo', after: () => (state.companies.length ? null : 'addCo') },
    { id: 'listCo', type: 'next', target: '#c-list', text: 'tour.listCo' },
    { id: 'tabToday', type: 'tap', target: '.tabbar [data-r="today"]', text: 'tour.tabToday' },
    { id: 'addP', type: 'tap', target: '#t-add', text: 'tour.addP', when: () => state.companies.length > 0 },
    { id: 'formP', type: 'wait', text: 'tour.formP', when: () => state.companies.length > 0 },
    { id: 'card', type: 'next', target: '#t-list .parcel', text: 'tour.card' },
    { id: 'sum', type: 'next', target: '#t-sum', text: 'tour.sum' },
    { id: 'report', type: 'next', target: '.tabbar [data-r="report"]', text: 'tour.report' },
    { id: 'history', type: 'next', target: '.tabbar [data-r="history"]', text: 'tour.history' },
    { id: 'end', type: 'card', text: 'tour.end', last: true },
  ];
  return S;
}

let steps = [];
let idx = -1;
let el = null;
let raf = 0;
let waitTimer = 0;
let onDone = null;

const $ = (s) => document.querySelector(s);
const visible = (n) => n && n.getClientRects().length > 0;

export const isTourRunning = () => !!el;

export function startTour({ done } = {}) {
  if (el) return;
  onDone = done || null;
  steps = buildSteps();
  el = document.createElement('div');
  el.className = 'tour';
  el.innerHTML = `
    <div class="tour-dim"></div>
    <div class="tour-hole"></div>
    <div class="tour-arrow">${ARROW}</div>
    <div class="tour-bubble" role="dialog" aria-live="polite">
      <div class="tour-count"></div>
      <div class="tour-text"></div>
      <div class="tour-extra"></div>
      <div class="tour-btns">
        <button type="button" class="btn btn-ghost tour-skip"></button>
        <button type="button" class="btn btn-primary tour-next"></button>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('.tour-skip').onclick = () => finish();
  el.querySelector('.tour-next').onclick = () => (steps[idx].last ? finish() : go(idx + 1));
  document.addEventListener('click', guard, true);
  if (location.hash.replace('#', '') !== 'today') location.hash = '#today';
  go(0);
  loop();
}

function finish() {
  if (!el) return;
  cancelAnimationFrame(raf);
  clearInterval(waitTimer);
  document.removeEventListener('click', guard, true);
  el.remove();
  el = null;
  document.body.classList.remove('tour-wait');
  saveSettings({ tourDone: true });
  onDone && onDone();
}

// Bloque les touchers ailleurs que sur le bouton montré (étapes « tap »)
// ou ailleurs que sur la bulle (étapes « next » et « card »).
function guard(e) {
  const step = steps[idx];
  if (!step || step.type === 'wait') return;
  if (e.target.closest('.tour-bubble')) return;
  const target = step.target && $(step.target);
  if (step.type === 'tap' && target && target.contains(e.target)) {
    setTimeout(() => go(idx + 1), 350);
    return;
  }
  e.preventDefault();
  e.stopPropagation();
}

function go(i, tries = 0) {
  if (!el) return;
  clearInterval(waitTimer);
  if (i >= steps.length) return finish();
  const step = steps[i];
  if (step.when && !step.when()) return go(i + 1);
  idx = i;
  // L'endroit à montrer peut mettre un instant à apparaître (changement d'écran)
  if (step.target && !visible($(step.target))) {
    if (tries < 15) { el.dataset.mode = 'hidden'; setTimeout(() => go(i, tries + 1), 150); return; }
    return go(i + 1);
  }
  el.dataset.mode = step.type;
  document.body.classList.toggle('tour-wait', step.type === 'wait');
  render();
  const target = step.target && $(step.target);
  if (target && !target.closest('.topbar, .tabbar, .fab') && !target.classList.contains('fab')) {
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  if (step.type === 'wait') watchForms(step);
}

// Pendant un formulaire : on attend qu'il soit fermé (enregistré ou annulé)
function watchForms(step) {
  let seen = false;
  let quiet = 0;
  const started = Date.now();
  waitTimer = setInterval(() => {
    const open = document.querySelectorAll('#overlays .sheet-backdrop').length > 0;
    if (open) { seen = true; quiet = 0; return; }
    quiet += 200;
    if ((seen && quiet >= 800) || (!seen && Date.now() - started > 4000)) {
      clearInterval(waitTimer);
      const back = step.after && step.after();
      const j = back ? steps.findIndex((s) => s.id === back) : -1;
      go(j >= 0 ? j : idx + 1);
    }
  }, 200);
}

function render() {
  const step = steps[idx];
  const counted = steps.filter((s) => s.type !== 'wait');
  const n = counted.indexOf(step);
  el.querySelector('.tour-count').textContent = step.type === 'wait' || n < 0 ? '' : `\u2066${n + 1} / ${counted.length}\u2069`;
  el.querySelector('.tour-text').innerHTML = t(step.text);
  const next = el.querySelector('.tour-next');
  const skip = el.querySelector('.tour-skip');
  next.hidden = step.type === 'tap' || step.type === 'wait';
  next.textContent = step.last ? t('tour.finish') : step.id === 'hello' ? t('tour.start') : t('tour.next');
  skip.hidden = !!step.last;
  skip.textContent = step.id === 'hello' ? t('tour.skipAll') : t('tour.skip');
  const extra = el.querySelector('.tour-extra');
  if (step.lang) {
    const L = getLang();
    extra.innerHTML = `<div class="seg"><button type="button" data-v="fr" class="${L === 'fr' ? 'on' : ''}">Français</button><button type="button" data-v="ar" lang="ar" class="${L === 'ar' ? 'on' : ''}">العربية</button></div>`;
    extra.querySelector('.seg').onclick = async (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      await saveSettings({ lang: b.dataset.v });
      render();
    };
  } else {
    extra.innerHTML = '';
  }
  place();
}

// Place la zone éclairée, la flèche et la bulle (appelé à chaque image)
function place() {
  if (!el) return;
  const step = steps[idx];
  const hole = el.querySelector('.tour-hole');
  const arrow = el.querySelector('.tour-arrow');
  const bubble = el.querySelector('.tour-bubble');
  const target = step && step.target && $(step.target);
  if (!target || step.type === 'card' || step.type === 'wait') {
    hole.style.cssText = 'display:none';
    arrow.style.cssText = 'display:none';
    bubble.style.cssText = '';
    return;
  }
  const r = target.getBoundingClientRect();
  const H = innerHeight;
  const pad = 6;
  // une grande liste : on n'éclaire que le haut visible
  const top = Math.max(r.top, 0) - pad;
  const bottom = Math.min(r.bottom, H) + pad;
  const h = Math.min(bottom - top, H * 0.42);
  hole.style.cssText = `display:block;left:${r.left - pad}px;top:${top}px;width:${r.width + pad * 2}px;height:${h}px`;
  const cx = r.left + r.width / 2;
  const below = top + h / 2 < H / 2; // la bulle va sous l'endroit montré
  const aw = 40;
  const ax = Math.min(Math.max(cx - aw / 2, 8), innerWidth - aw - 8);
  if (below) {
    arrow.style.cssText = `display:block;left:${ax}px;top:${top + h + 4}px`;
    bubble.style.cssText = `top:${top + h + 50}px`;
    arrow.classList.remove('down');
  } else {
    arrow.style.cssText = `display:block;left:${ax}px;top:${top - 4 - aw}px`;
    bubble.style.cssText = `bottom:${H - top + 50}px`;
    arrow.classList.add('down');
  }
}

function loop() {
  place();
  raf = requestAnimationFrame(loop);
}

// À lancer pour un nouveau compte (rien encore dedans)
export function shouldStartTour() {
  return !state.settings.tourDone && !state.companies.length && !state.parcels.length;
}
