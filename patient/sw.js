// myBHW service worker: makes the portal installable and shows an offline
// page when there is no connection. It deliberately caches nothing that can
// hold patient information: no API responses, no portal pages, no scripts.
// Only the static offline page and its icon are kept on the device.
const CACHE = "mybhw-offline-v1";
const OFFLINE_URL = "/patient/offline.html";
const OFFLINE_ASSETS = [OFFLINE_URL, "/patient/assets/app-icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(OFFLINE_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("mybhw-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Only page navigations inside the portal are handled. Everything else,
  // including /api/ and /.netlify/ calls, goes straight to the network.
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/patient/")) return;
  event.respondWith(
    fetch(request).catch(() => caches.match(OFFLINE_URL).then((page) => page || Response.error())),
  );
});
