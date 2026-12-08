// Cantante propio: convierte una letra en español en voz cantada (síntesis por formantes, sin internet)
import { rng, SCALES } from './util.js';

// ---------------------------------------------------------------
// VOCES
// ---------------------------------------------------------------
// fs: escala de formantes · lo/hi: tesitura (MIDI) · breath: aire · vib: vibrato [Hz, semitonos] · oq: apertura glotal (más = más suave)
// tilt: brillo (0 brillante … 1 oscuro) · rough: aspereza · scoop: entrada de abajo (semitonos) · orn: adornos (melismas)
export const VOICES = {
  lucia:   { name: 'Lucía', desc: 'Femenina pop, clara', g: 'f', fs: 1.0, lo: 60, hi: 76, breath: 0.05, vib: [5.6, 0.32], oq: 0.55, tilt: 0.35, rough: 0, scoop: 0.6, orn: 0.05 },
  carmen:  { name: 'Carmen', desc: 'Femenina grave y cálida', g: 'f', fs: 0.94, lo: 55, hi: 71, breath: 0.07, vib: [5.2, 0.38], oq: 0.6, tilt: 0.5, rough: 0.05, scoop: 0.8, orn: 0.1 },
  alba:    { name: 'Alba', desc: 'Femenina dulce y aireada', g: 'f', fs: 1.03, lo: 62, hi: 77, breath: 0.16, vib: [5.8, 0.22], oq: 0.68, tilt: 0.55, rough: 0, scoop: 0.4, orn: 0.03 },
  rocio:   { name: 'Rocío', desc: 'Femenina potente, copla', g: 'f', fs: 0.98, lo: 58, hi: 75, breath: 0.04, vib: [6.2, 0.5], oq: 0.5, tilt: 0.25, rough: 0.08, scoop: 1, orn: 0.25 },
  javier:  { name: 'Javier', desc: 'Masculina pop, tenor', g: 'm', fs: 0.86, lo: 50, hi: 66, breath: 0.05, vib: [5.5, 0.3], oq: 0.55, tilt: 0.35, rough: 0.03, scoop: 0.6, orn: 0.05 },
  manuel:  { name: 'Manuel', desc: 'Masculina grave, barítono', g: 'm', fs: 0.8, lo: 45, hi: 60, breath: 0.06, vib: [5.0, 0.3], oq: 0.58, tilt: 0.5, rough: 0.06, scoop: 0.5, orn: 0.05 },
  antonio: { name: 'Antonio', desc: 'Masculina flamenca, rasgada', g: 'm', fs: 0.85, lo: 50, hi: 66, breath: 0.08, vib: [6.5, 0.45], oq: 0.45, tilt: 0.3, rough: 0.22, scoop: 1.2, orn: 0.35 },
  dani:    { name: 'Dani', desc: 'Masculina urbana, suave', g: 'm', fs: 0.88, lo: 50, hi: 64, breath: 0.12, vib: [5.5, 0.12], oq: 0.65, tilt: 0.45, rough: 0.02, scoop: 0.3, orn: 0 },
};
export const ARRANGE = {
  solo: 'Solista',
  coros: 'Solista con coros',
  duo: 'Dúo (dos cantantes)',
  coro: 'Coro completo',
};
// elige voces según la descripción y el estilo
export function pickVoices(text = '', genre = 'pop', seed = 1) {
  const r = rng(seed), t = text.toLowerCase();
  const fem = /femenin|mujer|chica|cantante femenina|ella\b/.test(t), mas = /masculin|hombre|chico|\bél\b/.test(t);
  const flam = /flamenc|rumba|copla|pasodoble|gitan|sevillan/.test(t) || ['rumba', 'pasodoble'].includes(genre);
  const urb = ['reggaeton', 'trap', 'hiphop', 'rnb', 'afrobeats'].includes(genre);
  const soft = /suave|dulce|tranquil|lofi|bossa|nana/.test(t) || ['lofi', 'bossa'].includes(genre);
  let main = fem ? (flam ? 'rocio' : soft ? 'alba' : r.pick(['lucia', 'carmen'])) : mas ? (flam ? 'antonio' : urb ? 'dani' : soft ? 'javier' : r.pick(['javier', 'manuel'])) :
    flam ? r.pick(['rocio', 'antonio']) : urb ? r.pick(['dani', 'lucia']) : soft ? r.pick(['alba', 'javier']) : r.pick(['lucia', 'javier', 'carmen', 'manuel']);
  const second = VOICES[main].g === 'f' ? (flam ? 'antonio' : urb ? 'dani' : 'javier') : (flam ? 'rocio' : soft ? 'alba' : 'lucia');
  const arrange = /coro\b|coral|góspel|gospel/.test(t) ? 'coro' : /dúo|duo|a dos voces|pareja/.test(t) ? 'duo' : /coros/.test(t) ? 'coros' : 'coros';
  return { main, second, arrange };
}

