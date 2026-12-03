const CACHE_NAME = "spendwise-offline-v3";
const SHELL_ROUTES = [
  "/",
  "/login",
  "/register",
  "/dashboard",
  "/transactions",
  "/wallets",
  "/budgets",
  "/goals",
  "/recurring",
  "/family",
  "/analytics",
  "/settings",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ROUTES))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigations and Next.js RSC payloads so new deployments
  // never serve stale HTML referencing deleted JS chunks.
  const isNavigation = request.mode === "navigate";
  const isRsc = url.searchParams.has("_rsc") || url.pathname.endsWith(".txt");

  if (isNavigation || isRsc) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match(request, { ignoreSearch: true })) ||
            (isNavigation ? await caches.match("/dashboard") : null) ||
            (isNavigation ? await caches.match("/") : null);
          return cached || Response.error();
        })
    );
    return;
  }

  // Cache-first for immutable hashed assets (_next/static, icons, manifest)
  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      try {
        const res = await fetch(request);
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return res;
      } catch {
        return (
          (await caches.match(request, { ignoreSearch: true })) ||
          Response.error()
        );
      }
    })
  );
});
