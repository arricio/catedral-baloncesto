// Creación de canciones a partir de una descripción (estilo «describe y crea»)
import { Client } from '@gradio/client';
import { GENRES, generateSong } from './generator.js';
import { renderSong, encodeWav } from './engine.js';
import { impulse } from './instruments.js';
import { VOICES as SINGERS, pickVoices, parseLyrics, planVocals, harmonize, singVoice, toEvents } from './singer.js';

// ---------- interpretar la descripción ----------
const GENRE_WORDS = [
  ['pasodoble', /paso ?doble|torero|corrida/i], ['reggaeton', /reggaet|dembow|perreo|urbano latino/i], ['salsa', /salsa/i], ['bachata', /bachata/i],
  ['merengue', /merengue/i], ['cumbia', /cumbia/i], ['rumba', /rumba|flamenc|gipsy|gitan/i], ['bossa', /bossa|brasil/i], ['ska', /\bska\b/i],
  ['reggae', /reggae/i], ['afrobeats', /afro/i], ['trap', /\btrap\b/i], ['hiphop', /hip ?hop|rap\b|boom ?bap/i], ['rnb', /r&b|rnb|soul/i],
  ['techno', /techno|tecno/i], ['trance', /trance/i], ['dubstep', /dubstep/i], ['dnb', /drum ?(and|&|n) ?bass|dnb/i], ['house', /house/i],
  ['edm', /edm|electr[oó]nica|festival|dance/i], ['disco', /disco|años 70|funky/i], ['funk', /funk/i], ['jazz', /jazz|swing/i], ['blues', /blues/i],
  ['lofi', /lo-?fi|chill|estudiar|relaj/i], ['balada', /balada|piano y voz|lenta|emotiva/i], ['pop', /pop/i],
];
const TAGS = {
  pop: 'spanish pop, pop, catchy, polished', reggaeton: 'reggaeton, latin urban, dembow, 808', trap: 'latin trap, trap, 808 bass, hi-hats', hiphop: 'hip hop, boom bap, rap',
  rnb: 'r&b, soul, smooth', afrobeats: 'afrobeats, afropop', balada: 'ballad, piano, emotional, strings', edm: 'edm, synth, festival, euphoric', house: 'house, four on the floor, dance',
  techno: 'techno, dark, hypnotic, electronic', trance: 'trance, uplifting, supersaw', dubstep: 'dubstep, wobble bass, heavy', dnb: 'drum and bass, fast breakbeat', disco: 'disco, funky bass, strings',
  lofi: 'lo-fi hip hop, chill, mellow, vinyl', jazz: 'jazz, swing, saxophone, upright bass', blues: 'blues, electric guitar, shuffle', reggae: 'reggae, one drop, skank guitar', ska: 'ska, horns, upbeat offbeat guitar',
  funk: 'funk, slap bass, horns, groovy', salsa: 'salsa, latin, piano montuno, congas, brass, timbales', bachata: 'bachata, requinto guitar, bongos, romantic', merengue: 'merengue, tambora, güira, accordion, brass',
  cumbia: 'cumbia, accordion, guacharaca, latin', bossa: 'bossa nova, nylon guitar, soft', rumba: 'spanish rumba, flamenco guitar, palmas, cajón, gipsy', pasodoble: 'pasodoble, spanish brass band, trumpets, march, bullfight',
};
const MOODS = [
  [/triste|melanc|nostalg|desamor|llor/i, 'sad, melancholic, emotional', 'minor'], [/alegr|feliz|happy|optimis|divertid/i, 'happy, upbeat, joyful', 'major'],
  [/rom[aá]nt|amor|enamor/i, 'romantic, warm, tender', null], [/[ée]pic|potente|fuert|enérg|energ/i, 'epic, energetic, powerful', null], [/oscur|dark|misterio/i, 'dark, mysterious', 'minor'],
  [/tranquil|relaj|calm|suave/i, 'calm, soft, relaxing', null], [/fiesta|bailar|baila/i, 'party, danceable, energetic', null],
];
const VOICES = [[/voz femenina|chica|mujer|cantante femenina|femenin/i, 'female vocals'], [/voz masculina|chico|hombre|masculin/i, 'male vocals'], [/coro|coros/i, 'choir'], [/dúo|duo/i, 'male and female vocals']];
const INSTR = [[/guitarra el[ée]ctrica/i, 'electric guitar'], [/guitarra/i, 'acoustic guitar'], [/piano/i, 'piano'], [/viol[ií]n/i, 'violin'], [/trompeta|metales/i, 'trumpet, brass'], [/saxo/i, 'saxophone'], [/acorde[oó]n/i, 'accordion'], [/dulzaina/i, 'dulzaina, spanish folk oboe'], [/gaita/i, 'bagpipes, celtic'], [/sintetizador|synth/i, 'synthesizer'], [/orquesta|cuerdas/i, 'orchestra, strings'], [/caj[oó]n/i, 'cajon'], [/bater[ií]a/i, 'drums']];

