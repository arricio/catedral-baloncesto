// Procesado de audio pesado (se ejecuta en segundo plano)
/* eslint-disable no-restricted-globals */
let curId = 0;
const progress = f => self.postMessage({ id: curId, progress: Math.max(0, Math.min(1, f)) });

// ---------- FFT radix-2 ----------
const fftCache = new Map();
function fftTables(n) {
  if (fftCache.has(n)) return fftCache.get(n);
  const rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const t = { rev, cos, sin }; fftCache.set(n, t); return t;
}
function fft(re, im, inverse) {
  const n = re.length, { rev, cos, sin } = fftTables(n);
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
      const wr = cos[k], wi = inverse ? sin[k] : -sin[k], a = i + j, b = a + half;
      const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function mono(ch) { if (ch.length === 1) return ch[0]; const m = new Float32Array(ch[0].length); for (let i = 0; i < m.length; i++) m[i] = (ch[0][i] + ch[1][i]) * 0.5; return m; }

// ---------- cambio de tempo sin cambiar el tono (WSOLA) ----------
function wsola(ch, speed) {
  const N = 2048, Hs = N / 2, Ha = Hs * speed, D = 4, tol = 384;
  const len = ch[0].length, outLen = Math.floor(len / speed) + N;
  const out = ch.map(() => new Float32Array(outLen));
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const m = mono(ch), md = new Float32Array(Math.ceil(len / D) + 1);
  for (let i = 0; i < md.length; i++) { let s = 0; for (let k = 0; k < D; k++) s += m[i * D + k] || 0; md[i] = s; }
  const cmpLen = Math.floor(Hs / D / 2);
  let prev = 0, k = 0;
  const frames = Math.floor((outLen - N) / Hs);
  for (; k <= frames; k++) {
    const nominal = Math.round(k * Ha); let pos = nominal;
    if (k > 0) {
      const target = Math.round((prev + Hs) / D); let best = -Infinity;
      const lo = Math.max(0, Math.round((nominal - tol) / D)), hi = Math.min(Math.floor((len - N) / D), Math.round((nominal + tol) / D));
      for (let c = lo; c <= hi; c++) {
        let s = 0; for (let i = 0; i < cmpLen; i++) s += md[c + i] * md[target + i];
        if (s > best) { best = s; pos = c * D; }
      }
    }
    if (pos + N > len) pos = Math.max(0, len - N);
    const o = k * Hs;
    for (let c = 0; c < ch.length; c++) { const x = ch[c], y = out[c]; for (let i = 0; i < N; i++) y[o + i] += (x[pos + i] || 0) * win[i]; }
    prev = pos;
    if (k % 200 === 0) progress(k / frames * 0.85);
  }
  return out.map(y => y.subarray(0, Math.floor(len / speed)));
}
function resample(ch, factor) { // lee "factor" veces más rápido (sube el tono)
  return ch.map(x => {
    const n = Math.floor(x.length / factor), y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * factor, j = Math.floor(p), f = p - j;
      const a = x[j - 1] ?? x[j], b = x[j], c = x[j + 1] ?? b, d = x[j + 2] ?? c;
      y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    }
    return y;
  });
}
function tempoPitch(ch, speed, semis) {
  const P = Math.pow(2, semis / 12);
  let r = ch;
  const s = speed / P;
  if (Math.abs(s - 1) > 1e-4) r = wsola(r, s);
  if (Math.abs(P - 1) > 1e-4) r = resample(r, P);
  progress(1); return r;
}

