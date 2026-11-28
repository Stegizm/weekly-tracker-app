/* =========================================================
   sw.js — KENDİNİ İMHA EDEN service worker
   Eski sürümlerden kalan önbellekleri siler, kendini kaldırır
   ve açık sayfaları tazelemek için yeniler. Sonra SW kalmaz.
   ========================================================= */
self.addEventListener("install", () => { self.skipWaiting(); });

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    try {
      const clients = await self.clients.matchAll({ type: "window" });
      clients.forEach((c) => { try { c.navigate(c.url); } catch (e) {} });
    } catch (e) {}
  })());
});