export function interpret(prompt, { instrumental = false } = {}) {
  const text = prompt || '';
  let genre = GENRE_WORDS.find(([, re]) => re.test(text))?.[0] || null;
  const mood = MOODS.filter(([re]) => re.test(text));
  if (!genre) genre = mood.some(m => /triste/.test(m[1])) ? 'balada' : /fiesta|baila/i.test(text) ? 'reggaeton' : 'pop';
  const g = GENRES[genre];
  let bpm = g.bpm; const bm = text.match(/(\d{2,3})\s*bpm/i); if (bm) bpm = +bm[1];
  if (/lent[oa]/i.test(text)) bpm = Math.round(bpm * 0.85); if (/r[aá]pid[oa]/i.test(text)) bpm = Math.round(bpm * 1.12);
  const scale = mood.find(m => m[2])?.[2] === 'minor' ? (g.scale === 'major' ? 'minor' : g.scale) : mood.find(m => m[2] === 'major') && g.scale === 'minor' ? 'major' : g.scale;
  const tags = [TAGS[genre], ...mood.map(m => m[1]), ...INSTR.filter(([re]) => re.test(text)).map(i => i[1]), `${bpm} bpm`];
  if (instrumental) tags.push('instrumental'); else { tags.push(VOICES.find(([re]) => re.test(text))?.[1] || (Math.random() < 0.5 ? 'female vocals' : 'male vocals'), 'spanish vocals, sung in spanish'); }
  return { genre, bpm, scale, tags: tags.join(', ') };
}

// ---------- IA en la nube (ACE-Step 1.5 XL en Hugging Face, gratis y sin cuenta) ----------
const JAM = 'victor/ace-step-jam';      // describe → letra, estilo, portada y canción (modelo XL)
const OLD = 'ACE-Music/ACE-Step';       // reserva: modelo clásico
const clients = new Map();
function client(space) {
  if (!clients.has(space)) clients.set(space, Client.connect(space, { events: ['data', 'status'] }).catch(e => { clients.delete(space); throw e; }));
  return clients.get(space);
}
export function friendlyError(e) {
  const t = String(e?.message || e || '');
  if (/quota|exceeded|ZeroGPU|GPU|rate limit|too many/i.test(t)) return 'Se ha agotado por hoy el cupo gratuito de la IA en este dispositivo. Vuelve a intentarlo más tarde, o hazla con el modo Rápido.';
  if (/sleep|paused|building|not found|404|503|502|fetch|NetworkError|connect|metadata/i.test(t)) return 'El servidor de IA no está disponible ahora mismo (puede estar arrancando). Inténtalo en unos minutos.';
  return t || 'Error desconocido de la IA';
}
const isQuota = e => /quota|exceeded|ZeroGPU|GPU|rate limit|too many/i.test(String(e?.message || e));

async function runJob(job, { onProgress, signal, expect = 60 }) {
  const cancel = () => { try { job.cancel(); } catch (e) { /* */ } }; signal?.addEventListener('abort', cancel, { once: true });
  let sim = 0.03, t0 = Date.now(), msgTxt = 'Componiendo…';
  const tick = setInterval(() => { const k = (Date.now() - t0) / 1000 / expect; sim = Math.max(sim, Math.min(0.95, 1 - Math.exp(-2.2 * k))); onProgress?.(sim, msgTxt); }, 700);
  try {
    for await (const msg of job) {
      if (signal?.aborted) throw new Error('Cancelada');
      if (msg.type === 'status') {
        if (msg.stage === 'error') throw new Error(msg.message || 'Error en la IA');
        if (msg.stage === 'pending' && msg.position > 0) { msgTxt = `En cola: ${msg.position + 1}º${msg.eta ? ` · ~${Math.round(msg.eta)} s` : ''}`; t0 = Date.now(); }
        else if (msg.stage === 'pending' || msg.stage === 'generating') msgTxt = 'Componiendo…';
        const pd = msg.progress_data?.find(d => d.progress != null || d.length); if (pd) sim = Math.max(sim, pd.progress ?? (pd.index + 1) / pd.length);
        onProgress?.(sim, msgTxt);
      } else if (msg.type === 'data') return msg.data;
    }
    throw new Error('La IA no devolvió resultado');
  } finally { clearInterval(tick); signal?.removeEventListener('abort', cancel); }
}
const dataUrlBlob = async u => (await fetch(u)).blob();
const fmtLyrics = l => (l || '').replace(/\[(verse|chorus|bridge|intro|outro|pre-chorus|instrumental)\]/gi, (m, w) => '[' + w[0].toUpperCase() + w.slice(1).toLowerCase() + ']');

