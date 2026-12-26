// ================= UNTUK KARYAWAN =================
/* Service worker - Absensi Karyawan
   Naikkan VERSI setiap kali index.html diubah agar pengguna mendapat versi terbaru. */
const VERSI = 'absensi-v8-' + self.registration.scope;   // unik per folder, aman bila admin & karyawan satu domain
const SHELL = ['./', './index.html', './manifest.json',
  './icon-192.png', './icon-512.png'];

// Host yang boleh disimpan di cache (pustaka statis). Firestore/Auth TIDAK pernah disentuh.
const CDN_OK = ['cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI && k.endsWith(self.registration.scope)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Halaman utama: jaringan dulu, cadangan dari cache saat offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const salin = res.clone();
        caches.open(VERSI).then(c => c.put(req, salin));
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  const lokal = url.origin === self.location.origin;
  const pustaka = CDN_OK.includes(url.hostname) && url.pathname.indexOf('/firestore') === -1;
  if (!lokal && !pustaka) return;               // biarkan browser (Firebase API, dll.)

  // Stale-while-revalidate
  e.respondWith(
    caches.open(VERSI).then(c =>
      c.match(req).then(cached => {
        const jaringan = fetch(req).then(res => {
          if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || jaringan;
      })
    )
  );
});
