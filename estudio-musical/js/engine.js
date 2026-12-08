// Motor de audio: mezclador, secuenciador con anticipación, grabación y exportación
import { synthVoice, drumVoice, sliceVoice, impulse, driveCurve, SYNTHS, DRUM_GM } from './instruments.js';

const cutoffHz = c => 60 * Math.pow(20000 / 60, c);
export const stepDur = p => 60 / p.bpm / 4;
export const barSec = p => stepDur(p) * 16;
export function delaySeconds(p) { const [n, d] = (p.fx.delay || '3/16').split('/').map(Number); return Math.min(3.9, (60 / p.bpm) * 4 * n / d); }

export function clipAt(tr, bar) {
  for (const c of tr.clips) {
    const pat = tr.patterns?.[c.pat]; if (!pat) continue;
    if (bar >= c.start && bar < c.start + pat.bars) return c;
  }
  return null;
}
export function audioClipLen(c, buf) { if (!buf) return 0; const te = c.trimEnd > 0 ? Math.min(c.trimEnd, buf.duration) : buf.duration; return Math.max(0, te - (c.trimStart || 0)); }

function setP(G, param, v) { if (G.rt) param.setTargetAtTime(v, G.ctx.currentTime, 0.015); else param.value = v; }

export function buildGraph(ctx, p, rt) {
  const G = { ctx, rt, strips: new Map() };
  G.input = ctx.createGain();
  G.low = ctx.createBiquadFilter(); G.low.type = 'lowshelf'; G.low.frequency.value = 180;
  G.high = ctx.createBiquadFilter(); G.high.type = 'highshelf'; G.high.frequency.value = 7000;
  G.comp = ctx.createDynamicsCompressor(); G.comp.threshold.value = -16; G.comp.ratio.value = 2.5; G.comp.attack.value = 0.012; G.comp.release.value = 0.2; G.comp.knee.value = 8;
  G.lim = ctx.createDynamicsCompressor(); G.lim.threshold.value = -1.5; G.lim.knee.value = 0; G.lim.ratio.value = 20; G.lim.attack.value = 0.002; G.lim.release.value = 0.08;
  G.out = ctx.createGain();
  G.input.connect(G.low); G.low.connect(G.high); G.high.connect(G.comp); G.comp.connect(G.lim); G.lim.connect(G.out); G.out.connect(ctx.destination);
  G.rin = ctx.createGain(); G.conv = ctx.createConvolver(); G.conv.buffer = impulse(ctx, p.fx.room || 2.6); G.rin.connect(G.conv); G.conv.connect(G.input);
  G.din = ctx.createGain(); G.delay = ctx.createDelay(4); G.fb = ctx.createGain(); G.dlp = ctx.createBiquadFilter(); G.dlp.type = 'lowpass'; G.dlp.frequency.value = 3800;
  G.din.connect(G.delay); G.delay.connect(G.dlp); G.dlp.connect(G.fb); G.fb.connect(G.delay); G.dlp.connect(G.input);
  if (rt) {
    G.analyser = ctx.createAnalyser(); G.analyser.fftSize = 2048; G.analyser.smoothingTimeConstant = 0.8; G.out.connect(G.analyser);
    G.click = ctx.createGain(); G.click.gain.value = 0.5; G.click.connect(ctx.destination);
  }
  applyMaster(G, p);
  return G;
}

export function applyMaster(G, p) {
  const m = p.master;
  setP(G, G.out.gain, m.vol * m.vol * 1.2);
  setP(G, G.low.gain, m.low); setP(G, G.high.gain, m.high);
  setP(G, G.comp.ratio, m.comp ? 2.5 : 1); setP(G, G.lim.ratio, m.comp ? 20 : 1);
  setP(G, G.delay.delayTime, delaySeconds(p)); setP(G, G.fb.gain, p.fx.fb ?? 0.35);
  if (G.room !== p.fx.room) { G.room = p.fx.room; G.conv.buffer = impulse(G.ctx, p.fx.room || 2.6); }
}

function makeStrip(G) {
  const ctx = G.ctx, s = {};
  s.input = ctx.createGain(); s.drive = ctx.createWaveShaper(); s.filter = ctx.createBiquadFilter(); s.filter.type = 'lowpass'; s.filter.Q.value = 1.2;
  s.vol = ctx.createGain(); s.pan = ctx.createStereoPanner(); s.rev = ctx.createGain(); s.dly = ctx.createGain();
  s.input.connect(s.drive); s.drive.connect(s.filter); s.filter.connect(s.vol); s.vol.connect(s.pan); s.pan.connect(G.input);
  s.vol.connect(s.rev); s.rev.connect(G.rin); s.vol.connect(s.dly); s.dly.connect(G.din);
  if (G.rt) { s.an = ctx.createAnalyser(); s.an.fftSize = 512; s.pan.connect(s.an); }
  return s;
}