// Modo sencillo: la IA escribe la letra en español, elige el estilo, crea la portada y produce la canción
export async function cloudCreate({ description, instrumental, duration, onProgress, signal }) {
  const desc = description.trim() + (instrumental
    ? '\n\nInstrumental: sin voz ni letra (usa solo [Instrumental]).'
    : '\n\nIMPORTANT: write ALL the lyrics in Spanish from Spain (español de España), natural and singable, with rhymes. Title in Spanish. Add "spanish vocals" to the tags.');
  onProgress?.(0.02, 'Conectando con la IA…');
  try {
    const c = await client(JAM);
    onProgress?.(0.04, 'Escribiendo la letra…');
    const d = await runJob(c.submit('/create', { description: desc, audio_duration: duration, seed: -1, community: false }), { onProgress, signal, expect: 70 });
    const r = JSON.parse(typeof d?.[0] === 'string' ? d[0] : JSON.stringify(d?.[0] ?? d));
    if (!r.audio) throw new Error('La IA no devolvió audio');
    onProgress?.(0.98, 'Descargando…');
    return { blob: await dataUrlBlob(r.audio), cover: r.thumbnail ? await dataUrlBlob(r.thumbnail) : null, title: r.title, tags: r.tags, lyrics: r.lyrics };
  } catch (e) {
    if (signal?.aborted || isQuota(e)) throw e;
    console.warn('ace-step-jam /create falló; uso el modelo de reserva', e);
    const it = interpret(description, { instrumental });
    const blob = await cloudOld({ tags: it.tags, lyrics: instrumental ? '[instrumental]' : null, duration, onProgress, signal });
    return { blob, cover: null };
  }
}

// Modo personalizado: tu letra y tu estilo
export async function cloudSong({ tags, lyrics, duration, onProgress, signal }) {
  onProgress?.(0.02, 'Conectando con la IA…');
  try {
    const c = await client(JAM);
    const d = await runJob(c.submit('/generate', { prompt: tags, lyrics: fmtLyrics(lyrics) || '[Instrumental]', audio_duration: duration, infer_step: 8, guidance_scale: 7, seed: -1, lora_name_or_path: '', lora_weight: 0.8 }), { onProgress, signal, expect: 45 });
    const u = typeof d?.[0] === 'string' ? d[0] : d?.[0]?.url;
    if (!u) throw new Error('La IA no devolvió audio');
    return await dataUrlBlob(u);
  } catch (e) {
    if (signal?.aborted || isQuota(e)) throw e;
    console.warn('ace-step-jam /generate falló; uso el modelo de reserva', e);
    return cloudOld({ tags, lyrics, duration, onProgress, signal });
  }
}

// Canciones que comparte la comunidad (para la pantalla Inicio)
export async function communityFeed() {
  const c = await client(JAM);
  const res = await c.predict('/community', {});
  const raw = res?.data?.[0] ?? res?.data ?? res;
  return JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw) || '[]');
}

