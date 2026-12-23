/* CyborgShadow Director PWA Service Worker
 * - Cache-first for app shell (index.html, styles.css, app.js, manifest.json) and /admin/thumbs/*
 * - Network-first with cache fallback for /admin/api/views/* and /admin/api/devlogs/*
 * - Pass-through for POST/commands and auth routes
 */

const SHELL_CACHE = "cs-dir-shell-v31";
const THUMBS_CACHE = "cs-dir-thumbs-v31";
const VIEWS_CACHE = "cs-dir-views-v31";

const SHELL_URLS = [
  "/admin/",
  "/admin/index.html",
  "/admin/styles.css",
  "/admin/app.js",
  "/admin/canon.js",
  "/admin/canon.css",
  "/admin/canon-timelines.js",
  "/admin/canon-timelines.css",
  "/admin/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL_URLS.map((u) =>
            cache.add(new Request(u, { credentials: "same-origin" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const valid = new Set([SHELL_CACHE, THUMBS_CACHE, VIEWS_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => !valid.has(k)).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isShellAsset(pathname) {
  return (
    pathname === "/admin" ||
    pathname === "/admin/" ||
    pathname === "/admin/index.html" ||
    pathname === "/admin/styles.css" ||
    pathname === "/admin/app.js" ||
    pathname.startsWith("/admin/canon") ||
    pathname === "/admin/manifest.json"
  );
}

function isThumbAsset(pathname) {
  return (
    pathname.startsWith("/admin/thumbs/") || pathname.startsWith("/admin/img/")
  );
}

function isApiViewOrDevlog(pathname) {
  return (
    pathname.startsWith("/admin/api/views/") ||
    pathname.startsWith("/admin/api/devlogs/") ||
    pathname.startsWith("/admin/api/prds/") ||
    pathname.startsWith("/admin/api/games/")
  );
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const urlKey = new URL(request.url).pathname;
  const cached = (await cache.match(request)) || (await cache.match(urlKey));
  if (cached) {
    return cached;
  }
  const networkRes = await fetch(request);
  if (networkRes && networkRes.status === 200) {
    await cache.put(urlKey, networkRes.clone());
  }
  return networkRes;
}

async function networkFirstView(request) {
  const cache = await caches.open(VIEWS_CACHE);
  const url = new URL(request.url);
  const cacheKey = `${url.origin}${url.pathname}`;

  try {
    const networkRes = await fetch(request);
    if (networkRes.status === 200) {
      await cache.put(cacheKey, networkRes.clone());
      return networkRes;
    }
    if (networkRes.status === 304) {
      return networkRes;
    }
    if (networkRes.status === 401 || networkRes.status === 403) {
      return networkRes;
    }
    const fallback = await cache.match(cacheKey);
    return fallback || networkRes;
  } catch {
    const fallback = await cache.match(cacheKey);
    if (fallback) {
      return fallback;
    }
    return new Response(
      JSON.stringify({ error: "Offline and no cached view available." }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

async function networkFirstShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const urlKey = new URL(request.url).pathname;
  try {
    const networkRes = await fetch(request);
    if (networkRes && networkRes.status === 200) {
      await cache.put(urlKey, networkRes.clone());
    }
    return networkRes;
  } catch {
    const cached = (await cache.match(request)) || (await cache.match(urlKey));
    return cached || new Response("Offline", { status: 503 });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  // Never intercept Range requests or MP4 media (breaks Android/iOS HTML5 video playback)
  if (request.headers.has("range") || request.destination === "video" || request.destination === "audio") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (!url.pathname.startsWith("/admin")) {
    return;
  }
  if (
    url.pathname.endsWith(".mp4") ||
    url.pathname.endsWith(".webm") ||
    url.pathname.endsWith(".mp3") ||
    url.pathname.endsWith(".wav") ||
    url.pathname === "/admin/login" ||
    url.pathname === "/admin/callback" ||
    url.pathname === "/admin/logout" ||
    url.pathname === "/admin/api/commands"
  ) {
    return;
  }

  if (isApiViewOrDevlog(url.pathname)) {
    event.respondWith(networkFirstView(request));
    return;
  }

  if (isThumbAsset(url.pathname)) {
    event.respondWith(cacheFirst(request, THUMBS_CACHE));
    return;
  }

  if (isShellAsset(url.pathname)) {
    event.respondWith(networkFirstShell(request));
  }
});
