// Lecture du texte d'une photo, directement dans le téléphone (Tesseract).
// Rien n'est envoyé sur internet et la photo n'est pas gardée.
// Les fichiers du lecteur (vendor/tesseract) ne sont chargés qu'au premier usage.

let workerPromise = null;
let progressCb = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('load'));
    document.head.appendChild(s);
  });
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const base = new URL('vendor/tesseract/', location.href).href;
      await loadScript(base + 'tesseract.min.js');
      return window.Tesseract.createWorker(['fra', 'ara'], 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base + 'lang',
        gzip: true,
        logger: (m) => progressCb && progressCb(m),
      });
    })();
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

// Photo → image en niveaux de gris, pas trop grande (plus rapide, plus net)
async function prepare(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    bmp = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  const w0 = bmp.width, h0 = bmp.height;
  const scale = Math.min(1, 2000 / Math.max(w0, h0));
  const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  const px = d.data;
  // gris + un peu plus de contraste
  for (let i = 0; i < px.length; i += 4) {
    let g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    g = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128));
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(d, 0, 0);
  if (bmp.close) bmp.close();
  return c;
}

const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const arabicShare = (str) => {
  const a = (str.match(/[\u0600-\u06FF]/g) || []).length;
  const l = (str.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  return a + l ? a / (a + l) : 0;
};
// une ligne surtout en lettres latines, avec quelques lettres arabes : mal lue
const mixedLatin = (str) => { const r = arabicShare(str); return r > 0 && r < 0.5; };
const overlap = (a, b) => {
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return h > 0 ? h / Math.min(a.y1 - a.y0, b.y1 - b.y0) : 0;
};
let langs = 'fra+ara';

// onProgress(0..1) ; renvoie le texte lu
export async function readText(file, onProgress) {
  let pass = 0;
  progressCb = (m) => {
    if (!onProgress) return;
    if (m.status === 'recognizing text') onProgress(pass ? 0.85 + 0.15 * (m.progress || 0) : 0.3 + 0.55 * (m.progress || 0));
    else if (!pass && /load|initializ/.test(m.status || '')) onProgress(0.3 * (m.progress || 0));
  };
  const [worker, canvas] = await Promise.all([getWorker(), prepare(file)]);
  if (langs !== 'fra+ara') { await worker.reinitialize(['fra', 'ara']); langs = 'fra+ara'; }
  const { data } = await worker.recognize(canvas);
  let lines = (data.lines || []).map((l) => ({ text: l.text.replace(BIDI, '').trim(), bbox: l.bbox }));
  // Lettres françaises prises pour de l'arabe : on relit ces lignes en français seul
  if (lines.some((l) => mixedLatin(l.text))) {
    pass = 1;
    await worker.reinitialize(['fra']); langs = 'fra';
    const fr = (await worker.recognize(canvas)).data.lines || [];
    lines = lines.map((l) => {
      if (!mixedLatin(l.text)) return l;
      const m = fr.find((f) => overlap(f.bbox, l.bbox) > 0.6);
      return m ? { text: m.text.replace(BIDI, '').trim(), bbox: l.bbox } : l;
    });
  }
  progressCb = null;
  let text = lines.length ? lines.map((l) => l.text).join('\n') : (data.text || '').replace(BIDI, '');
  text = text.replace(/\bEI\b/g, 'El'); // « El » souvent lu « EI »
  return text;
}