async function cloudOld({ tags, lyrics, duration, onProgress, signal }) {
  const c = await client(OLD);
  const api = await c.view_api().catch(() => null);
  let endpoint = '/__call__';
  if (api?.named_endpoints) {
    const all = [...Object.entries(api.named_endpoints), ...Object.entries(api.unnamed_endpoints || {}).map(([k, v]) => [Number(k), v])];
    const cand = all.filter(([, v]) => { const ls = v.parameters.map(p => p.label || p.parameter_name || ''); return ls.some(l => /lyric/i.test(l)) && ls.some(l => /duration/i.test(l)) && ls.some(l => /audio2audio/i.test(l)) && !ls.some(l => /source|retake|repaint|edit|extend/i.test(l)); });
    if (cand.length) endpoint = cand.sort((a, b) => a[1].parameters.length - b[1].parameters.length)[0][0];
  }
  const data = [duration, tags, lyrics || '[instrumental]', 60, 15, 'euler', 'apg', 10, null, 0.5, 0, 3, true, false, true, null, 0, 0, false, 0.5, null, 'none'];
  const out = await runJob(c.submit(endpoint, data), { onProgress, signal, expect: 60 });
  const f = findFile(out); if (!f) throw new Error('La IA no devolvió audio');
  const res = await fetch(f.url); if (!res.ok) throw new Error('No se pudo descargar la canción');
  return res.blob();
}
function findFile(d) {
  const st = [d];
  while (st.length) { const x = st.pop(); if (!x || typeof x !== 'object') continue; if (x.url && /\.(wav|mp3|flac|ogg|m4a)(\?|$)/i.test(x.url + (x.orig_name || x.path || ''))) return x; if (x.url && (x.mime_type || '').startsWith('audio')) return x; st.push(...Object.values(x)); }
  return null;
}