// ---------------------------------------------------------------
// LETRA → SÍLABAS → FONEMAS (pronunciación de España)
// ---------------------------------------------------------------
const VOW = 'aeiouáéíóúü', STRONG = 'aeoáéíóú';
const INSEP = new Set(['pl', 'pr', 'bl', 'br', 'fl', 'fr', 'cl', 'cr', 'gl', 'gr', 'dr', 'tr', 'kl', 'kr', 'tl']);
const plain = v => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' }[v] || v);

function units(w) {
  const out = [];
  for (let i = 0; i < w.length;) {
    const two = w.slice(i, i + 2), nx = w[i + 2] || '';
    if (two === 'ch' || two === 'll' || two === 'rr') { out.push({ c: two }); i += 2; continue; }
    if ((two === 'qu' || two === 'gu') && /[eéií]/.test(nx)) { out.push({ c: two }); i += 2; continue; }
    const ch = w[i];
    if (ch === 'y') { const isV = w.length === 1 || (i === w.length - 1 && i > 0) || (i > 0 && !VOW.includes(w[i - 1]) && !VOW.includes(w[i + 1] || '')); out.push(isV ? { v: 'i', weak: true } : { c: 'y' }); i++; continue; }
    if (VOW.includes(ch)) out.push({ v: ch, weak: !STRONG.includes(ch) }); else out.push({ c: ch });
    i++;
  }
  return out;
}
function consPh(u, i, us, wordStart) {
  const c = u.c, next = us[i + 1], nv = next?.v || next?.c?.[0] || '';
  switch (c) {
    case 'ch': return ['tS']; case 'll': case 'y': return ['y']; case 'rr': return ['R'];
    case 'qu': return ['k']; case 'gu': return ['g'];
    case 'c': return /[eéií]/.test(nv) ? ['T'] : ['k'];
    case 'z': return ['T']; case 'g': return /[eéií]/.test(nv) ? ['x'] : ['g']; case 'j': return ['x'];
    case 'ñ': return ['N']; case 'v': case 'w': return ['b']; case 'h': return [];
    case 'x': return ['k', 's']; case 'k': return ['k']; case 'q': return ['k'];
    case 'r': { const pv = us[i - 1]?.c; return i === 0 && wordStart ? ['R'] : (pv === 'n' || pv === 'l' || pv === 's') ? ['R'] : ['r']; }
    default: return /[pbtdfsmnl]/.test(c) ? [c] : [];
  }
}
function syllabifyWord(w) {
  const us = units(w); if (!us.some(u => u.v)) return [];
  const groups = []; // [inicio, fin) de núcleos vocálicos
  for (let i = 0; i < us.length;) {
    if (!us[i].v) { i++; continue; }
    let j = i + 1; while (j < us.length && us[j].v && !(!us[j - 1].weak && !us[j].weak)) j++;
    groups.push([i, j]); i = j;
  }
  const bounds = [0];
  for (let k = 1; k < groups.length; k++) {
    const a = groups[k - 1][1], b = groups[k][0], n = b - a;
    const pair = n >= 2 ? (us[b - 2].c || '') + (us[b - 1].c || '') : '';
    bounds.push(n <= 1 ? a : n === 2 ? (INSEP.has(pair) ? a : a + 1) : n === 3 ? (INSEP.has(pair) ? a + 1 : a + 2) : a + 2);
  }
  bounds.push(us.length);
  const ph = us.map((u, i) => u.v ? null : consPh(u, i, us, true));
  const syl = [];
  for (let k = 0; k < groups.length; k++) {
    const [gs, ge] = groups[k], on = [], nu = [], co = [];
    for (let i = bounds[k]; i < bounds[k + 1]; i++) {
      if (i >= gs && i < ge) nu.push(plain(us[i].v));
      else (i < gs ? on : co).push(...ph[i]);
    }
    syl.push({ on, nu, co });
  }
  return syl;
}
export function lineSyllables(line) {
  const words = line.toLowerCase().replace(/[^a-záéíóúüñ\s]/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  for (const w of words) {
    const s = syllabifyWord(w); if (!s.length) continue;
    const prev = out[out.length - 1], first = s[0];
    if (prev && !first.on.length) {
      if (prev.co.length) { first.on.push(prev.co.pop()); } // «el amor» → e-la-mor
      else if (prev.nu.length + first.nu.length <= 3) { prev.nu.push(...first.nu); prev.co = first.co; s.shift(); } // sinalefa: «de amor» → dea-mor
    }
    out.push(...s);
  }
  return out;
}
export function parseLyrics(text) {
  const blocks = []; let cur = null;
  for (const raw of (text || '').split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/^\[(.+?)\]$/);
    if (m) { const t = m[1].toLowerCase(); const type = /chorus|coro|estribillo|hook/.test(t) ? 'chorus' : /bridge|puente/.test(t) ? 'bridge' : /intro|outro|instrumental|solo|final/.test(t) ? null : 'verse'; cur = type ? { type, lines: [] } : null; if (cur) blocks.push(cur); continue; }
    if (!cur) { cur = { type: 'verse', lines: [] }; blocks.push(cur); }
    cur.lines.push(line);
  }
  return blocks.filter(b => b.lines.length);
}

