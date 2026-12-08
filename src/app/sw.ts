import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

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
    // Every screen is always loaded live. Without a connection the fallback page below
    // renders the same screen from the data saved on the phone. (Old cached copies of
    // pages are never shown: they can be out of date or point to files of an older version.)
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin && request.mode === "navigate" && !url.pathname.startsWith("/api/"),
      handler: new NetworkOnly({ networkTimeoutSeconds: 6 }),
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

// Page caches from earlier versions are no longer used.
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all(["pages", "vehicles"].map((name) => caches.delete(name))));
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
