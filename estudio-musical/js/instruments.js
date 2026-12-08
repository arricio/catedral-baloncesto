// Instrumentos sintetizados: todo se genera con Web Audio, sin muestras externas.
import { mtof, clamp } from './util.js';

export const SYNTHS = {
  piano: { name: 'Piano de cola', cat: 'Teclados', gm: 0 },
  epiano: { name: 'Piano eléctrico', cat: 'Teclados', gm: 4 },
  organ: { name: 'Órgano', cat: 'Teclados', gm: 16 },
  guitar: { name: 'Guitarra acústica', cat: 'Cuerdas', gm: 25 },
  eguitar: { name: 'Guitarra eléctrica', cat: 'Cuerdas', gm: 29 },
  strings: { name: 'Cuerdas de orquesta', cat: 'Cuerdas', gm: 48 },
  bass: { name: 'Bajo eléctrico', cat: 'Bajos', gm: 33 },
  sub808: { name: 'Bajo 808', cat: 'Bajos', gm: 38 },
  acid: { name: 'Bajo ácido', cat: 'Bajos', gm: 38 },
  reese: { name: 'Bajo Reese', cat: 'Bajos', gm: 39 },
  lead: { name: 'Sinte solista', cat: 'Sintetizadores', gm: 81 },
  supersaw: { name: 'Supersaw', cat: 'Sintetizadores', gm: 81 },
  pad: { name: 'Pad atmosférico', cat: 'Sintetizadores', gm: 89 },
  pluck: { name: 'Pluck', cat: 'Sintetizadores', gm: 84 },
  bells: { name: 'Campanas', cat: 'Percusión melódica', gm: 14 },
  marimba: { name: 'Marimba', cat: 'Percusión melódica', gm: 12 },
  brass: { name: 'Metales', cat: 'Viento', gm: 61 },
  flute: { name: 'Flauta', cat: 'Viento', gm: 73 },
  dulzaina: { name: 'Dulzaina', cat: 'Viento', gm: 68 },
  choir: { name: 'Coro «Aah»', cat: 'Voces', gm: 52 },
};

export const DRUM_ROWS = ['Bombo', 'Caja', 'Palmas', 'Charles', 'Charles abierto', 'Tom / conga', 'Platillo', 'Percusión'];
export const DRUM_GM = [36, 38, 39, 42, 46, 45, 49, 37];

