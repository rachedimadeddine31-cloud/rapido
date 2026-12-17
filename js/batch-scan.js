// « Scanner plusieurs colis » : on prend les photos des bordereaux à la suite,
// Rapido les lit en arrière-plan (une à la fois), puis on vérifie la liste et
// on enregistre tout. Les photos sont effacées dès qu'elles sont lues.
import { t, money } from './i18n.js';
import { esc, dayKey, prettyPhone } from './utils.js';
import { icon, openSheet, confirmBox, toast } from './ui.js';
import { state, saveParcel, companyById } from './store.js';

const FIELDS = ['clientName', 'phone', 'phone2', 'amount', 'wilaya', 'commune', 'address', 'tracking'];

export function openBatchScan({ openParcelForm }) {
  const items = []; // { n, status: wait|reading|done|fail|saved, blob, found, text }
  let counter = 0;
  let batchCompany = state.companies.length === 1 ? state.companies[0].id : '';
  let stream = null;
  let busy = false;
  let closing = false;
  let view = 'camera';

  const s = openSheet({
    className: 'sheet-full batch',
    body: `
      <div class="bs-top">
        <button type="button" class="icon-btn" id="bs-close" aria-label="${esc(t('common.close'))}">${icon('x')}</button>
        <b>${t('batch.title')}</b>
        <span class="bs-count" id="bs-count"></span>
      </div>
      <div class="bs-cam" id="bs-cam">
        <video id="bs-video" playsinline muted autoplay></video>
        <div class="bs-frame"><i></i><i></i><i></i><i></i></div>
        <div class="bs-flash" id="bs-flash"></div>
        <p class="bs-tip" id="bs-tip">${t('batch.tip')}</p>
        <div class="bs-nocam" id="bs-nocam" hidden>
          ${icon('camera')}
          <p>${t('batch.noCam')}</p>
        </div>
        <div class="bs-controls">
          <label class="bs-gal">${icon('image')}<span>${t('batch.gallery')}</span><input type="file" accept="image/*" multiple id="bs-files" hidden></label>
          <button type="button" class="bs-shutter" id="bs-shot" aria-label="${esc(t('batch.shoot'))}"><i></i></button>
          <button type="button" class="bs-done" id="bs-done">${icon('check')}<span>${t('batch.done')}</span></button>
        </div>
      </div>
      <div class="bs-review" id="bs-review" hidden>
        <div class="field">
          <span>${t('batch.company')}</span>
          <div class="company-pick" id="bs-co">
            ${state.companies.map((c) => `<button type="button" class="cpick" data-cid="${c.id}" style="--c:${c.color}"><i></i>${esc(c.name)}</button>`).join('')}
          </div>
          <small class="hint">${t('batch.companyHelp')}</small>
        </div>
        <div id="bs-list" class="bs-list"></div>
        <div class="btn-row sticky-actions">
          <button type="button" class="btn btn-ghost" id="bs-more">${icon('camera')}${t('batch.more')}</button>
          <button type="button" class="btn btn-primary" id="bs-save"></button>
        </div>
      </div>`,
    onClose: () => { closing = true; stopCam(); items.forEach((it) => { it.blob = null; }); },
  });
  const $ = (q) => s.el.querySelector(q);

  // ---------- Appareil photo ----------
  async function startCam() {
    if (stream || closing) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (closing) return stopCam();
      $('#bs-video').srcObject = stream;
      $('#bs-nocam').hidden = true;
      $('#bs-shot').disabled = false;
    } catch {
      $('#bs-nocam').hidden = false;
      $('#bs-shot').disabled = true;
    }
  }
  function stopCam() {
    if (stream) stream.getTracks().forEach((tr) => tr.stop());
    stream = null;
  }

  function shoot() {
    const v = $('#bs-video');
    if (!stream || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const fl = $('#bs-flash');
    fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    try { navigator.vibrate && navigator.vibrate(40); } catch {}
    c.toBlob((blob) => { if (blob) add(blob); }, 'image/jpeg', 0.9);
  }

  function add(blob) {
    items.push({ n: ++counter, status: 'wait', blob, found: null, text: '' });
    refresh();
    work();
  }

  // ---------- Lecture en arrière-plan, une photo à la fois ----------
  async function work() {
    if (busy) return;
    busy = true;
    try {
      const { readText } = await import('./ocr.js');
      const { parseBordereau } = await import('./bordereau.js');
      let it;
      while (!closing && (it = items.find((x) => x.status === 'wait'))) {
        it.status = 'reading';
        refresh();
        try {
          it.text = await readText(it.blob);
          it.found = parseBordereau(it.text, state.companies);
          it.status = Object.keys(it.found).length ? 'done' : 'fail';
          if (it.status === 'done') it.dupOf = findDuplicate(it);
        } catch {
          it.status = 'fail';
          it.found = {};
        }
        it.blob = null; // la photo est effacée dès qu'elle est lue
        refresh();
      }
    } catch {
      items.filter((x) => x.status === 'wait' || x.status === 'reading').forEach((x) => { x.status = 'fail'; x.found = {}; x.blob = null; });
      refresh();
    }
    busy = false;
  }

  // Même bordereau déjà scanné (même n° de suivi, ou même téléphone + montant)
  const keyOf = (f) => (f.tracking ? 'T' + f.tracking : f.phone ? 'P' + f.phone + '|' + (Number(f.amount) || 0) : '');
  function findDuplicate(it) {
    const k = keyOf(it.found);
    if (!k) return null;
    const other = items.find((o) => o !== it && o.n < it.n && o.found && o.status !== 'deleted' && keyOf(o.found) === k);
    if (other) return t('batch.photoN', { n: other.n });
    const today = dayKey();
    if (state.parcels.some((p) => p.date === today && keyOf(p) === k)) return t('batch.inList');
    return null;
  }

  // ---------- Vérification ----------
  const companyOf = (it) => (it.found && it.found.companyId) || batchCompany;
  function missing(it) {
    const m = [];
    if (!companyOf(it)) m.push(t('batch.mCompany'));
    if (!it.found || !it.found.phone) m.push(t('batch.mPhone'));
    return m;
  }
  const ready = (it) => it.status === 'done' && !it.dupOf && !missing(it).length;

  function refresh() {
    if (closing) return;
    const active = items.filter((x) => !['saved', 'deleted'].includes(x.status));
    const read = active.filter((x) => x.status === 'done' || x.status === 'fail').length;
    $('#bs-count').textContent = active.length ? t('batch.count', { read, n: active.length }) : '';
    $('#bs-done').disabled = !active.length;
    if (view !== 'review') return;
    $('#bs-co').querySelectorAll('.cpick').forEach((b) => b.classList.toggle('on', b.dataset.cid === batchCompany));
    const list = $('#bs-list');
    if (!active.length) {
      list.innerHTML = `<div class="empty small"><p>${t('batch.empty')}</p></div>`;
    } else {
      list.innerHTML = active.map((it) => {
        const f = it.found || {};
        const co = companyById(companyOf(it));
        const miss = it.status === 'done' ? missing(it) : [];
        const st = it.status === 'wait' || it.status === 'reading' ? 'reading' : it.status === 'fail' ? 'fail' : it.dupOf ? 'dup' : miss.length ? 'warn' : 'ok';
        const ico = { reading: '<span class="spin"></span>', fail: '❌', warn: '⚠️', ok: '✅', dup: '🔁' }[st];
        const line = it.status === 'done'
          ? [f.phone && '\u2066' + prettyPhone(f.phone) + '\u2069', f.amount && money(f.amount), co && esc(co.name), f.commune && esc(f.commune)].filter(Boolean).join(' · ')
          : '';
        const sub = st === 'reading' ? t(it.status === 'wait' ? 'batch.waiting' : 'batch.reading')
          : st === 'fail' ? t('batch.failed')
          : st === 'dup' ? t('batch.dup', { what: it.dupOf })
          : st === 'warn' ? `${t('batch.missing')} ${miss.join(', ')}` : '';
        return `<div class="bs-item st-${st}" data-n="${it.n}">
          <span class="bs-ico">${ico}</span>
          <button type="button" class="bs-main" data-edit="${it.n}" ${st === 'reading' ? 'disabled' : ''}>
            <b>${esc(f.clientName || t('batch.photoN', { n: it.n }))}</b>
            ${line ? `<small>${line}</small>` : ''}
            ${sub ? `<small class="bs-sub">${sub}</small>` : ''}
          </button>
          <button type="button" class="icon-btn" data-del="${it.n}" aria-label="${esc(t('common.delete'))}">${icon('trash')}</button>
        </div>`;
      }).join('');
    }
    const nReady = active.filter(ready).length;
    const save = $('#bs-save');
    save.innerHTML = `${icon('check')}${t('batch.saveAll', { n: nReady })}`;
    save.disabled = !nReady;
  }

  function showReview() {
    view = 'review';
    stopCam();
    $('#bs-cam').hidden = true;
    $('#bs-review').hidden = false;
    refresh();
  }
  function showCamera() {
    view = 'camera';
    $('#bs-review').hidden = true;
    $('#bs-cam').hidden = false;
    startCam();
    refresh();
  }

  function newParcel(it) {
    const f = it.found || {};
    const c = companyById(companyOf(it));
    const p = {
      status: 'todo', noAnswerCount: 0, reminderAt: null, reminderDone: false, postponedTo: null, postponedAt: null,
      companyId: c.id, note: '', date: dayKey(), finishedAt: null,
      gain: c.feeDelivered || 0, gainReturn: c.feeReturn || 0,
    };
    FIELDS.forEach((k) => { p[k] = k === 'amount' ? Number(f.amount) || 0 : (f[k] || '').toString().trim(); });
    if (!p.wilaya) {
      const last = [...state.parcels].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
      p.wilaya = last ? last.wilaya || '' : '';
    }
    return p;
  }

  // ---------- Boutons ----------
  $('#bs-shot').onclick = shoot;
  $('#bs-files').onchange = (e) => { [...e.target.files].forEach(add); e.target.value = ''; };
  $('#bs-done').onclick = showReview;
  $('#bs-more').onclick = showCamera;
  $('#bs-co').onclick = (e) => {
    const b = e.target.closest('[data-cid]');
    if (b) { batchCompany = b.dataset.cid; refresh(); }
  };
  $('#bs-list').onclick = async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const i = items.findIndex((x) => x.n === +del.dataset.del);
      if (i >= 0) { items[i].status = 'deleted'; items[i].blob = null; }
      refresh();
      return;
    }
    const ed = e.target.closest('[data-edit]');
    if (!ed) return;
    const it = items.find((x) => x.n === +ed.dataset.edit);
    if (!it || it.status === 'wait' || it.status === 'reading') return;
    const prefill = { ...(it.found || {}) };
    if (!prefill.companyId && batchCompany) prefill.companyId = batchCompany;
    openParcelForm(null, { prefill, ocrText: it.text, onSaved: () => { it.status = 'saved'; refresh(); } });
  };
  $('#bs-save').onclick = async () => {
    const list = items.filter((x) => !['saved', 'deleted'].includes(x.status) && ready(x));
    for (const it of list) {
      await saveParcel(newParcel(it));
      it.status = 'saved';
    }
    const left = items.filter((x) => !['saved', 'deleted'].includes(x.status)).length;
    toast(t('batch.saved', { n: list.length }));
    if (!left) { closing = true; s.close(); } else refresh();
  };
  const askClose = async () => {
    const left = items.filter((x) => !['saved', 'deleted'].includes(x.status)).length;
    if (left && !(await confirmBox(t('batch.quitConfirm', { n: left }), { ok: t('batch.quit'), danger: true }))) return;
    s.close();
  };
  $('#bs-close').onclick = askClose;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('#bs-nocam').hidden = false;
    $('#bs-shot').disabled = true;
  } else {
    startCam();
  }
  refresh();
}