// ---------------------------------------------------------------
// MELODÍA: coloca cada sílaba en el compás sobre los acordes
// ---------------------------------------------------------------
function scaleList(key, scale, lo, hi) { const iv = SCALES[scale]?.iv || SCALES.major.iv, out = []; for (let m = lo; m <= hi; m++) if (iv.includes((((m - key) % 12) + 12) % 12)) out.push(m); return out; }
const near = (list, m) => list.reduce((b, x) => (Math.abs(x - m) < Math.abs(b - m) ? x : b), list[0]);

// devuelve las líneas cantadas: [{ section, lineIdx, notes: [{ step, len, midi, syl }] }]
export function planVocals(p, blocks, { voice = 'lucia', seed = 1 } = {}) {
  const V = VOICES[voice] || VOICES.lucia, sd = 60 / p.bpm / 4, harm = p.harm || { A: [[0, 4, 7]], B: [[0, 4, 7]] };
  const u0 = Math.max(1, Math.min(4, Math.round(0.24 / sd)));
  const lines = [];
  let bi = 0;
  for (const s of p.sections) {
    const blk = s.block != null ? blocks[s.block] : null; if (!blk) continue;
    const n = blk.lines.length, bpl = Math.max(1, Math.floor(s.bars / n));
    const isCh = blk.type === 'chorus', isBr = blk.type === 'bridge';
    const center = (V.lo + V.hi) / 2 + (isCh ? 3 : isBr ? 1 : -2);
    const sn = scaleList(p.key, p.scale, V.lo, V.hi);
    blk.lines.forEach((text, li) => {
      if (li * bpl >= s.bars) return;
      const r = rng(seed * 7 + (isCh ? 1000 : isBr ? 2000 : 0) + (li % 2) * 31 + (isCh ? 0 : bi * 5));
      let syl = lineSyllables(text); if (!syl.length) return;
      const avail = bpl * 16 - (bpl > 1 ? 3 : 2);
      let u = u0; while (u > 1 && syl.length * u > avail - u) u--;
      if (syl.length > avail - 1) syl = syl.slice(0, avail - 1);
      const lens = syl.map(() => u);
      for (let i = 0; i + 1 < syl.length - 1; i += 2) if (u === 2 && r.chance(0.22)) { lens[i] = 3; lens[i + 1] = 1; }
      const used = lens.slice(0, -1).reduce((a, b) => a + b, 0);
      lens[lens.length - 1] = Math.max(u, Math.min(avail - used, 12));
      const startBar = s.start + li * bpl, startStep = startBar * 16 + (r.chance(0.3) && used + lens.at(-1) < avail - 2 ? 2 : 0);
      const notes = []; let pos = 0, cur = null;
      syl.forEach((sy, i) => {
        const step = startStep + pos, bar = Math.floor(step / 16), ch = (isBr ? harm.B : harm.A)[((bar - s.start) % 4 + 4) % 4] || [0, 4, 7];
        const tones = sn.filter(m => ch.some(pc => (((m - pc) % 12) + 12) % 12 === 0));
        const strong = step % 8 === 0, last = i === syl.length - 1, prog = i / syl.length;
        if (cur == null) cur = near(tones, center - 2 + r.int(-2, 2));
        else if (last) { const roots = tones.filter(m => (((m - ch[0]) % 12) + 12) % 12 === 0 || (((m - ch[1]) % 12) + 12) % 12 === 0); cur = near(roots.length ? roots : tones, cur - 1); }
        else if (strong) cur = near(tones, cur + (prog < 0.55 ? 2 : -1));
        else if (!r.chance(0.34)) { const k = sn.indexOf(near(sn, cur)), dir = prog < 0.5 ? (r.chance(0.68) ? 1 : -1) : (r.chance(0.7) ? -1 : 1); cur = sn[Math.max(0, Math.min(sn.length - 1, k + dir * (r.chance(0.18) ? 2 : 1)))]; }
        notes.push({ step, len: lens[i], midi: cur, syl: sy });
        pos += lens[i];
      });
      lines.push({ type: blk.type, li, notes });
    });
    bi++;
  }
  return lines;
}
// armonía para coros: una tercera (o sexta) por encima dentro de la escala
export function harmonize(notes, p, interval = 2) {
  const sn = scaleList(p.key, p.scale, 30, 96);
  return notes.map(n => { const k = sn.indexOf(near(sn, n.midi)); return { ...n, midi: sn[Math.min(sn.length - 1, k + interval)] }; });
}

