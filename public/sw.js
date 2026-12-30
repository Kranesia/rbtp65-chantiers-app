// Service worker : l'application s'ouvre même sans réseau (chantier en zone blanche).
// Pages : réseau d'abord, sinon la version en cache. Fichiers de l'application : cache d'abord.
// Les appels à Supabase (autre domaine) ne passent pas par ici : la file d'attente de l'application s'en charge.
const CACHE = 'rbtp65-v4';
const BASE = new URL('./', self.location).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, BASE + 'manifest.webmanifest'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Pages annexes (tuto, confidentialité) et vidéo : directement par le réseau, sans prendre la place de l'application en cache.
  if (/\.(html|mp4)$/.test(url.pathname) && !url.pathname.endsWith('/index.html')) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(BASE, copie)); return r; })
        .catch(() => caches.match(BASE))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((trouve) => trouve || fetch(req).then((r) => {
      if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(req, copie)); }
      return r;
    }))
  );
});

// Rappels de 16 h 30 (Web Push envoyé par la fonction Supabase « rappel »).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Chantiers RBTP65', {
    body: d.body || 'Pense à saisir les heures du jour.',
    icon: BASE + 'icon-192.png', badge: BASE + 'icon-192.png', data: { url: d.url ? new URL(d.url, self.location.origin + BASE).href : BASE },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((liste) => {
    const url = (e.notification.data && e.notification.data.url) || BASE;
    for (const c of liste) if ('focus' in c) return c.focus().then((w) => (url !== BASE && w && 'navigate' in w ? w.navigate(url) : w));
    return self.clients.openWindow(url);
  }));
});
