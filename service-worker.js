const shellCache = "finance-yal-shell-v39";
const firebaseSdkFiles = [
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"
];
const shellFiles = [
  "./",
  "./index.html",
  "./styles.css",
  "./script.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./app-icon.svg",
  "./app-icon-192.png",
  "./app-icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(shellCache)
      .then(cache => cache.addAll(shellFiles))
      .then(async () => {
        const cache = await caches.open(shellCache);
        await Promise.all(firebaseSdkFiles.map(async url => {
          const response = await fetch(new Request(url, { mode: "no-cors" }));
          if (!response.ok && response.type !== "opaque") {
            throw new Error(`Could not cache Firebase SDK: ${url}`);
          }
          await cache.put(url, response);
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(
        names
          .filter(name => name.startsWith("finance-yal-shell-") && name !== shellCache)
          .map(name => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  if (firebaseSdkFiles.includes(request.url)) {
    event.respondWith(
      caches.open(shellCache).then(async cache => {
        const cached = await cache.match(request.url);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok || response.type === "opaque") {
          await cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(shellCache).then(async cache => {
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw error;
      }
    })
  );
});
