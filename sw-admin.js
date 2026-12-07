/* =========================================================
   LGMA Admin — Service worker (appli installable)
   Toujours la version en ligne en priorité ; la copie locale
   ne sert que si tu n'as plus de connexion.
   ========================================================= */
const CACHE = "lgma-admin-v2";
const SHELL = ["admin.html", "admin.css", "admin.js", "icons.js", "data.js", "logo.js", "firebase-config.js", "admin-icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;           // Firebase, polices… : on ne touche pas
  const file = url.pathname.split("/").pop() || "index.html";
  if (!SHELL.includes(file) && !file.startsWith("admin")) return;                    // le site public n'est pas concerné
  e.respondWith(
    fetch(new Request(e.request, { cache: "no-cache" }))   // toujours la dernière version publiée
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request))
  );
});