export const KITS = {
  acustica: { name: 'Acústica', kick: { f0: 130, f1: 52, pd: 0.05, dec: 0.38, click: 0.5 }, snare: { tone: 190, nd: 0.2, td: 0.1, hp: 1200, bp: 3500, mix: 0.75 }, clap: { bp: 1300, dec: 0.18 }, hat: { dec: 0.05, odec: 0.35, hp: 7000 }, tom: { f0: 170, f1: 110, dec: 0.4 }, cym: { dec: 1.6 }, perc: 'rim' },
  '808': { name: 'Caja de ritmos 808', kick: { f0: 110, f1: 45, pd: 0.09, dec: 0.9, click: 0.15, dist: 0.3 }, snare: { tone: 230, nd: 0.16, td: 0.08, hp: 900, bp: 2500, mix: 0.6 }, clap: { bp: 1100, dec: 0.22 }, hat: { dec: 0.045, odec: 0.3, hp: 8000, metal: true }, tom: { f0: 140, f1: 90, dec: 0.5 }, cym: { dec: 1.1 }, perc: 'cowbell' },
  '909': { name: 'House 909', kick: { f0: 160, f1: 50, pd: 0.04, dec: 0.45, click: 0.8, dist: 0.2 }, snare: { tone: 210, nd: 0.18, td: 0.07, hp: 1500, bp: 4000, mix: 0.7 }, clap: { bp: 1500, dec: 0.2 }, hat: { dec: 0.04, odec: 0.28, hp: 9000, metal: true }, tom: { f0: 190, f1: 120, dec: 0.35 }, cym: { dec: 1.4 }, perc: 'rim' },
  trap: { name: 'Trap', kick: { f0: 120, f1: 42, pd: 0.07, dec: 0.7, click: 0.4, dist: 0.5 }, snare: { tone: 200, nd: 0.15, td: 0.06, hp: 1800, bp: 5000, mix: 0.65 }, clap: { bp: 1400, dec: 0.25 }, hat: { dec: 0.03, odec: 0.22, hp: 9500, metal: true }, tom: { f0: 120, f1: 70, dec: 0.5 }, cym: { dec: 1.2 }, perc: 'snap' },
  lofi: { name: 'Lo-fi', lp: 2600, kick: { f0: 100, f1: 48, pd: 0.06, dec: 0.4, click: 0.2 }, snare: { tone: 180, nd: 0.22, td: 0.1, hp: 900, bp: 2200, mix: 0.7 }, clap: { bp: 1000, dec: 0.2 }, hat: { dec: 0.06, odec: 0.3, hp: 5000 }, tom: { f0: 150, f1: 100, dec: 0.4 }, cym: { dec: 1.0 }, perc: 'shaker' },
  latino: { name: 'Percusión latina', kick: { f0: 90, f1: 55, pd: 0.04, dec: 0.3, click: 0.4 }, snare: { tone: 420, nd: 0.08, td: 0.12, hp: 2000, bp: 3000, mix: 0.4 }, clap: { bp: 1500, dec: 0.16 }, hat: { dec: 0.035, odec: 0.15, hp: 6500 }, tom: { f0: 330, f1: 290, dec: 0.22 }, cym: { dec: 1.2 }, perc: 'rim' },
  flamenco: { name: 'Cajón y palmas', kick: { f0: 95, f1: 60, pd: 0.03, dec: 0.25, click: 0.9 }, snare: { tone: 260, nd: 0.14, td: 0.05, hp: 600, bp: 1800, mix: 0.85 }, clap: { bp: 1700, dec: 0.15 }, hat: { dec: 0.06, odec: 0.25, hp: 6000 }, tom: { f0: 220, f1: 180, dec: 0.25 }, cym: { dec: 0.9 }, perc: 'shaker' },
};

// ---- recursos compartidos (los AudioBuffer no dependen de un contexto) ----
const noiseCache = new Map();
function noiseBuffer(ctx) {
  const sr = ctx.sampleRate;
  if (!noiseCache.has(sr)) {
    const b = new AudioBuffer({ length: sr * 2, sampleRate: sr, numberOfChannels: 1 });
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(sr, b);
  }
  return noiseCache.get(sr);
}
const curveCache = new Map();
export function driveCurve(amount) {
  const k = Math.round(amount * 100);
  if (!curveCache.has(k)) {
    const n = 2048, c = new Float32Array(n), a = 1 + amount * 30;
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); }
    curveCache.set(k, c);
  }
  return curveCache.get(k);
}
const ksCache = new Map();
function ksBuffer(ctx, midi, bright = 0.5) {
  const sr = ctx.sampleRate, key = sr + ':' + midi + ':' + bright;
  if (ksCache.has(key)) return ksCache.get(key);
  const f = mtof(midi), len = Math.floor(sr * clamp(3.2 - (midi - 40) * 0.03, 1.2, 3.2));
  const b = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: 1 });
  const y = b.getChannelData(0), N = sr / f, Ni = Math.floor(N), frac = N - Ni;
  // excitación: ruido suavizado (más brillo = menos suavizado)
  let prev = 0; const sm = 0.2 + (1 - bright) * 0.6;
  for (let i = 0; i < Ni + 2 && i < len; i++) { const r = Math.random() * 2 - 1; prev = prev * sm + r * (1 - sm); y[i] = prev; }
  const decay = 0.996 + Math.min(0.0035, (60 - midi) * 0.00005);
  for (let i = Ni + 2; i < len; i++) {
    const a = y[i - Ni], b0 = y[i - Ni - 1], c = y[i - Ni - 2];
    const d1 = a * (1 - frac) + b0 * frac, d2 = b0 * (1 - frac) + c * frac;
    y[i] = (d1 + d2) * 0.5 * decay;
  }
  let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
  if (peak > 0) for (let i = 0; i < len; i++) y[i] /= peak;
  ksCache.set(key, b); return b;
}