export function syncStrips(G, p) {
  const anySolo = p.tracks.some(t => t.solo);
  for (const t of p.tracks) {
    let s = G.strips.get(t.id); if (!s) { s = makeStrip(G); G.strips.set(t.id, s); }
    const audible = !t.mute && (!anySolo || t.solo);
    const v = audible ? t.vol * t.vol / (1 + t.drive * 1.6) : 0;
    setP(G, s.vol.gain, v); setP(G, s.pan.pan, t.pan);
    setP(G, s.rev.gain, t.rev); setP(G, s.dly.gain, t.dly);
    setP(G, s.filter.frequency, cutoffHz(t.cutoff));
    const dk = Math.round(t.drive * 20);
    if (s.dk !== dk) { s.dk = dk; s.drive.curve = dk ? driveCurve(t.drive) : null; s.drive.oversample = dk ? '2x' : 'none'; }
  }
  for (const [id, s] of G.strips) if (!p.tracks.find(t => t.id === id)) { try { s.pan.disconnect(); s.vol.disconnect(); } catch (e) { /* */ } G.strips.delete(id); }
}

// programa un paso (semicorchea) de la canción
export function scheduleStep(env, step, time, disc, loopEndTime) {
  const { p, G, ctx } = env, sd = stepDur(p), bar = Math.floor(step / 16);
  for (const tr of p.tracks) {
    const s = G.strips.get(tr.id); if (!s) continue;
    if (tr.type === 'audio') {
      for (const c of tr.clips) {
        const buf = env.assets.get(c.audioId); if (!buf) continue;
        const len = audioClipLen(c, buf), ts = c.trimStart || 0, cs = c.start * sd * 16 + (c.offset || 0), ss = step * sd;
        if (cs >= ss && cs < ss + sd) startAudio(env, s, buf, time + (cs - ss), ts, len, c, loopEndTime);
        else if (disc && cs < ss && cs + len > ss) startAudio(env, s, buf, time, ts + (ss - cs), len - (ss - cs), c, loopEndTime, true);
      }
      continue;
    }
    const clip = clipAt(tr, bar); if (!clip) continue;
    const pat = tr.patterns[clip.pat], local = step - clip.start * 16;
    for (const n of pat.notes) {
      if (n.s < local || n.s >= local + 1) continue;
      let t = time + (n.s - local) * sd;
      if (p.swing && Number.isInteger(n.s) && n.s % 2 === 1) t += p.swing * sd * 0.66;
      const dur = Math.max(0.03, n.l * sd);
      if (tr.type === 'synth') synthVoice(ctx, s.input, tr.preset, n.p, t, n.v).release(t + dur);
      else if (tr.type === 'drums') drumVoice(ctx, s.input, tr.kit, n.p, t, n.v);
      else if (tr.type === 'sampler') sliceVoice(ctx, s.input, env.assets.get(tr.audioId), tr.slices, n.p, t, n.v, n.l > 1 ? null : null);
    }
  }
}

function startAudio(env, s, buf, at, off, dur, c, loopEndTime, cont) {
  if (dur <= 0.005) return;
  const ctx = env.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), gain = c.gain ?? 1;
  src.buffer = buf; src.connect(g); g.connect(s.input);
  const fi = cont ? 0.01 : Math.max(0.003, c.fadeIn || 0.003), fo = Math.max(0.005, c.fadeOut || 0.005);
  let end = at + dur; if (loopEndTime != null && end > loopEndTime) end = loopEndTime;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + fi);
  g.gain.setValueAtTime(gain, Math.max(at + fi, end - fo)); g.gain.linearRampToValueAtTime(0, end);
  src.start(at, off, dur); src.stop(end + 0.01);
  env.sources.add(src); src.onended = () => env.sources.delete(src);
}

