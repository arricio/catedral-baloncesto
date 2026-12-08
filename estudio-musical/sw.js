// Acorde: guarda la aplicación para que funcione sin conexión
const CACHE = 'acorde-v4';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icono.svg', 'icono-192.png',
  'js/app.js', 'js/util.js', 'js/state.js', 'js/engine.js', 'js/instruments.js', 'js/dsp.js', 'js/dsp-worker.js', 'js/generator.js',
  'js/ui-common.js', 'js/ui-song.js', 'js/ui-editor.js', 'js/ui-mixer.js', 'js/ui-assist.js', 'js/ui-audio.js',
  'js/ui-create.js', 'js/ai.js', 'js/lyrics.js', 'js/singer.js', 'vendor/gradio-client.js', 'icono-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const url = new URL(r.url), fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !fonts) return;
  if (fonts) { e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }))); return; }
  // primero la red (para recibir mejoras); sin conexión, la copia guardada
  e.respondWith(fetch(r).then(res => { if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r).then(hit => hit || caches.match('index.html'))));
});
