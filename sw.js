/* YKS Tracker - Service Worker (offline destek) */
const CACHE = "yks-tracker-v17";

const PRECACHE = [
  "./",
  "./index.html",
  "./app.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/app.js",
  "./pano/index.html",
  "./pano/css/styles.css",
  "./pano/js/sound.js",
  "./pano/js/store.js",
  "./pano/js/ui.js",
  "./pano/js/theme.js",
  "./pano/js/editor.js",
  "./pano/js/today.js",
  "./pano/js/pano.js",
  "./pano/js/history.js",
  "./pano/js/settings.js",
  "./pano/js/app.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/charts.js",
  "./js/quests.js",
  "./js/curriculumData.js",
  "./js/curriculum.js",
  "./js/resources.js",
  "./js/league.js",
  "./js/settings.js",
  "./js/schedule.js",
  "./js/pomodoro.js",
  "./js/questions.js",
  "./js/exams.js",
  "./js/notes.js",
  "./js/dashboard.js",
  "./assets/icon.svg",
  "./assets/bg-playful.svg",
  "./assets/ydlogo.png",
  "./assets/fonts/SuperMelonHunter.otf",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter((k) => k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // Güncelleme ise (eski cache vardı) açık sayfaları zorla yenile
    if (old.length) {
      try {
        const clients = await self.clients.matchAll({ type: "window" });
        clients.forEach((c) => { try { c.navigate(c.url); } catch (e) {} });
      } catch (e) {}
    }
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API isteklerini önbelleğe alma
  if (url.pathname.startsWith("/api/")) return;

  // Navigasyon istekleri: önce ağ, olmazsa önbellek
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./app.html").then((x) => x || caches.match("./index.html"))))
    );
    return;
  }

  // Diğer istekler: önce ağ (güncel kod), olmazsa önbellek (offline)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
