import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Auto-lock heartbeat: never answer from cache.
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname === "/api/ping",
      handler: new NetworkOnly(),
    },
    // Vehicle pages: always fresh when online, instant from cache when offline / slow.
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin && request.mode === "navigate" && url.pathname.startsWith("/v/"),
      handler: new NetworkFirst({
        cacheName: "vehicles",
        networkTimeoutSeconds: 4,
        plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
    // App shell pages (search, scan, add).
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin && request.mode === "navigate" && !url.pathname.startsWith("/api/") && url.pathname !== "/login",
      handler: new NetworkFirst({
        cacheName: "pages",
        networkTimeoutSeconds: 4,
        plugins: [new ExpirationPlugin({ maxEntries: 32 })],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

// Logout asks the worker to forget all cached customer data.
self.addEventListener("message", (event) => {
  if (event.data?.type === "VEHIQ_CLEAR") {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => !k.includes("precache")).map((k) => caches.delete(k))),
      ),
    );
  }
});

serwist.addEventListeners();
