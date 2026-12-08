// Modelo del proyecto, deshacer/rehacer y guardado en el navegador (IndexedDB)
import { uid, TRACK_COLORS, debounce } from './util.js';

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function newPattern(index = 0, bars = 1) { return { id: uid(), name: LETTERS[index % 26], bars, notes: [] }; }

export function newTrack(type, opts = {}, index = 0) {
  const t = {
    id: uid(), type, name: opts.name || { synth: 'Instrumento', drums: 'Batería', sampler: 'Sampler', audio: 'Audio' }[type],
    color: opts.color || TRACK_COLORS[index % TRACK_COLORS.length],
    vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.12, dly: 0, cutoff: 1, drive: 0, clips: [],
  };
  if (type === 'synth') Object.assign(t, { preset: opts.preset || 'piano', patterns: [newPattern(0, opts.bars || 2)], curPat: 0 });
  if (type === 'drums') Object.assign(t, { kit: opts.kit || '808', patterns: [newPattern(0, 1)], curPat: 0, rev: 0.06 });
  if (type === 'sampler') Object.assign(t, { audioId: opts.audioId || null, slices: opts.slices || 8, patterns: [newPattern(0, 1)], curPat: 0 });
  if (type === 'audio') Object.assign(t, { rev: 0.05 });
  return t;
}

export function newProject(name = 'Canción nueva') {
  const p = {
    v: 1, id: uid(), name, created: Date.now(), updated: Date.now(),
    bpm: 110, swing: 0, key: 0, scale: 'major', bars: 16,
    loop: { on: false, start: 0, end: 4 }, metro: false,
    master: { vol: 0.85, low: 0, high: 0, comp: true }, fx: { delay: '3/16', fb: 0.35, room: 2.6 },
    tracks: [], assets: [], selTrack: null, chords: null,
  };
  return p;
}

export function starterProject() {
  const p = newProject('Mi canción');
  const d = newTrack('drums', { name: 'Batería', kit: '808' }, 0);
  const pat = d.patterns[0];
  [0, 8].forEach(s => pat.notes.push({ p: 0, s, l: 1, v: 0.9 }));
  [4, 12].forEach(s => pat.notes.push({ p: 2, s, l: 1, v: 0.85 }));
  for (let s = 0; s < 16; s += 2) pat.notes.push({ p: 3, s, l: 1, v: s % 4 ? 0.55 : 0.75 });
  for (let b = 0; b < 4; b++) d.clips.push({ id: uid(), start: b, pat: 0 });
  const piano = newTrack('synth', { name: 'Piano', preset: 'piano', bars: 4 }, 1);
  const bass = newTrack('synth', { name: 'Bajo', preset: 'bass', bars: 4 }, 2);
  p.tracks.push(d, piano, bass); p.selTrack = piano.id;
  return p;
}

// ---------- IndexedDB ----------
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('acorde-estudio', 2);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ['projects', 'assets', 'songs']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(store, mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store); let out;
    const r = fn(s); if (r) r.onsuccess = () => (out = r.result);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
export const DB = {
  listProjects: () => tx('projects', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.updated - x.updated)),
  getProject: id => tx('projects', 'readonly', s => s.get(id)),
  putProject: p => tx('projects', 'readwrite', s => s.put(p)),
  deleteProject: id => tx('projects', 'readwrite', s => s.delete(id)),
  getAsset: id => tx('assets', 'readonly', s => s.get(id)),
  putAsset: a => tx('assets', 'readwrite', s => s.put(a)),
  deleteAsset: id => tx('assets', 'readwrite', s => s.delete(id)),
  listSongs: () => tx('songs', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.created - x.created)),
  putSong: x => tx('songs', 'readwrite', s => s.put(x)),
  deleteSong: id => tx('songs', 'readwrite', s => s.delete(id)),
};

// ---------- almacén con historial ----------
export class Store extends EventTarget {
  constructor() {
    super();
    this.p = null; this.assets = new Map(); this.hist = []; this.future = [];
    this.ui = { clip: null, view: 'song' };
    this.saveSoon = debounce(() => this.save(), 700);
  }
  emit(what = 'all') { this.dispatchEvent(new CustomEvent('change', { detail: what })); }
  load(p) {
    this.p = p; this.hist = [JSON.stringify(p)]; this.future = []; this.ui.clip = null;
    if (!p.tracks.find(t => t.id === p.selTrack)) p.selTrack = p.tracks[0]?.id || null;
    localStorage.setItem('acorde-ultimo', p.id);
    this.emit('load');
  }
  // cambia el proyecto; commit=false para arrastres en curso
  change(fn, what = 'all', commit = true) { fn(this.p); if (commit) this.commit(); this.emit(what); }
  commit() {
    const s = JSON.stringify(this.p);
    if (s !== this.hist[this.hist.length - 1]) { this.hist.push(s); if (this.hist.length > 200) this.hist.shift(); this.future = []; }
    this.saveSoon();
  }
  undo() { if (this.hist.length < 2) return false; this.future.push(this.hist.pop()); this.restore(this.hist[this.hist.length - 1]); return true; }
  redo() { if (!this.future.length) return false; const s = this.future.pop(); this.hist.push(s); this.restore(s); return true; }
  restore(s) { const sel = this.p.selTrack; this.p = JSON.parse(s); if (this.p.tracks.find(t => t.id === sel)) this.p.selTrack = sel; this.emit('all'); this.saveSoon(); }
  async save() { if (!this.p) return; this.p.updated = Date.now(); try { await DB.putProject(JSON.parse(JSON.stringify(this.p))); } catch (e) { console.warn('No se pudo guardar', e); } }

  get track() { return this.p.tracks.find(t => t.id === this.p.selTrack) || null; }
  trackById(id) { return this.p.tracks.find(t => t.id === id); }

  // ---- audio ----
  async addAsset(buffer, name, kind = 'import', meta = {}) {
    const id = uid(), ch = [];
    for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) ch.push(buffer.getChannelData(c).slice());
    await DB.putAsset({ id, name, sr: buffer.sampleRate, ch, created: Date.now() });
    this.assets.set(id, buffer);
    this.change(p => p.assets.push({ id, name, kind, dur: buffer.duration, ...meta }), 'assets');
    return id;
  }
  assetInfo(id) { return this.p.assets.find(a => a.id === id); }
  async loadAssets() {
    for (const a of this.p.assets) {
      if (this.assets.has(a.id)) continue;
      const rec = await DB.getAsset(a.id); if (!rec) continue;
      const b = new AudioBuffer({ length: rec.ch[0].length, sampleRate: rec.sr, numberOfChannels: rec.ch.length });
      rec.ch.forEach((d, i) => b.copyToChannel(d, i));
      this.assets.set(a.id, b);
    }
  }
}
