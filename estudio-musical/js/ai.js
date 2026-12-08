// Creación de canciones a partir de una descripción (estilo «describe y crea»)
import { Client } from '@gradio/client';
import { GENRES, generateSong } from './generator.js';
import { renderSong, encodeWav } from './engine.js';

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

// ---------- IA en la nube (ACE-Step en Hugging Face, gratis) ----------
const SPACE = 'ACE-Music/ACE-Step';
let clientP = null, clientTok = null;
async function client(token) {
  if (!clientP || clientTok !== token) { clientTok = token; clientP = Client.connect(SPACE, { events: ['data', 'status'], ...(token ? { token } : {}) }).catch(e => { clientP = null; throw e; }); }
  return clientP;
}
export function friendlyError(e) {
  const t = String(e?.message || e || '');
  if (/quota|exceeded|ZeroGPU|GPU|rate limit|too many/i.test(t)) return 'Se ha agotado el cupo gratuito de la IA por ahora. Pon tu token de Hugging Face en Ajustes (es gratis) o espera un rato.';
  if (/sleep|paused|building|not found|404|503|502|fetch|NetworkError|connect|metadata/i.test(t)) return 'El servidor de IA no está disponible ahora mismo (puede estar arrancando). Inténtalo en unos minutos.';
  return t || 'Error desconocido de la IA';
}

export async function cloudSong({ tags, lyrics, duration, token, onProgress, signal }) {
  const c = await client(token);
  const api = await c.view_api().catch(() => null);
  let endpoint = '/__call__';
  if (api?.named_endpoints) {
    const all = [...Object.entries(api.named_endpoints), ...Object.entries(api.unnamed_endpoints || {}).map(([k, v]) => [Number(k), v])];
    const cand = all.filter(([, v]) => { const ls = v.parameters.map(p => p.label || p.parameter_name || ''); return ls.some(l => /lyric/i.test(l)) && ls.some(l => /duration/i.test(l)) && ls.some(l => /audio2audio/i.test(l)) && !ls.some(l => /source|retake|repaint|edit|extend/i.test(l)); });
    if (cand.length) endpoint = cand.sort((a, b) => a[1].parameters.length - b[1].parameters.length)[0][0];
  }
  const data = [duration, tags, lyrics || '[instrumental]', 60, 15, 'euler', 'apg', 10, null, 0.5, 0, 3, true, false, true, null, 0, 0, false, 0.5, null, 'none'];
  const job = c.submit(endpoint, data);
  const cancel = () => { try { job.cancel(); } catch (e) { /* */ } }; signal?.addEventListener('abort', cancel, { once: true });
  let sim = 0; const tick = setInterval(() => { sim = Math.min(0.92, sim + (0.92 - sim) * 0.03); onProgress?.(sim, null); }, 800);
  try {
    for await (const msg of job) {
      if (msg.type === 'status') {
        if (msg.stage === 'error') throw new Error(msg.message || 'Error en la IA');
        if (msg.stage === 'pending' && msg.queue && msg.position > 0) onProgress?.(sim, `En cola: posición ${msg.position + 1}${msg.eta ? ` · ~${Math.round(msg.eta)} s` : ''}`);
        const pd = msg.progress_data?.find(d => d.progress != null || d.length); if (pd) { sim = Math.max(sim, pd.progress ?? (pd.index + 1) / pd.length); onProgress?.(sim, 'Componiendo…'); }
      } else if (msg.type === 'data') {
        const f = findFile(msg.data); if (!f) throw new Error('La IA no devolvió audio');
        const res = await fetch(f.url, token ? { headers: { Authorization: 'Bearer ' + token } } : {});
        if (!res.ok) throw new Error('No se pudo descargar la canción');
        onProgress?.(1, 'Lista'); return await res.blob();
      }
    }
    throw new Error('La IA no devolvió resultado');
  } finally { clearInterval(tick); signal?.removeEventListener('abort', cancel); }
}
function findFile(d) {
  const st = [d];
  while (st.length) { const x = st.pop(); if (!x || typeof x !== 'object') continue; if (x.url && /\.(wav|mp3|flac|ogg|m4a)(\?|$)/i.test(x.url + (x.orig_name || x.path || ''))) return x; if (x.url && (x.mime_type || '').startsWith('audio')) return x; st.push(...Object.values(x)); }
  return null;
}

// ---------- motor propio, sin conexión ----------
export async function localSong({ prompt, seed }) {
  const it = interpret(prompt, { instrumental: true });
  const length = /corta|breve/i.test(prompt) ? 'corta' : /larga/i.test(prompt) ? 'larga' : 'normal';
  const key = (seed >>> 3) % 12;
  const p = generateSong({ genre: it.genre, key, scale: it.scale, bpm: it.bpm, length, seed });
  const buf = await renderSong(p, new Map());
  return { project: p, blob: encodeWav(buf, 16), duration: buf.duration, genre: it.genre };
}