// ------------------------------------------------------------------
export class Engine extends EventTarget {
  constructor(store) { super(); this.store = store; this.ctx = null; this.playing = false; this.pos = 0; this.live = new Map(); this.timeline = []; }
  get p() { return this.store.p; }
  async ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.G = buildGraph(this.ctx, this.p, true);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.sync();
    return this.ctx;
  }
  sync() { if (!this.G) return; applyMaster(this.G, this.p); syncStrips(this.G, this.p); }
  rebuild() { // al cargar otro proyecto
    if (!this.G) return; this.stop();
    for (const s of this.G.strips.values()) { try { s.pan.disconnect(); } catch (e) { /* */ } }
    this.G.strips.clear(); this.sync();
  }
  gateInputs() { // corta en seco todo lo que suena y prepara entradas nuevas
    if (!this.G) return; const now = this.ctx.currentTime;
    for (const s of this.G.strips.values()) {
      const old = s.input; old.gain.setTargetAtTime(0, now, 0.01); setTimeout(() => { try { old.disconnect(); } catch (e) { /* */ } }, 200);
      s.input = this.ctx.createGain(); s.input.connect(s.drive);
    }
    this.live.clear();
  }
  async play(from = this.pos, opts = {}) {
    await this.ensure();
    if (this.playing) this.stop(true);
    const ctx = this.ctx, p = this.p, sd = stepDur(p);
    this.env = { ctx, G: this.G, p, assets: this.store.assets, sources: new Set() };
    this.startStep = from; this.nextStep = from; this.disc = true; this.endAt = null; this.timeline = [];
    this.nextTime = ctx.currentTime + 0.08 + (opts.countIn ? sd * 16 : 0);
    this.playStartTime = this.nextTime;
    if (opts.countIn) for (let i = 0; i < 4; i++) this.click(this.nextTime - sd * 16 + i * sd * 4, i === 0);
    this.playing = true; this.forceMetro = !!opts.countIn && opts.metroDuring;
    this.timer = setInterval(() => this.tick(), 25); this.tick();
    this.emit('transport');
  }
  tick() {
    const p = this.p, ctx = this.ctx; if (!this.playing) return;
    if (this.endAt != null) { if (ctx.currentTime >= this.endAt) this.stop(); return; }
    while (this.nextTime < ctx.currentTime + 0.13) {
      const sd = stepDur(p), L = p.loop, looping = L.on && L.end > L.start, ls = L.start * 16, le = L.end * 16;
      if (looping && this.nextStep >= le && this.startStep < le) { this.nextStep = ls; this.disc = true; this.env.sources.forEach(s => { try { s.stop(this.nextTime); } catch (e) { /* */ } }); }
      if (!looping && this.nextStep >= p.bars * 16 && !this.recording) { this.endAt = this.nextTime + 0.1; return; }
      const step = this.nextStep, let_ = looping && step < le ? this.nextTime + (le - step) * sd : null;
      scheduleStep(this.env, step, this.nextTime, this.disc, let_);
      if ((p.metro || this.forceMetro) && step % 4 === 0) this.click(this.nextTime, step % 16 === 0);
      this.timeline.push({ step, time: this.nextTime }); if (this.timeline.length > 64) this.timeline.shift();
      this.disc = false; this.nextStep++; this.nextTime += sd;
    }
  }
  stop(keepPos) {
    if (!this.playing) { if (!keepPos) { this.pos = 0; this.emit('transport'); } return; }
    clearInterval(this.timer); this.playing = false;
    this.env?.sources.forEach(s => { try { s.stop(); } catch (e) { /* */ } });
    this.gateInputs();
    if (!keepPos) this.pos = this.startStep;
    this.emit('transport');
  }
  pause() { if (!this.playing) return; const pos = this.currentStep(); this.stop(true); this.pos = Math.floor(pos); this.emit('transport'); }
  seek(step) { step = Math.max(0, Math.floor(step)); if (this.playing) this.play(step); else { this.pos = step; this.emit('transport'); } }
  currentStep() {
    if (!this.playing) return this.pos;
    const now = this.ctx.currentTime - (this.ctx.outputLatency || 0) * 0.5; let e = null;
    for (const x of this.timeline) { if (x.time <= now) e = x; else break; }
    if (!e) return this.startStep;
    return e.step + Math.min(1, (now - e.time) / stepDur(this.p));
  }
  click(t, accent) {
    if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = accent ? 1760 : 1175; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(this.G.click); o.start(t); o.stop(t + 0.08);
  }
  // ---- tocar en directo (teclado, rejilla, piano) ----
  async noteOn(tr, midi, vel = 0.85) {
    if (!tr) return; await this.ensure(); const s = this.G.strips.get(tr.id); if (!s) return;
    const t = this.ctx.currentTime + 0.005, key = tr.id + ':' + midi;
    if (tr.type === 'synth') { this.live.get(key)?.release(t); this.live.set(key, synthVoice(this.ctx, s.input, tr.preset, midi, t, vel)); }
    else if (tr.type === 'drums') drumVoice(this.ctx, s.input, tr.kit, midi, t, vel);
    else if (tr.type === 'sampler') sliceVoice(this.ctx, s.input, this.store.assets.get(tr.audioId), tr.slices, midi, t, vel);
  }
  noteOff(tr, midi) { if (!tr || !this.ctx) return; const key = tr.id + ':' + midi, v = this.live.get(key); if (v) { v.release(this.ctx.currentTime + 0.01); this.live.delete(key); } }
  async preview(tr, midi, dur = 0.35, vel = 0.8) { await this.noteOn(tr, midi, vel); setTimeout(() => this.noteOff(tr, midi), dur * 1000); }
  async auditionBuffer(buf, off = 0, dur) {
    await this.ensure(); this.stopAudition();
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.G.input); s.start(0, off, dur); this.aud = s; return s;
  }
  stopAudition() { try { this.aud?.stop(); } catch (e) { /* */ } this.aud = null; }

  // ---- grabación de micrófono ----
  async startRecording(fromBar, monitor) {
    await this.ensure();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no permite usar el micrófono.');
    if (!this.mic) this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = this.ctx.createMediaStreamSource(this.mic);
    this.micAn = this.ctx.createAnalyser(); this.micAn.fftSize = 1024; src.connect(this.micAn);
    if (monitor) { this.monGain = this.ctx.createGain(); this.monGain.gain.value = 0.9; src.connect(this.monGain); this.monGain.connect(this.G.input); }
    const mr = new MediaRecorder(this.mic), chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    const started = new Promise(r => (mr.onstart = r)); mr.start(); await started;
    const recT0 = this.ctx.currentTime;
    this.recording = { mr, chunks, recT0, fromBar, src };
    await this.play(fromBar * 16, { countIn: true, metroDuring: false });
    this.recording.playT0 = this.playStartTime;
    this.emit('transport');
  }
  async stopRecording() {
    const r = this.recording; if (!r) return null;
    this.recording = null; this.stop(true);
    try { r.src.disconnect(); this.monGain?.disconnect(); } catch (e) { /* */ }
    const done = new Promise(res => (r.mr.onstop = res)); r.mr.stop(); await done;
    const blob = new Blob(r.chunks, { type: r.mr.mimeType });
    const buf = await this.ctx.decodeAudioData(await blob.arrayBuffer());
    const lat = (this.ctx.outputLatency || this.ctx.baseLatency || 0.01) + 0.012;
    const trim = Math.max(0, r.playT0 - r.recT0 + lat);
    const start = Math.floor(trim * buf.sampleRate), len = Math.max(1, buf.length - start);
    const out = new AudioBuffer({ length: len, sampleRate: buf.sampleRate, numberOfChannels: 1 });
    const mono = new Float32Array(len);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[start + i] / buf.numberOfChannels; }
    out.copyToChannel(mono, 0);
    this.emit('transport');
    return { buffer: out, fromBar: r.fromBar };
  }
  micLevel() { if (!this.micAn) return 0; const d = new Float32Array(this.micAn.fftSize); this.micAn.getFloatTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); return m; }
  emit(t) { this.dispatchEvent(new Event(t)); }
}