// ---------- motor propio, sin conexión (con cantantes propios) ----------
const SEC = { verse: 'Estrofa', chorus: 'Estribillo', bridge: 'Puente' };
const wait = () => new Promise(r => setTimeout(r, 0));
export async function localSong({ prompt, seed, lyrics = '', instrumental = true, duration = 120, voice = null, second = null, arrange = null, onProgress }) {
  const it = interpret(prompt, { instrumental: true });
  const key = (seed >>> 3) % 12;
  const blocks = instrumental ? [] : parseLyrics(lyrics);
  if (!blocks.length) {
    const length = duration <= 60 ? 'corta' : duration >= 200 ? 'larga' : 'normal';
    onProgress?.(0.2, 'Componiendo y mezclando…');
    const p = generateSong({ genre: it.genre, key, scale: it.scale, bpm: it.bpm, length, seed });
    const buf = await renderSong(p, new Map());
    return { project: p, blob: encodeWav(buf, 16), duration: buf.duration, genre: it.genre };
  }
  // estructura según la letra y la duración elegida
  const barSec = 240 / it.bpm, target = Math.max(12, Math.round(duration / barSec));
  const struct = [['Intro', 4]]; let total = 8;
  blocks.forEach((b, i) => { const bb = Math.min(16, Math.max(8, Math.ceil(b.lines.length / 4) * 8)); if (struct.length > 1 && total + bb > target) return; struct.push([SEC[b.type], bb, i]); total += bb; });
  if (struct.length === 1) { const i = Math.max(0, blocks.findIndex(b => b.type === 'chorus')); struct.push([SEC[blocks[i].type], 8, i]); }
  struct.push(['Final', 4]);
  const pv = pickVoices(prompt, it.genre, seed);
  const main = voice || pv.main, arr = arrange || pv.arrange;
  let sec = second || pv.second; if (sec === main) sec = SINGERS[main].g === 'f' ? 'javier' : 'lucia';
  const p = generateSong({ genre: it.genre, key, scale: it.scale, bpm: it.bpm, seed, structure: struct });
  const lead = p.tracks.find(t => t.name === 'Melodía'); if (lead) lead.mute = true;
  onProgress?.(0.08, 'Componiendo la melodía de la voz…');
  const lines = planVocals(p, blocks, { voice: main, seed });
  // reparto de voces según el arreglo
  const shift = (a, b) => { const d = (SINGERS[b].lo + SINGERS[b].hi) / 2 - (SINGERS[a].lo + SINGERS[a].hi) / 2; return Math.abs(d) >= 8 ? Math.sign(d) * 12 : 0; };
  const same = g => Object.keys(SINGERS).filter(k => SINGERS[k].g === g && k !== main);
  const parts = {}; const add = (v, notes, o = {}) => { const k = v + (o.tag || ''); (parts[k] ||= { voice: v, notes: [], gain: o.gain ?? 1, pan: o.pan ?? 0, detune: o.detune || 0, delay: o.delay || 0 }).notes.push(...notes); };
  let verseN = 0;
  for (const ln of lines) {
    const isCh = ln.type === 'chorus';
    if (ln.li === 0 && ln.type === 'verse') verseN++;
    if (arr === 'duo') {
      const who = isCh || ln.type === 'bridge' ? main : verseN % 2 ? main : sec;
      add(who, who === main ? ln.notes : ln.notes.map(n => ({ ...n, midi: n.midi + shift(main, sec) })));
      if (isCh) add(sec, harmonize(ln.notes, p, 2).map(n => ({ ...n, midi: n.midi + shift(main, sec) })), { gain: 0.75, pan: 0.25 });
    } else {
      add(main, ln.notes);
      if ((arr === 'coros' && isCh) || arr === 'coro') {
        const b1 = same(SINGERS[main].g)[seed % 3], b2 = same(SINGERS[main].g)[(seed + 1) % 3];
        add(b1, harmonize(ln.notes, p, 2), { gain: 0.42, pan: -0.45, tag: 'h' });
        add(b2, ln.notes, { gain: 0.32, pan: 0.45, detune: 0.08, delay: 0.012, tag: 'u' });
        if (arr === 'coro') { add(sec, ln.notes.map(n => ({ ...n, midi: n.midi + shift(main, sec) })), { gain: 0.5, pan: 0.2, tag: 'o' }); add(b1, harmonize(ln.notes, p, -3), { gain: 0.3, pan: 0.6, tag: 'l' }); }
      }
    }
  }
  onProgress?.(0.15, 'Tocando la base…');
  const instr = await renderSong(p, new Map());
  const sr = instr.sampleRate, dur = instr.duration, list = Object.values(parts);
  const rendered = [];
  for (let i = 0; i < list.length; i++) {
    onProgress?.(0.45 + 0.35 * (i / list.length), `Cantando: ${SINGERS[list[i].voice].name}…`); await wait();
    const pt = list[i];
    rendered.push({ ...pt, data: singVoice(toEvents(pt.notes, p), { voice: pt.voice, sr, dur, seed: seed + i * 17, detune: pt.detune, delay: pt.delay }) });
  }
  onProgress?.(0.85, 'Mezclando…');
  // pista de voces para el estudio (sin efectos)
  const vox = new Float32Array(instr.length);
  for (const r of rendered) for (let j = 0; j < vox.length; j++) vox[j] += r.data[j] * r.gain * 0.5;
  // mezcla final
  const ctx = new OfflineAudioContext(2, instr.length, sr);
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -4; master.ratio.value = 16; master.attack.value = 0.003; master.release.value = 0.12; master.connect(ctx.destination);
  const is = ctx.createBufferSource(); is.buffer = instr; const ig = ctx.createGain(); ig.gain.value = 0.78; is.connect(ig).connect(master); is.start();
  const vbus = ctx.createGain(), hp = ctx.createBiquadFilter(), pres = ctx.createBiquadFilter(), comp = ctx.createDynamicsCompressor(), vg = ctx.createGain();
  hp.type = 'highpass'; hp.frequency.value = 110; pres.type = 'peaking'; pres.frequency.value = 2900; pres.gain.value = 3; pres.Q.value = 0.8;
  comp.threshold.value = -20; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.15; vg.gain.value = 0.62;
  vbus.connect(hp).connect(pres).connect(comp).connect(vg).connect(master);
  const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 2.4); const rg = ctx.createGain(); rg.gain.value = 0.22; comp.connect(rev).connect(rg).connect(master);
  const dl = ctx.createDelay(2), fb = ctx.createGain(), dg = ctx.createGain(); dl.delayTime.value = 60 / p.bpm * 0.75; fb.gain.value = 0.22; dg.gain.value = 0.08; comp.connect(dl); dl.connect(fb).connect(dl); dl.connect(dg).connect(master);
  for (const r of rendered) {
    const b = ctx.createBuffer(1, r.data.length, sr); b.copyToChannel(r.data, 0);
    const src = ctx.createBufferSource(), pan = ctx.createStereoPanner(), g = ctx.createGain(); src.buffer = b; pan.pan.value = r.pan; g.gain.value = r.gain;
    src.connect(g).connect(pan).connect(vbus); src.start();
  }
  const out = await ctx.startRendering();
  const vb = new AudioBuffer({ length: vox.length, sampleRate: sr, numberOfChannels: 1 }); vb.copyToChannel(vox, 0);
  return { project: p, blob: encodeWav(out, 16), vocal: encodeWav(vb, 16), duration: out.duration, genre: it.genre, voices: { main, second: sec, arrange: arr } };
}