// ---------------------------------------------------------------
// SÍNTESIS POR FORMANTES
// ---------------------------------------------------------------
const VF = { a: [850, 1400, 2800], e: [500, 2100, 2900], i: [320, 2600, 3300], o: [560, 950, 2750], u: [360, 800, 2650] };
const C = {
  s: { d: 0.085, an: 0.55, nf: 6800, nq: 2.2 }, T: { d: 0.08, an: 0.22, nf: 5800, nq: 0.9 }, f: { d: 0.075, an: 0.16, nf: 4200, nq: 0.8 },
  x: { d: 0.075, an: 0.36, nf: 1700, nq: 1.4 }, p: { d: 0.05, stop: 1, nf: 900, nq: 0.8 }, t: { d: 0.05, stop: 1, nf: 4300, nq: 1.2 }, k: { d: 0.055, stop: 1, nf: 2100, nq: 1.5 },
  tS: { d: 0.09, stop: 1, an: 0.45, nf: 3600, nq: 1.6 },
  b: { d: 0.045, av: 0.32, F: [280, 850, 2300] }, d: { d: 0.04, av: 0.35, F: [300, 1650, 2650] }, g: { d: 0.045, av: 0.32, F: [280, 1500, 2300] },
  m: { d: 0.065, av: 0.42, F: [260, 1050, 2400], nas: 1 }, n: { d: 0.06, av: 0.42, F: [260, 1600, 2600], nas: 1 }, N: { d: 0.07, av: 0.42, F: [260, 2050, 2800], nas: 1 },
  l: { d: 0.055, av: 0.6, F: [340, 1250, 2700] }, r: { d: 0.03, av: 0.4, F: [420, 1500, 2500] }, R: { d: 0.085, av: 0.5, F: [420, 1450, 2500], trill: 1 },
  y: { d: 0.06, av: 0.6, F: [280, 2300, 3000], an: 0.04, nf: 3500, nq: 1 },
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// events: [{ t0, t1, midi, syl }] en segundos (t0 = inicio de la vocal, en el tiempo del compás)
export function singVoice(events, { voice = 'lucia', sr = 44100, dur, seed = 1, gainVar = 0, detune = 0, delay = 0 } = {}) {
  const V = VOICES[voice] || VOICES.lucia, r = rng(seed);
  const FS = 64, nF = Math.ceil((dur * sr) / FS) + 2, fr = sr / FS;
  const f0 = new Float32Array(nF).fill(NaN), av = new Float32Array(nF), an = new Float32Array(nF), nf = new Float32Array(nF).fill(3000), nq = new Float32Array(nF).fill(1);
  const F1 = new Float32Array(nF).fill(NaN), F2 = new Float32Array(nF).fill(NaN), F3 = new Float32Array(nF).fill(NaN), nas = new Float32Array(nF);
  const idx = t => Math.max(0, Math.min(nF - 1, Math.round((t + delay) * fr)));
  const put = (ta, tb, o) => { for (let i = idx(ta), e = idx(tb); i < e; i++) { if (o.av != null) av[i] = o.av; if (o.an != null) an[i] = o.an; if (o.nf) { nf[i] = o.nf; nq[i] = o.nq || 1; } if (o.F) { F1[i] = o.F[0]; F2[i] = o.F[1]; F3[i] = o.F[2]; } if (o.nas != null) nas[i] = o.nas; } };
  let prevMidi = null, prevEnd = -1;
  for (const ev of events) {
    const { syl } = ev, len = ev.t1 - ev.t0, midi = ev.midi + detune;
    const onD = syl.on.reduce((a, c) => a + (C[c]?.d || 0.05), 0), coD = syl.co.reduce((a, c) => a + (C[c]?.d || 0.05), 0);
    const k = Math.min(1, (len * 0.45) / Math.max(0.001, onD + coD));
    const vowelEnd = ev.t1 - coD * k - Math.min(0.05, len * 0.12);
    const firstV = VF[syl.nu[0]] || VF.a, lastV = VF[syl.nu[syl.nu.length - 1]] || VF.a;
    // consonantes de ataque: suenan justo antes del pulso, como hace un cantante
    let t = ev.t0 - onD * k;
    for (const c of syl.on) {
      const P = C[c] || C.d, d = P.d * k;
      if (P.stop) { put(t, t + d * 0.6, { av: 0, an: 0, F: firstV }); put(t + d * 0.6, t + d, { av: 0, an: P.an || 0.5, nf: P.nf, nq: P.nq, F: firstV }); }
      else if (P.trill) { for (let q = 0; q < 3; q++) put(t + q * d / 3, t + (q + 0.5) * d / 3, { av: 0.15, an: 0, F: P.F }), put(t + (q + 0.5) * d / 3, t + (q + 1) * d / 3, { av: 0.55, an: 0, F: P.F }); }
      else put(t, t + d, { av: P.av || 0, an: P.an || 0, nf: P.nf, nq: P.nq, F: P.F || firstV, nas: P.nas || 0 });
      t += d;
    }
    // núcleo (diptongos: la vocal débil es breve)
    const nu = syl.nu, vd = Math.max(0.03, vowelEnd - ev.t0);
    if (nu.length === 1) put(ev.t0, vowelEnd, { av: 1, an: 0, F: firstV, nas: 0 });
    else {
      const glide = Math.min(0.07, vd * 0.25), firstWeak = /[iu]/.test(nu[0]) && nu.length > 1 && !/[iu]/.test(nu[1]);
      if (firstWeak) { put(ev.t0, ev.t0 + glide, { av: 0.9, an: 0, F: VF[nu[0]], nas: 0 }); put(ev.t0 + glide, vowelEnd, { av: 1, an: 0, F: VF[nu[1]], nas: 0 }); if (nu[2]) put(vowelEnd - glide, vowelEnd, { av: 0.9, F: VF[nu[2]] }); }
      else { put(ev.t0, vowelEnd - glide, { av: 1, an: 0, F: VF[nu[0]], nas: 0 }); put(vowelEnd - glide, vowelEnd, { av: 0.9, an: 0, F: VF[nu[nu.length - 1]] }); }
    }
    // consonantes finales
    t = vowelEnd;
    for (const c of syl.co) { const P = C[c] || C.n, d = P.d * k; if (P.stop) put(t, t + d, { av: 0, an: 0.2, nf: P.nf, nq: P.nq }); else put(t, t + d, { av: (P.av || 0) * 0.9, an: P.an || 0, nf: P.nf, nq: P.nq, F: P.F || lastV, nas: P.nas || 0 }); t += d; }
    // tono: entrada desde abajo, adornos y vibrato en notas largas
    const a = idx(ev.t0 - onD * k), b = idx(ev.t1), scoop = len > 0.25 ? V.scoop : V.scoop * 0.4;
    const orn = len > 0.5 && r.chance(V.orn);
    const glideFrom = prevMidi != null && ev.t0 - prevEnd < 0.12 ? prevMidi : midi - scoop;
    for (let i = a; i < b; i++) {
      const tt = i / fr - delay - ev.t0;
      let m = midi;
      if (tt < 0.07) m = glideFrom + (midi - glideFrom) * Math.max(0, tt / 0.07) ** 0.7;
      if (orn && tt > len * 0.45 && tt < len * 0.75) m = midi + Math.round(Math.sin((tt - len * 0.45) / (len * 0.3) * Math.PI * 2)); // floreo
      const vd2 = len > 0.35 ? Math.min(1, Math.max(0, (tt - 0.22) / 0.35)) : 0;
      m += vd2 * V.vib[1] * Math.sin(2 * Math.PI * V.vib[0] * (tt + seed % 7 * 0.013));
      f0[i] = mtof(m);
    }
    prevMidi = midi; prevEnd = ev.t1;
  }
  // relleno y suavizado (coarticulación)
  const fillF = arr => { let last = NaN; for (let i = 0; i < nF; i++) { if (isNaN(arr[i])) arr[i] = last; else last = arr[i]; } let first = arr.find(x => !isNaN(x)) ?? 500; for (let i = 0; i < nF && isNaN(arr[i]); i++) arr[i] = first; };
  fillF(F1); fillF(F2); fillF(F3); fillF(f0);
  const smooth = (arr, ms) => { const a = Math.exp(-1 / Math.max(1, (ms / 1000) * fr)); let y = arr[0]; for (let i = 0; i < nF; i++) { y = a * y + (1 - a) * arr[i]; arr[i] = y; } };
  smooth(F1, 14); smooth(F2, 18); smooth(F3, 18); smooth(av, 5); smooth(an, 3); smooth(nas, 10); smooth(f0, 6);

  // muestra a muestra
  const N = Math.ceil(dur * sr), out = new Float32Array(N);
  const res = () => ({ y1: 0, y2: 0, a: 0, b: 0, c: 0 });
  const R = [res(), res(), res(), res(), res()], NR = { x1: 0, x2: 0, y1: 0, y2: 0, b0: 0, b2: 0, a1: 0, a2: 0 };
  const setRes = (o, F, BW) => { const T = 1 / sr; o.c = -Math.exp(-2 * Math.PI * BW * T); o.b = 2 * Math.exp(-Math.PI * BW * T) * Math.cos(2 * Math.PI * F * T); o.a = 1 - o.b - o.c; };
  let phase = 0, prevFlow = 0, tiltY = 0, seedN = (seed * 9301 + 49297) >>> 0, jit = 0;
  const noise = () => { seedN = (seedN * 1664525 + 1013904223) >>> 0; return seedN / 2147483648 - 1; };
  const tiltA = 0.2 + V.tilt * 0.6, oq = V.oq, Tp = oq * 0.72, Tn = oq * 0.28;
  for (let fi = 0; fi < nF - 1; fi++) {
    const p0 = f0[fi] || 200, fs = V.fs;
    const f1 = Math.max(F1[fi] * fs, p0 * (av[fi] > 0.5 ? 1.08 : 0.9)), nz = nas[fi];
    setRes(R[0], f1, 70 + nz * 120); setRes(R[1], F2[fi] * fs * (1 - nz * 0.1), 90 + nz * 80); setRes(R[2], F3[fi] * fs, 130); setRes(R[3], 3600 * fs, 250); setRes(R[4], 4600 * fs, 320);
    // filtro de ruido (paso banda)
    const w = 2 * Math.PI * Math.min(nf[fi], sr * 0.45) / sr, al = Math.sin(w) / (2 * nq[fi]), a0 = 1 + al;
    NR.b0 = al / a0; NR.b2 = -al / a0; NR.a1 = -2 * Math.cos(w) / a0; NR.a2 = (1 - al) / a0;
    const s0 = fi * FS, s1 = Math.min(N, s0 + FS), dAv = (av[fi + 1] - av[fi]) / FS, dAn = (an[fi + 1] - an[fi]) / FS, df = ((f0[fi + 1] || p0) - p0) / FS;
    let A = av[fi], An = an[fi], f = p0;
    for (let n = s0; n < s1; n++) {
      if ((n & 255) === 0) jit = (noise()) * 0.004 + V.rough * noise() * 0.02;
      phase += (f * (1 + jit)) / sr; if (phase >= 1) phase -= 1;
      const flow = phase < Tp ? 0.5 * (1 - Math.cos(Math.PI * phase / Tp)) : phase < Tp + Tn ? Math.cos(Math.PI * (phase - Tp) / (2 * Tn)) : 0;
      let src = (flow - prevFlow) * (sr / f) * 0.12; prevFlow = flow;
      tiltY = tiltA * tiltY + (1 - tiltA) * src; src = tiltY;
      const shimmer = 1 + V.rough * noise() * 0.25;
      const asp = noise() * (V.breath + 0.01) * (phase < Tp + Tn ? 1 : 0.35);
      let x = (src * shimmer + asp) * A;
      for (let k = 0; k < 5; k++) { const o = R[k]; const y = o.a * x + o.b * o.y1 + o.c * o.y2; o.y2 = o.y1; o.y1 = y; x = y; }
      const nx = noise() * An; const ny = NR.b0 * nx + NR.b2 * NR.x2 - NR.a1 * NR.y1 - NR.a2 * NR.y2; NR.x2 = NR.x1; NR.x1 = nx; NR.y2 = NR.y1; NR.y1 = ny;
      out[n] = x * 0.35 + ny * 0.9;
      A += dAv; An += dAn; f += df;
    }
  }
  // quita graves sobrantes y normaliza
  let hp = 0, prev = 0, peak = 0;
  for (let i = 0; i < N; i++) { const y = 0.995 * (hp + out[i] - prev); prev = out[i]; hp = y; out[i] = y; if (Math.abs(y) > peak) peak = Math.abs(y); }
  if (peak > 0) { const g = 0.9 / peak * (1 + gainVar); for (let i = 0; i < N; i++) out[i] *= g; }
  return out;
}

// convierte notas (en pasos) en eventos (en segundos)
export function toEvents(notes, p, offset = 0.02) {
  const sd = 60 / p.bpm / 4;
  return notes.map(n => ({ t0: offset + n.step * sd, t1: offset + (n.step + n.len) * sd - 0.01, midi: n.midi, syl: n.syl }));
}
