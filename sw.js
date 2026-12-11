/* Outfit Log 서비스 워커: 앱 파일을 기기에 담아 두어 인터넷이 없어도 열리게 함.
   앱 파일을 고쳐 올릴 때는 VERSION 을 바꿔야 휴대폰에도 새 파일이 반영됨.
   (기록·사진은 이 파일과 상관없이 브라우저 저장소에 있음) */
const VERSION = "outfit-log-2026-12-11b";
const FILES = [
  "./",
  "./outfit-log.html",
  "./css/outfit-log.css",
  "./js/core.js",
  "./js/store.js",
  "./js/closet.js",
  "./js/log.js",
  "./js/stats.js",
  "./js/shop.js",
  "./js/home.js",
  "./js/app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// 같은 주소의 앱 파일: 먼저 인터넷에서 받아 보고, 안 되면 담아 둔 파일. 다른 사이트(상품 정보 등)는 건드리지 않음
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        if (r.ok) caches.open(VERSION).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});