// ---- render sin tiempo real (exportar) ----
export async function renderSong(p, assets, { soloTrack = null, sr = 44100, fromBar = 0, toBar = null, tail = 2.5 } = {}) {
  toBar = toBar ?? p.bars;
  const sd = stepDur(p), steps = (toBar - fromBar) * 16, dur = steps * sd + tail;
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
  const pp = soloTrack ? { ...p, tracks: p.tracks.map(t => ({ ...t, solo: false, mute: t.id !== soloTrack })) } : p;
  const G = buildGraph(ctx, pp, false); syncStrips(G, pp);
  const env = { ctx, G, p: pp, assets, sources: new Set() };
  // se programa por tramos mientras se renderiza: si se programa todo de golpe el coste crece de forma cuadrática
  // cada tramo usa sus propios buses, que se desconectan cuando sus notas ya han sonado
  const buses = [];
  const sched = (a, b) => {
    const strips = new Map();
    for (const [id, st] of G.strips) { const bus = ctx.createGain(); bus.connect(st.input); strips.set(id, { ...st, input: bus }); }
    buses.push({ end: 0.02 + b * sd + 8, nodes: [...strips.values()].map(x => x.input) });
    const e2 = { ...env, G: { ...G, strips } };
    for (let i = a; i < b; i++) scheduleStep(e2, fromBar * 16 + i, 0.02 + i * sd, i === 0, null);
  };
  const AHEAD = 32, q = 128 / sr;
  sched(0, Math.min(steps, AHEAD));
  for (let s = AHEAD; s < steps; s += 16) {
    const at = Math.floor((0.02 + (s - AHEAD / 2) * sd) / q) * q;
    ctx.suspend(at).then(() => {
      for (const bu of buses) if (bu.nodes && bu.end < at) { bu.nodes.forEach(n => n.disconnect()); bu.nodes = null; }
      sched(s, Math.min(steps, s + 16)); ctx.resume();
    });
  }
  return ctx.startRendering();
}