// ---- ayudas de envolvente ----
function hold(p, t) { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t); }
function adsr(p, t, peak, a, d, s) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * s, t + a, Math.max(0.005, d / 4));
}

// ---- motor de voces sintetizadas ----
function osc(ctx, type, freq, t, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (detune) o.detune.setValueAtTime(detune, t); return o;
}

function subtractive(ctx, out, midi, t, vel, o) {
  const f = mtof(midi), nodes = [];
  const amp = ctx.createGain(); amp.gain.value = 0;
  const filt = ctx.createBiquadFilter(); filt.type = o.ft || 'lowpass'; filt.Q.value = o.q ?? 0.8;
  const base = Math.min(18000, (o.cut || 4000) * Math.pow(f / 261.6, o.track ?? 0.5));
  filt.frequency.setValueAtTime(base, t);
  if (o.fenv) {
    const top = Math.min(18000, base + o.fenv * (0.4 + vel * 0.6));
    filt.frequency.linearRampToValueAtTime(top, t + (o.fa || 0.005));
    filt.frequency.setTargetAtTime(base, t + (o.fa || 0.005), (o.fd || 0.2) / 3);
  }
  let lfoGain = null;
  if (o.vib) {
    const l = osc(ctx, 'sine', o.vib[0], t); lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, t); lfoGain.gain.linearRampToValueAtTime(o.vib[1], t + (o.vib[2] ?? 0.3));
    l.connect(lfoGain); l.start(t); nodes.push(l);
  }
  for (const w of o.osc) {
    const ov = osc(ctx, w.type, f * (w.r || 1), t, w.det || 0);
    if (o.glideFrom) { ov.frequency.setValueAtTime(f * (w.r || 1) * o.glideFrom, t); ov.frequency.exponentialRampToValueAtTime(f * (w.r || 1), t + 0.06); }
    const g = ctx.createGain(); g.gain.value = w.g ?? 1;
    ov.connect(g); g.connect(filt); if (lfoGain) lfoGain.connect(ov.detune);
    ov.start(t); nodes.push(ov);
  }
  if (o.noise) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx); n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = o.noise;
    n.connect(bp); bp.connect(g); g.connect(filt); n.start(t, Math.random()); nodes.push(n);
  }
  let last = filt;
  if (o.formants) {
    const sum = ctx.createGain(); sum.gain.value = 1;
    for (const [ff, q, g] of o.formants) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; const gg = ctx.createGain(); gg.gain.value = g; filt.connect(bp); bp.connect(gg); gg.connect(sum); }
    last = sum;
  }
  if (o.drive) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(o.drive); last.connect(ws); last = ws; }
  last.connect(amp); amp.connect(out);
  const peak = (o.g ?? 0.3) * (0.35 + 0.65 * vel);
  const dec = typeof o.d === 'function' ? o.d(f) : o.d;
  adsr(amp.gain, t, peak, o.a, dec, o.s);
  return {
    release(rt) {
      rt = Math.max(rt, t + o.a + 0.01);
      hold(amp.gain, rt); amp.gain.setTargetAtTime(0, rt, Math.max(0.01, o.r / 4));
      const end = rt + o.r * 1.6 + 0.05;
      for (const n of nodes) { try { n.stop(end); } catch (e) { /* ya detenido */ } }
      nodes[nodes.length - 1].onended = () => { try { amp.disconnect(); } catch (e) { /* */ } };
    },
  };
}

