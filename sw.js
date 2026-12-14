/* 바코드 피킹 대조 - 오프라인 서비스 워커 */
const CACHE_NAME = "barcode-picking-v2";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./html5-qrcode.min.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
];

// GitHub Pages가 max-age=600으로 응답하므로, 갱신할 때는 브라우저 HTTP 캐시를
// 그대로 쓰지 않고 서버에 재검증(no-cache)을 한 번 받아 최신 파일을 받아 둔다.
function fetchFresh(request) {
  return fetch(new Request(request, { cache: "no-cache" }));
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 화면 이동(navigation)은 캐시된 index.html로 즉시 열고, 뒤에서 최신본으로 갱신
  if (request.mode === "navigate") {
    event.respondWith(
      caches.match("./index.html").then(cached => {
        const network = fetchFresh(request)
          .then(response => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // 그 외 동일 출처 GET: 캐시 우선 + 백그라운드 갱신(stale-while-revalidate)
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetchFresh(request)
        .then(response => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
