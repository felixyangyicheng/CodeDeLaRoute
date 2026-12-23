/* Manifest version: Z+sMUQlG */
// Service worker for Code de la Route PWA (published)
// Précache le manifest généré par le build (service-worker-assets.js) et sert en cache-first.
// Tous les chemins sont RELATIFS au scope du SW → fonctionne en base « / » (Cloudflare)
// comme en base « /CodeDeLaRoute/ » (GitHub Pages) — l'ancienne version comparait des
// chemins absolus ('/','/_framework/') qui ne matchaient jamais sur GH Pages :
// l'app n'était pas mise en cache et l'offline était cassé.

importScripts('./service-worker-assets.js');

const CACHE_NAME = 'cdlr-v2';
const MEDIA_CACHE = 'cdlr-v2-media';
const SCOPE = new URL('./', self.location).pathname;
const INDEX_URL = new URL('./', self.location).href;

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => precache(cache))
            .then(() => self.skipWaiting())
    );
});

async function precache(cache) {
    const assets = (self.assetsManifest && self.assetsManifest.assets) || [];
    const urls = assets
        .map(a => a.url)
        .filter(u => !/\.(pdb|map)$/.test(u))          // symboles debug : inutiles en prod
        .map(u => new URL(u, self.location).href);      // absolutise (compatible sous-chemin)
    await cache.add(INDEX_URL);
    // addAll par lots : un seul échec ne doit pas annuler tout l'install, et ça évite
    // une transaction IndexedDB géante (278 fichiers).
    for (let i = 0; i < urls.length; i += 50) {
        await cache.addAll(urls.slice(i, i + 50));
    }
}

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME && k !== MEDIA_CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

const inScope = url => url.origin === self.location.origin && url.pathname.startsWith(SCOPE);

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Navigation SPA : réseau d'abord (le déploiement est vite détecté), repli index precaché.
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req).then(res => {
                if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(INDEX_URL, copy)); }
                return res;
            }).catch(() => caches.match(INDEX_URL))
        );
        return;
    }

    // Ressources statiques internes : cache-first (fichiers empreints = immuables ;
    // data/*.json non empreints sont réactualisés à chaque install via precache()).
    if (inScope(url)) {
        event.respondWith(
            caches.match(req).then(cached => cached || fetch(req).then(res => {
                if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
                return res;
            }))
        );
        return;
    }

    // Images/panneaux externes (Wikimedia, Unsplash) et polices : stale-while-revalidate
    // → instantané et disponible hors-ligne, révalidé en arrière-plan.
    if (url.protocol === 'https:' && (req.destination === 'image' || req.destination === 'font' || /\.(png|jpe?g|svg|webp|woff2?)$/.test(url.pathname))) {
        event.respondWith(staleWhileRevalidate(req));
        return;
    }

    // Tout le reste (CSS de polices, APIs externes…) : passage réseau sans cache.
});

async function staleWhileRevalidate(req) {
    const cache = await caches.open(MEDIA_CACHE);
    const cached = await cache.match(req);
    const revalidation = fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
    }).catch(() => null);
    if (cached) return cached;
    const fresh = await revalidation;
    return fresh || Response.error();
}