// ---------- separación voz / instrumental (por posición estéreo) ----------
function separate(ch, sr, strength = 0.7) {
  if (ch.length < 2) throw new Error('El audio es mono: para separar la voz hace falta un archivo estéreo.');
  const N = 4096, H = N / 2, len = ch[0].length, L = ch[0], R = ch[1];
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const vL = new Float32Array(len + N), iL = new Float32Array(len + N), iR = new Float32Array(len + N);
  const lr = new Float64Array(N), li = new Float64Array(N), rr = new Float64Array(N), ri = new Float64Array(N);
  const bandW = new Float32Array(N / 2 + 1);
  for (let k = 0; k <= N / 2; k++) { const f = k * sr / N; bandW[k] = f < 90 ? 0 : f < 180 ? (f - 90) / 90 : f < 9000 ? 1 : f < 14000 ? 1 - (f - 9000) / 5000 : 0; }
  const lo = 0.98 - strength * 0.3, hi = Math.min(0.995, lo + 0.18);
  const frames = Math.ceil(len / H) + 1;
  for (let fI = 0; fI < frames; fI++) {
    const o = fI * H - H;
    for (let i = 0; i < N; i++) { const j = o + i, w = win[i]; lr[i] = (j >= 0 && j < len ? L[j] : 0) * w; rr[i] = (j >= 0 && j < len ? R[j] : 0) * w; li[i] = 0; ri[i] = 0; }
    fft(lr, li, false); fft(rr, ri, false);
    // vocal = máscara * (L+R)/2
    for (let k = 0; k <= N / 2; k++) {
      const a = lr[k], b = li[k], c = rr[k], d = ri[k];
      const pl = a * a + b * b, pr = c * c + d * d, den = pl + pr + 1e-12;
      const coh = 0.5 + (a * c + b * d) / den; // 1 = centrado
      let m = (coh - lo) / (hi - lo); m = m < 0 ? 0 : m > 1 ? 1 : m; m = m * m * (3 - 2 * m) * bandW[k];
      const vr = (a + c) * 0.5 * m, vi = (b + d) * 0.5 * m;
      lr[k] = vr; li[k] = vi; rr[k] = vr; ri[k] = vi;
      if (k > 0 && k < N / 2) { lr[N - k] = vr; li[N - k] = -vi; }
    }
    fft(lr, li, true);
    for (let i = 0; i < N; i++) { const j = o + i; if (j < 0 || j >= len) continue; const v = lr[i] * win[i]; vL[j] += v; }
    if (fI % 40 === 0) progress(fI / frames * 0.95);
  }
  const voc = vL.subarray(0, len);
  for (let i = 0; i < len; i++) { iL[i] = L[i] - voc[i]; iR[i] = R[i] - voc[i]; }
  progress(1);
  return { vocals: [voc.slice(), voc.slice()], inst: [iL.slice(0, len), iR.slice(0, len)] };
}

// ---------- BPM y primer pulso ----------
function detectBpm(ch, sr) {
  const m = mono(ch), hop = 512, n = Math.floor(m.length / hop);
  const env = new Float32Array(n); let lp = 0, prevE = 0;
  for (let f = 0; f < n; f++) {
    let e = 0; for (let i = 0; i < hop; i++) { const x = m[f * hop + i]; lp += 0.15 * (x - lp); e += lp * lp + 0.3 * (x - lp) * (x - lp); }
    e = Math.log(1e-6 + e); env[f] = Math.max(0, e - prevE); prevE = e;
  }
  let mean = 0; for (const x of env) mean += x; mean /= n; for (let i = 0; i < n; i++) env[i] = Math.max(0, env[i] - mean);
  const fps = sr / hop; let best = 0, bestBpm = 120;
  const score = bpm => { const lag = fps * 60 / bpm, l0 = Math.floor(lag), fr = lag - l0; let s = 0; for (let i = 0; i + l0 + 1 < n; i++) s += env[i] * (env[i + l0] * (1 - fr) + env[i + l0 + 1] * fr); return s / (n - lag); };
  for (let bpm = 60; bpm <= 200; bpm += 0.5) {
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2));
    const s = (score(bpm) + 0.5 * score(bpm * 2 > 220 ? bpm : bpm * 2)) * w;
    if (s > best) { best = s; bestBpm = bpm; }
  }
  progress(0.7);
  // afinar con décimas
  let fine = bestBpm, fb = 0;
  for (let b = bestBpm - 0.6; b <= bestBpm + 0.6; b += 0.05) { const s = score(b); if (s > fb) { fb = s; fine = b; } }
  const period = fps * 60 / fine; let bestPh = 0, bp = -1;
  for (let ph = 0; ph < period; ph += 0.5) { let s = 0; for (let t = ph; t < n; t += period) s += env[Math.round(t)] || 0; if (s > bp) { bp = s; bestPh = ph; } }
  progress(1);
  return { bpm: Math.round(fine * 10) / 10, offset: bestPh * hop / sr };
}

