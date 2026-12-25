// Aplicația pornește și fără internet. Rețeaua are prioritate, copia locală e rezerva.
const CACHE = 'sala-v5';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'calc.js', 'db.js', 'manifest.webmanifest', 'haltera-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sala-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const save = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(e.request, c))); } return r; };
  if (u.hostname.endsWith('jsdelivr.net')) // versiuni fixe, deci nu se schimbă
    e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(save)));
  else if (u.origin === location.origin)
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(save).catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