function fm(ctx, out, midi, t, vel, o) {
  const f = mtof(midi), amp = ctx.createGain(); amp.gain.value = 0;
  const car = osc(ctx, 'sine', f, t), nodes = [car];
  for (const m of o.mods) {
    const mo = osc(ctx, 'sine', f * m.r, t), mg = ctx.createGain();
    const idx = f * m.i * (0.4 + vel * 0.8);
    mg.gain.setValueAtTime(idx, t); mg.gain.setTargetAtTime(idx * (m.end ?? 0.1), t, m.dec / 3);
    mo.connect(mg); mg.connect(car.frequency); mo.start(t); nodes.push(mo);
  }
  car.connect(amp); amp.connect(out); car.start(t);
  const peak = (o.g ?? 0.3) * (0.3 + 0.7 * vel);
  adsr(amp.gain, t, peak, o.a, typeof o.d === 'function' ? o.d(f) : o.d, o.s);
  return {
    release(rt) {
      rt = Math.max(rt, t + o.a + 0.01); hold(amp.gain, rt); amp.gain.setTargetAtTime(0, rt, o.r / 4);
      const end = rt + o.r * 1.6 + 0.05; nodes.forEach(n => n.stop(end));
      car.onended = () => amp.disconnect();
    },
  };
}

function plucked(ctx, out, midi, t, vel, o) {
  const src = ctx.createBufferSource(); src.buffer = ksBuffer(ctx, midi, o.bright);
  const amp = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = o.lp || 6000;
  let last = lp; src.connect(lp);
  if (o.drive) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(o.drive); const pre = ctx.createGain(); pre.gain.value = 2; lp.connect(pre); pre.connect(ws); const post = ctx.createBiquadFilter(); post.type = 'lowpass'; post.frequency.value = 3800; ws.connect(post); last = post; }
  last.connect(amp); amp.connect(out);
  const peak = (o.g ?? 0.4) * (0.35 + 0.65 * vel);
  amp.gain.setValueAtTime(peak, t);
  src.start(t);
  return {
    release(rt) {
      rt = Math.max(rt, t + 0.02); hold(amp.gain, rt); amp.gain.setTargetAtTime(0, rt, o.r / 4);
      const end = Math.min(rt + o.r * 1.6 + 0.05, t + src.buffer.duration); src.stop(Math.max(end, t + 0.03));
      src.onended = () => amp.disconnect();
    },
  };
}

function organ(ctx, out, midi, t, vel) {
  return subtractive(ctx, out, midi, t, vel, {
    osc: [{ type: 'sine', r: 0.5, g: 0.5 }, { type: 'sine', r: 1, g: 0.8 }, { type: 'sine', r: 2, g: 0.55 }, { type: 'sine', r: 3, g: 0.3 }, { type: 'sine', r: 4, g: 0.25 }, { type: 'sine', r: 6, g: 0.12 }],
    cut: 7000, track: 0, a: 0.008, d: 0.1, s: 1, r: 0.07, g: 0.13, vib: [6.2, 7, 0.01], drive: 0.15,
  });
}

