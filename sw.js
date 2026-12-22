// Islam : service worker. Hors ligne + notifications push (rappels et quiz).
const CACHE = "islam-v4";
const SHELL = ["./", "index.html", "manifest.webmanifest", "config.js", "rappels.json", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Réseau d'abord pour avoir les mises à jour, cache si hors ligne
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); return r; })
      .catch(() => caches.match(req).then((r) => r || caches.match("index.html"))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then((hit) => { const net = fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); return r; }).catch(() => hit); return hit || net; }));
  }
});

// ---------- Notifications push ----------
async function textFor(d) {
  if (d.t === "test") return { title: "Notifications activées ✓", body: "Tu recevras un rappel toutes les 3 h (10h, 13h, 16h, 19h) et 1 quiz par jour." };
  let r = null;
  try { const res = (await caches.match("rappels.json")) || (await fetch("rappels.json")); r = (await res.json())[d.i]; } catch (_) {}
  const titre = r ? r.t : "Rappel de l'heure", court = r ? r.b : "Touche pour lire le rappel.";
  if (+d.q) return { title: "🧠 Quiz de 6 questions disponible 2 h", body: "Rappel de l'heure : " + titre + ". " + court };
  return { title: titre, body: court };
}
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil((async () => {
    const x = await textFor(d);
    await self.registration.showNotification(x.title, {
      body: x.body, lang: "fr", icon: "icons/icon-192.png", badge: "icons/icon-192.png",
      tag: d.t === "test" ? "islam-test" : "islam-rappel", renotify: true, data: d,
    });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = new URL("./", self.registration.scope);
  if (d.t === "r") { url.searchParams.set("i", d.i); url.searchParams.set("q", +d.q ? 1 : 0); url.searchParams.set("at", d.at); }
  url.hash = "#accueil";
  e.waitUntil((async () => {
    const list = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) {
        c.postMessage({ type: "push-open", d });          // d'abord le message, puis la mise au premier plan
        try { await c.focus(); } catch (_) {}
        return;
      }
    }
    await clients.openWindow(url.href);
  })());
});