export function encodeWav(buffer, bits = 16) {
  const nc = buffer.numberOfChannels, sr = buffer.sampleRate, len = buffer.length, bps = bits / 8;
  const ab = new ArrayBuffer(44 + len * nc * bps), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + len * nc * bps, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, nc, true); v.setUint32(24, sr, true); v.setUint32(28, sr * nc * bps, true); v.setUint16(32, nc * bps, true); v.setUint16(34, bits, true);
  w(36, 'data'); v.setUint32(40, len * nc * bps, true);
  const ch = []; for (let c = 0; c < nc; c++) ch.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < nc; c++) {
    const x = Math.max(-1, Math.min(1, ch[c][i]));
    if (bits === 16) { v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7FFF, true); o += 2; }
    else { const y = Math.round(x * 0x7FFFFF); v.setUint8(o, y & 255); v.setUint8(o + 1, (y >> 8) & 255); v.setUint8(o + 2, (y >> 16) & 255); o += 3; }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export function exportMidi(p) {
  const PPQ = 480, tick16 = PPQ / 4, tracks = [];
  const vlq = n => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
  const str = s => Array.from(new TextEncoder().encode(s));
  const head = [];
  const usPerQ = Math.round(60000000 / p.bpm);
  head.push(0, 0xFF, 0x51, 3, (usPerQ >> 16) & 255, (usPerQ >> 8) & 255, usPerQ & 255, 0, 0xFF, 0x58, 4, 4, 2, 24, 8);
  const nm = str(p.name); head.push(0, 0xFF, 0x03, ...vlq(nm.length), ...nm, 0, 0xFF, 0x2F, 0);
  tracks.push(head);
  let chan = 0;
  for (const tr of p.tracks) {
    if (tr.type === 'audio') continue;
    const isDrum = tr.type === 'drums', ch = isDrum ? 9 : (chan === 9 ? ++chan : chan) % 16; if (!isDrum) chan++;
    const ev = [];
    for (const c of tr.clips) {
      const pat = tr.patterns[c.pat]; if (!pat) continue;
      for (const n of pat.notes) {
        const key = isDrum ? DRUM_GM[n.p] : tr.type === 'sampler' ? 60 + n.p : n.p;
        const t0 = Math.round((c.start * 16 + n.s) * tick16), t1 = t0 + Math.max(1, Math.round((isDrum ? 0.5 : n.l) * tick16));
        const vel = Math.max(1, Math.min(127, Math.round(n.v * 127)));
        ev.push([t0, 1, 0x90 | ch, key, vel], [t1, 0, 0x80 | ch, key, 0]);
      }
    }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const nm2 = str(tr.name), data = [0, 0xFF, 0x03, ...vlq(nm2.length), ...nm2];
    if (!isDrum) data.push(0, 0xC0 | ch, SYNTHS[tr.preset]?.gm ?? 0);
    let last = 0;
    for (const e of ev) { data.push(...vlq(e[0] - last), e[2], e[3], e[4]); last = e[0]; }
    data.push(0, 0xFF, 0x2F, 0); tracks.push(data);
  }
  const out = [...str('MThd'), 0, 0, 0, 6, 0, 1, (tracks.length >> 8) & 255, tracks.length & 255, (PPQ >> 8) & 255, PPQ & 255];
  for (const d of tracks) out.push(...str('MTrk'), (d.length >>> 24) & 255, (d.length >> 16) & 255, (d.length >> 8) & 255, d.length & 255, ...d);
  return new Blob([new Uint8Array(out)], { type: 'audio/midi' });
}
