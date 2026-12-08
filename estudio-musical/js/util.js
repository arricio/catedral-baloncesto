// Utilidades comunes de Acorde
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export const NOTE_NAMES = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
export const noteName = m => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

export const SCALES = {
  major: { name: 'Mayor', iv: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Menor', iv: [0, 2, 3, 5, 7, 8, 10] },
  harmonic: { name: 'Menor armónica', iv: [0, 2, 3, 5, 7, 8, 11] },
  dorian: { name: 'Dórica', iv: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { name: 'Mixolidia', iv: [0, 2, 4, 5, 7, 9, 10] },
  phrygian: { name: 'Frigia (flamenca)', iv: [0, 1, 3, 5, 7, 8, 10] },
  pentaMajor: { name: 'Pentatónica mayor', iv: [0, 2, 4, 7, 9] },
  pentaMinor: { name: 'Pentatónica menor', iv: [0, 3, 5, 7, 10] },
  blues: { name: 'Blues', iv: [0, 3, 5, 6, 7, 10] },
  chromatic: { name: 'Cromática', iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};
export function inScale(m, key, scale) {
  const iv = (SCALES[scale] || SCALES.major).iv;
  return iv.includes((((m - key) % 12) + 12) % 12);
}
export function snapToScale(m, key, scale) {
  if (inScale(m, key, scale)) return m;
  for (let d = 1; d < 7; d++) { if (inScale(m - d, key, scale)) return m - d; if (inScale(m + d, key, scale)) return m + d; }
  return m;
}
export const keyLabel = (key, scale) => NOTE_NAMES[key] + ' ' + (SCALES[scale]?.name || '').toLowerCase();

export const TRACK_COLORS = ['#FF6B6B', '#FFB547', '#FFE066', '#5CE1A6', '#36C5F0', '#7C8CFF', '#C77DFF', '#FF7EB6', '#2BD4BD', '#FF9F68'];

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.int = (a0, b0) => a0 + Math.floor(f() * (b0 - a0 + 1));
  f.chance = p => f() < p;
  return f;
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

let toastTimer;
export function toast(msg, kind = '') {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.className = 'show ' + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = ''), kind === 'error' ? 6000 : 3200);
}

export function fmtTime(sec) {
  sec = Math.max(0, sec); const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}

export function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const safeName = s => (s || 'cancion').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'cancion';
export const deepClone = o => JSON.parse(JSON.stringify(o));
