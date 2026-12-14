/*
 * sw.js: offline support. Every file the page needs is saved on the first
 * visit, then served from the saved copy (so it opens with no signal). Bump
 * VERSION whenever any file changes, so visitors pick up the new files;
 * check-sw.py checks that every local file the page uses is in FILES.
 */
const VERSION = "4x4-systems-2026-12-14-2";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "favicon.ico",
  "favicon-96x96.png",
  "favicon-192x192.png",
  "apple-touch-icon.png",
  "css/style.css",
  "logo.jpg",
  "js/data.js",
  "js/calc.js",
  "js/vendor/three.min.js",
  "js/shapes3d.js",
  "js/view3d.js",
  "js/diagram3d.js",
  "js/diffdemo.js",
  "js/app.js",
  "js/circuit.js",
  "js/install.js",
  "fonts/inter-latin-var.woff2",
  "fonts/sora-latin-var.woff2",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Saved copy first, then the network. Only this site's own files are handled (the ?query and #hash are ignored).
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => (req.mode === "navigate" ? caches.match("index.html") : Response.error()))
    )
  );
});