const PRESETS = {
  piano: (c, o, m, t, v) => subtractive(c, o, m, t, v, {
    osc: [{ type: 'triangle', g: 1 }, { type: 'sine', r: 2, g: 0.35, det: 3 }, { type: 'sine', r: 3, g: 0.12, det: -4 }, { type: 'sawtooth', g: 0.08, det: 6 }],
    cut: 2600, track: 0.7, fenv: 4500, fa: 0.003, fd: 0.6, a: 0.003, d: f => clamp(4.5 * Math.sqrt(261 / f), 0.6, 6), s: 0, r: 0.35, g: 0.33, noise: 0.05,
  }),
  epiano: (c, o, m, t, v) => fm(c, o, m, t, v, { mods: [{ r: 1, i: 1.6, dec: 0.8, end: 0.08 }, { r: 14, i: 0.35, dec: 0.08, end: 0 }], a: 0.004, d: f => clamp(3.5 * Math.sqrt(261 / f), 0.8, 5), s: 0.05, r: 0.4, g: 0.3 }),
  organ,
  guitar: (c, o, m, t, v) => plucked(c, o, m, t, v, { bright: 0.55, lp: 5000, r: 0.25, g: 0.45 }),
  eguitar: (c, o, m, t, v) => plucked(c, o, m, t, v, { bright: 0.75, lp: 7000, drive: 0.55, r: 0.2, g: 0.28 }),
  strings: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', det: -9 }, { type: 'sawtooth', det: 8 }, { type: 'sawtooth', det: 1, r: 2, g: 0.3 }], cut: 2200, track: 0.6, q: 0.7, a: 0.28, d: 0.5, s: 0.85, r: 0.6, g: 0.12, vib: [5.3, 9, 0.5] }),
  bass: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', g: 0.7 }, { type: 'sine', g: 0.9 }, { type: 'square', r: 0.5, g: 0.25 }], cut: 500, track: 0.3, q: 3, fenv: 1100, fd: 0.18, a: 0.004, d: 0.5, s: 0.65, r: 0.08, g: 0.42 }),
  sub808: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sine', g: 1 }, { type: 'triangle', g: 0.15 }], glideFrom: 1.6, cut: 1200, track: 0, a: 0.004, d: 1.8, s: 0.45, r: 0.25, g: 0.55, drive: 0.35 }),
  acid: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', g: 1 }], cut: 280, track: 0.2, q: 13, fenv: 3200, fd: 0.14, a: 0.003, d: 0.25, s: 0.7, r: 0.05, g: 0.3, drive: 0.25 }),
  reese: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', det: -16 }, { type: 'sawtooth', det: 15 }, { type: 'sine', r: 0.5, g: 0.6 }], cut: 650, track: 0.2, q: 2, a: 0.01, d: 0.3, s: 1, r: 0.12, g: 0.22, drive: 0.2 }),
  lead: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth' }, { type: 'square', det: 7, g: 0.6 }], cut: 2600, track: 0.6, q: 2, fenv: 3000, fd: 0.3, a: 0.01, d: 0.3, s: 0.8, r: 0.18, g: 0.17, vib: [5.5, 14, 0.35] }),
  supersaw: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [-30, -18, -8, 0, 9, 19, 31].map(d => ({ type: 'sawtooth', det: d, g: 0.5 })), cut: 5200, track: 0.3, q: 0.6, a: 0.012, d: 0.4, s: 0.85, r: 0.35, g: 0.1 }),
  pad: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', det: -12 }, { type: 'sawtooth', det: 11 }, { type: 'triangle', r: 2, g: 0.4, det: 4 }, { type: 'sine', r: 0.5, g: 0.5 }], cut: 1300, track: 0.4, q: 1.2, a: 0.9, d: 1, s: 0.85, r: 1.6, g: 0.11, vib: [0.3, 6, 1] }),
  pluck: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth' }, { type: 'square', det: 5, g: 0.5 }], cut: 400, track: 0.6, q: 3, fenv: 5000, fd: 0.18, a: 0.002, d: 0.35, s: 0, r: 0.2, g: 0.22 }),
  bells: (c, o, m, t, v) => fm(c, o, m, t, v, { mods: [{ r: 3.5, i: 2.2, dec: 1.6, end: 0.2 }], a: 0.002, d: 2.6, s: 0, r: 0.9, g: 0.22 }),
  marimba: (c, o, m, t, v) => fm(c, o, m, t, v, { mods: [{ r: 4, i: 0.9, dec: 0.06, end: 0 }], a: 0.002, d: f => clamp(0.8 * Math.sqrt(261 / f), 0.25, 1.4), s: 0, r: 0.25, g: 0.38 }),
  brass: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', det: -4 }, { type: 'sawtooth', det: 5 }], cut: 600, track: 0.6, q: 1.5, fenv: 2600, fa: 0.07, fd: 0.4, a: 0.05, d: 0.4, s: 0.8, r: 0.15, g: 0.16, vib: [5, 6, 0.4] }),
  flute: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sine' }, { type: 'triangle', r: 2, g: 0.12 }], noise: 0.25, cut: 5000, track: 0, a: 0.07, d: 0.3, s: 0.9, r: 0.12, g: 0.3, vib: [5, 12, 0.35] }),
  dulzaina: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'square', g: 0.8 }, { type: 'sawtooth', g: 0.6, det: 3 }], cut: 6000, track: 0, formants: [[1150, 4, 1.2], [2400, 5, 0.9], [3300, 6, 0.5], [600, 2, 0.4]], a: 0.025, d: 0.2, s: 0.95, r: 0.06, g: 0.28, vib: [5.8, 12, 0.25], drive: 0.3 }),
  choir: (c, o, m, t, v) => subtractive(c, o, m, t, v, { osc: [{ type: 'sawtooth', det: -7 }, { type: 'sawtooth', det: 6 }], cut: 9000, track: 0, formants: [[800, 8, 1], [1150, 9, 0.6], [2900, 10, 0.25]], a: 0.35, d: 0.5, s: 0.9, r: 0.7, g: 0.5, vib: [5, 10, 0.4] }),
};

