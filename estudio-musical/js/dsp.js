// Puente con el worker de procesado de audio
let worker = null, seq = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./dsp-worker.js', import.meta.url));
    worker.onmessage = e => {
      const { id, progress, result, error } = e.data, job = pending.get(id); if (!job) return;
      if (progress != null) { job.onProgress?.(progress); return; }
      pending.delete(id);
      if (error) job.reject(new Error(error)); else job.resolve(result);
    };
    worker.onerror = e => { for (const j of pending.values()) j.reject(new Error(e.message || 'Error en el procesado')); pending.clear(); worker = null; };
  }
  return worker;
}

export function channelsOf(buffer, max = 2) {
  const ch = []; for (let c = 0; c < Math.min(max, buffer.numberOfChannels); c++) ch.push(buffer.getChannelData(c).slice());
  return ch;
}
export function bufferFrom(ch, sr) {
  const b = new AudioBuffer({ length: Math.max(1, ch[0].length), sampleRate: sr, numberOfChannels: ch.length });
  ch.forEach((d, i) => b.copyToChannel(d, i)); return b;
}

export function runDsp(op, buffer, opts = {}, onProgress) {
  const id = ++seq, ch = channelsOf(buffer);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, op, ch, sr: buffer.sampleRate, opts }, ch.map(c => c.buffer));
  });
}

export async function tempoPitch(buffer, speed, semis, onProgress) {
  const r = await runDsp('tempoPitch', buffer, { speed, semis }, onProgress); return bufferFrom(r, buffer.sampleRate);
}
export async function separate(buffer, strength, onProgress) {
  const r = await runDsp('separate', buffer, { strength }, onProgress);
  return { vocals: bufferFrom(r.vocals, buffer.sampleRate), inst: bufferFrom(r.inst, buffer.sampleRate) };
}
export const analyze = (buffer, onProgress) => runDsp('analyze', buffer, {}, onProgress);
export const extractMelody = (buffer, opts, onProgress) => runDsp('melody', buffer, opts, onProgress);

// operaciones rápidas en el hilo principal
export function reverseBuffer(b) { return bufferFrom(channelsOf(b).map(c => c.reverse()), b.sampleRate); }
export function normalizeBuffer(b, target = 0.95) {
  const ch = channelsOf(b); let peak = 0; for (const c of ch) for (const x of c) peak = Math.max(peak, Math.abs(x));
  if (peak > 0) { const g = target / peak; for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g; }
  return bufferFrom(ch, b.sampleRate);
}
export function cropBuffer(b, from, to) {
  const s = Math.max(0, Math.floor(from * b.sampleRate)), e = Math.min(b.length, Math.floor(to * b.sampleRate));
  return bufferFrom(channelsOf(b).map(c => c.slice(s, Math.max(s + 1, e))), b.sampleRate);
}
export function peaks(buffer, n) {
  const d0 = buffer.getChannelData(0), d1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : d0, out = new Float32Array(n), step = buffer.length / n;
  for (let i = 0; i < n; i++) { let m = 0; const a = Math.floor(i * step), e = Math.floor((i + 1) * step); for (let j = a; j < e; j += 4) { const v = Math.abs(d0[j]) + Math.abs(d1[j]); if (v > m) m = v; } out[i] = m * 0.5; }
  return out;
}