// ---------- tonalidad (perfiles de Krumhansl) ----------
function detectKey(ch, sr) {
  const m = mono(ch), N = 8192, re = new Float64Array(N), im = new Float64Array(N), chroma = new Float64Array(12);
  const frames = Math.floor(m.length / N), stepF = Math.max(1, Math.floor(frames / 220));
  const binPc = new Int8Array(N / 2).fill(-1);
  for (let k = 1; k < N / 2; k++) { const f = k * sr / N; if (f < 55 || f > 4200) continue; binPc[k] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; }
  let done = 0;
  for (let fI = 0; fI < frames; fI += stepF) {
    for (let i = 0; i < N; i++) { re[i] = m[fI * N + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im, false);
    for (let k = 1; k < N / 2; k++) if (binPc[k] >= 0) chroma[binPc[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    if (++done % 20 === 0) progress(fI / frames);
  }
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (a, b) => { const ma = a.reduce((x, y) => x + y) / 12, mb = b.reduce((x, y) => x + y) / 12; let n = 0, da = 0, db = 0; for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db + 1e-12); };
  let best = -2, key = 0, scale = 'major';
  for (let k = 0; k < 12; k++) {
    const rot = Array.from(chroma, (_, i) => chroma[(i + k) % 12]);
    const a = corr(rot, MAJ), b = corr(rot, MIN);
    if (a > best) { best = a; key = k; scale = 'major'; } if (b > best) { best = b; key = k; scale = 'minor'; }
  }
  progress(1); return { key, scale, confidence: best };
}

// ---------- melodía a notas (YIN) ----------
function melody(ch, sr, opts) {
  const m0 = mono(ch), D = sr > 30000 ? 2 : 1, srd = sr / D, n0 = Math.floor(m0.length / D), m = new Float32Array(n0);
  for (let i = 0; i < n0; i++) m[i] = D === 2 ? (m0[2 * i] + m0[2 * i + 1]) * 0.5 : m0[i];
  const W = 1024, hop = 512, tauMin = Math.floor(srd / 1100), tauMax = Math.floor(srd / 70), frames = Math.floor((n0 - W - tauMax) / hop);
  const d = new Float32Array(tauMax + 1), pitches = new Float32Array(Math.max(0, frames)), rmsA = new Float32Array(Math.max(0, frames));
  let gmax = 0;
  for (let f = 0; f < frames; f++) {
    const o = f * hop; let rms = 0; for (let i = 0; i < W; i++) rms += m[o + i] * m[o + i]; rms = Math.sqrt(rms / W); rmsA[f] = rms; gmax = Math.max(gmax, rms);
    d[0] = 1; let run = 0, tau = -1;
    for (let t = 1; t <= tauMax; t++) {
      let s = 0; for (let i = 0; i < W; i += 2) { const x = m[o + i] - m[o + i + t]; s += x * x; }
      run += s; d[t] = s * t / (run || 1);
    }
    for (let t = tauMin; t < tauMax; t++) { if (d[t] < (opts.threshold || 0.15)) { while (t + 1 < tauMax && d[t + 1] < d[t]) t++; tau = t; break; } }
    if (tau > 0) { const a = d[tau - 1], b = d[tau], c = d[tau + 1]; const sh = (a - c) / (2 * (a - 2 * b + c) || 1); pitches[f] = 69 + 12 * Math.log2(srd / (tau + sh) / 440); }
    if (f % 300 === 0) progress(f / frames * 0.9);
  }
  const gate = gmax * 0.06, fps = srd / hop;
  for (let f = 0; f < frames; f++) if (rmsA[f] < gate) pitches[f] = 0;
  const med = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { const w = []; for (let k = -2; k <= 2; k++) { const v = pitches[f + k]; if (v) w.push(v); } w.sort((a, b) => a - b); med[f] = w.length >= 3 ? w[w.length >> 1] : 0; }
  const notes = []; let cur = null;
  const flush = () => { if (cur && cur.n >= Math.max(3, fps * 0.07)) notes.push({ t: cur.f0 / fps, d: cur.n / fps, midi: Math.round(cur.sum / cur.n), v: Math.min(1, cur.e / cur.n / gmax * 1.6 + 0.35) }); cur = null; };
  for (let f = 0; f < frames; f++) {
    const p = med[f];
    if (!p) { flush(); continue; }
    if (cur && Math.abs(p - cur.sum / cur.n) < 0.7) { cur.sum += p; cur.n++; cur.e += rmsA[f]; }
    else { flush(); cur = { f0: f, sum: p, n: 1, e: rmsA[f] }; }
  }
  flush(); progress(1);
  const lat = (W / 2) / srd;
  return notes.map(n => ({ ...n, t: Math.max(0, n.t + lat * 0.5) }));
}

self.onmessage = e => {
  const { id, op, ch, sr, opts = {} } = e.data; curId = id;
  try {
    let result, transfer = [];
    if (op === 'tempoPitch') { result = tempoPitch(ch, opts.speed || 1, opts.semis || 0); transfer = result.map(x => x.buffer); }
    else if (op === 'separate') { result = separate(ch, sr, opts.strength ?? 0.7); transfer = [...result.vocals, ...result.inst].map(x => x.buffer); }
    else if (op === 'bpm') result = detectBpm(ch, sr);
    else if (op === 'key') result = detectKey(ch, sr);
    else if (op === 'analyze') { const b = detectBpm(ch, sr); const k = detectKey(ch, sr); result = { ...b, ...k }; }
    else if (op === 'melody') result = melody(ch, sr, opts);
    else throw new Error('Operación desconocida');
    self.postMessage({ id, result }, transfer);
  } catch (err) { self.postMessage({ id, error: err.message || String(err) }); }
};
