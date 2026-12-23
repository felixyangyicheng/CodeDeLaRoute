// Service worker for Code de la Route PWA (development)
// En dev : pas de précache (le Gateway sert des fichiers changeants, le cache gênerait
// le hot-reload) — simple passe-plat réseau avec repli hors-ligne sur l'index.
// Tous les chemins sont relatifs au scope → compatible base « / » et sous-chemin.

const SCOPE = new URL('./', self.location).pathname;
const INDEX_URL = new URL('./', self.location).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;

    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req).catch(() =>
                caches.match(INDEX_URL).then(hit => hit || fetch(req)))
        );
    }
    // Le reste : réseau direct (pas de cache en dev).
});
