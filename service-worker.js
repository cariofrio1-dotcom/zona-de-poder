"use strict";

const CACHE_NAME = "zona-de-poder-v19";
const APP_FILES = [
  "./", "./index.html", "./calculadoradecalorias.html", "./pagina2.html", "./MACROS.html",
  "./interfazdeaplicacion.html", "./offline.html", "./manifest.webmanifest", "./icon.svg",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./pwa.js",
  "./assets/css/premium.css", "./assets/css/macros.css", "./assets/js/ui.js",
  "./assets/js/exercise-media.js", "./assets/images/exercise-default.svg",
  "./assets/js/camino-del-poder.js", "./assets/css/camino-del-poder.css",
  "./assets/js/nutrition-engine.js", "./assets/js/nutrition-storage.js", "./assets/data/ejercicios-eresfitness.js",
  "./assets/img/nutribalance-hero.jpg", "./assets/img/nutribalance-hero.webp", "./assets/images/hero-poster.webp",
  "./David_laid_desktop-1600.jpg", "./David_laid_desktop-1600.webp",
  "./David_laid_desktop-900.jpg", "./David_laid_desktop-900.webp"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("zona-de-poder-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") await cache.put(request, response.clone());
    return response;
  } catch {
    return new Response("Recurso no disponible sin conexión.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const update = fetch(request).then(response => {
    if (response.ok && response.type === "basic") cache.put(request, response.clone());
    return response;
  }).catch(() => cached || new Response("Contenido no disponible sin conexión.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }));
  return cached || update;
}
self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("range") || /\.(mp4|m4v|webm|ogv|ogg|mov)$/i.test(url.pathname)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => (await caches.match(request, { ignoreSearch: true })) || (await caches.match(new URL("./offline.html", self.registration.scope)))));
    return;
  }
  const staticAsset = /\.(css|js|svg|png|jpe?g|webp|woff2?)$/i.test(url.pathname);
  event.respondWith(staticAsset ? cacheFirst(request) : staleWhileRevalidate(request));
});