export function synthVoice(ctx, out, preset, midi, t, vel = 0.8) {
  return (PRESETS[preset] || PRESETS.piano)(ctx, out, midi, t, vel);
}

// ---- batería ----
function env(g, t, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); }
function noiseSrc(ctx, t, dur) { const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx); n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.05); return n; }
function filt(ctx, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

const DRUMS = {
  kick(ctx, out, t, v, k) {
    const o = osc(ctx, 'sine', k.f0, t), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(k.f1, t + k.pd);
    env(g, t, 1.0 * v, k.dec);
    let last = g; o.connect(g);
    if (k.dist) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(k.dist); g.connect(ws); last = ws; }
    last.connect(out); o.start(t); o.stop(t + k.dec + 0.05);
    if (k.click) { const n = noiseSrc(ctx, t, 0.02), hp = filt(ctx, 'highpass', 2500), cg = ctx.createGain(); env(cg, t, 0.25 * k.click * v, 0.012); n.connect(hp); hp.connect(cg); cg.connect(out); }
  },
  snare(ctx, out, t, v, k) {
    const n = noiseSrc(ctx, t, k.nd), hp = filt(ctx, 'highpass', k.hp), bp = filt(ctx, 'peaking', k.bp, 1), g = ctx.createGain();
    bp.gain.value = 6; env(g, t, 0.55 * v * k.mix, k.nd); n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
    const o = osc(ctx, 'triangle', k.tone, t), og = ctx.createGain(); o.frequency.exponentialRampToValueAtTime(k.tone * 0.75, t + k.td);
    env(og, t, 0.6 * v * (1 - k.mix * 0.5), k.td); o.connect(og); og.connect(out); o.start(t); o.stop(t + k.td + 0.05);
  },
  clap(ctx, out, t, v, k) {
    const n = noiseSrc(ctx, t, k.dec + 0.05), bp = filt(ctx, 'bandpass', k.bp, 1.4), g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) { const ti = t + i * 0.011; g.gain.setValueAtTime(0.7 * v, ti); g.gain.exponentialRampToValueAtTime(0.05, ti + 0.009); }
    g.gain.setValueAtTime(0.55 * v, t + 0.034); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.034 + k.dec);
    n.connect(bp); bp.connect(g); g.connect(out);
  },
  hat(ctx, out, t, v, k, open) {
    const dec = open ? k.odec : k.dec, g = ctx.createGain(), hp = filt(ctx, 'highpass', k.hp), bp = filt(ctx, 'bandpass', 10000, 0.8);
    env(g, t, (open ? 0.28 : 0.32) * v, dec);
    if (k.metal) {
      [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(r => { const o = osc(ctx, 'square', 40 * r * 9.5, t); o.connect(bp); o.start(t); o.stop(t + dec + 0.05); });
      bp.connect(hp);
    } else { const n = noiseSrc(ctx, t, dec); n.connect(hp); }
    hp.connect(g); g.connect(out);
  },
  tom(ctx, out, t, v, k) {
    const o = osc(ctx, 'sine', k.f0, t), g = ctx.createGain(); o.frequency.exponentialRampToValueAtTime(k.f1, t + k.dec * 0.6);
    env(g, t, 0.7 * v, k.dec); o.connect(g); g.connect(out); o.start(t); o.stop(t + k.dec + 0.05);
  },
  cym(ctx, out, t, v, k) {
    const n = noiseSrc(ctx, t, k.dec), hp = filt(ctx, 'highpass', 5000), g = ctx.createGain(); env(g, t, 0.22 * v, k.dec);
    n.connect(hp); hp.connect(g); g.connect(out);
    [1, 1.47, 2.13, 2.9].forEach(r => { const o = osc(ctx, 'square', 420 * r, t), og = ctx.createGain(), bp = filt(ctx, 'highpass', 6000); env(og, t, 0.05 * v, k.dec * 0.7); o.connect(bp); bp.connect(og); og.connect(out); o.start(t); o.stop(t + k.dec); });
  },
  perc(ctx, out, t, v, k) {
    const type = k.perc;
    if (type === 'cowbell') { [540, 800].forEach(f => { const o = osc(ctx, 'square', f, t), g = ctx.createGain(), bp = filt(ctx, 'bandpass', f, 3); env(g, t, 0.18 * v, 0.35); o.connect(bp); bp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4); }); }
    else if (type === 'shaker') { const n = noiseSrc(ctx, t, 0.12), hp = filt(ctx, 'highpass', 6000), g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25 * v, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); n.connect(hp); hp.connect(g); g.connect(out); }
    else if (type === 'snap') { const n = noiseSrc(ctx, t, 0.08), bp = filt(ctx, 'bandpass', 2200, 3), g = ctx.createGain(); env(g, t, 0.7 * v, 0.07); n.connect(bp); bp.connect(g); g.connect(out); }
    else { const o = osc(ctx, 'triangle', 1700, t), g = ctx.createGain(), n = noiseSrc(ctx, t, 0.03), hp = filt(ctx, 'highpass', 3000); env(g, t, 0.4 * v, 0.04); o.connect(g); n.connect(hp); hp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.06); }
  },
};

export function drumVoice(ctx, out, kitId, row, t, vel = 0.8) {
  const k = KITS[kitId] || KITS['808'];
  let dest = out;
  if (k.lp) { const lp = filt(ctx, 'lowpass', k.lp); lp.connect(out); dest = lp; }
  switch (row) {
    case 0: return DRUMS.kick(ctx, dest, t, vel, k.kick);
    case 1: return DRUMS.snare(ctx, dest, t, vel, k.snare);
    case 2: return DRUMS.clap(ctx, dest, t, vel, k.clap);
    case 3: return DRUMS.hat(ctx, dest, t, vel, k.hat, false);
    case 4: return DRUMS.hat(ctx, dest, t, vel, k.hat, true);
    case 5: return DRUMS.tom(ctx, dest, t, vel, k.tom);
    case 6: return DRUMS.cym(ctx, dest, t, vel, k.cym);
    default: return DRUMS.perc(ctx, dest, t, vel, k);
  }
}

// ---- sampler por trozos (para remezclas) ----
export function sliceVoice(ctx, out, buffer, slices, idx, t, vel = 0.8, maxDur = null) {
  if (!buffer) return;
  const len = buffer.duration / slices, start = idx * len, dur = maxDur ? Math.min(len, maxDur) : len;
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.004);
  g.gain.setValueAtTime(vel, t + Math.max(0.005, dur - 0.012)); g.gain.linearRampToValueAtTime(0, t + dur);
  src.connect(g); g.connect(out); src.start(t, start, dur + 0.01);
}

// ---- reverberación generada ----
const irCache = new Map();
export function impulse(ctx, seconds = 2.6) {
  const key = ctx.sampleRate + ':' + seconds;
  if (!irCache.has(key)) {
    const sr = ctx.sampleRate, len = Math.floor(sr * seconds), b = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: 2 });
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len, early = i < sr * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 1.5 : 0;
        lp = lp * (0.2 + x * 0.6) + (Math.random() * 2 - 1) * (0.8 - x * 0.6);
        d[i] = (lp + early) * Math.pow(1 - x, 2.4) * Math.min(1, i / (sr * 0.012));
      }
    }
    irCache.set(key, b);
  }
  return irCache.get(key);
}
