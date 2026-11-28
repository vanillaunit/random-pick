// 서비스 워커: 모든 요청을 네트워크 우선으로 받고, 캐시는 오프라인 대비용으로만 쓴다 (ADR-002).
// 새 버전 반영에 이 파일의 버전 올리기는 필요 없다. 앱 파일 목록이 바뀌면 FILES만 고친다.

const CACHE = 'random-pick';
const NETWORK_TIMEOUT_MS = 3000;
const FILES = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/pick.js',
  './js/list.js',
  './js/store.js',
  './js/capsule.js',
  './js/sound.js',
  './js/version.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // 첫 방문 직후에도 오프라인으로 되게 앱 파일 전체를 미리 받는다. HTTP 캐시는 건너뛴다.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(event));
});

async function networkFirst(event) {
  const { request } = event;
  const isPage = request.mode === 'navigate';
  const url = new URL(request.url);
  if (isPage) url.search = '';
  const key = url.href;

  const cache = await caches.open(CACHE);
  const cached = isPage
    ? cache.match(key).then((r) => r || cache.match(new URL('./', self.registration.scope).href))
    : cache.match(key);

  // GitHub Pages의 10분 HTTP 캐시를 건너뛰고 서버에 다시 확인한다(바뀐 게 없으면 304로 가볍게 끝남).
  const network = fetch(key, { cache: 'no-cache', credentials: 'same-origin' }).then(async (res) => {
    if (!res.ok) return res;
    const clean = await rebuild(res);
    event.waitUntil(cache.put(key, clean.clone()));
    return clean;
  });

  // 네트워크가 느리면(신호 약함) 3초 뒤 캐시로 넘어간다. 캐시에 없으면 네트워크를 계속 기다린다.
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS)).then(
    async () => (await cached) || network,
  );

  try {
    return await Promise.race([network, slow]);
  } catch {
    return (await cached) || Response.error();
  }
}

// 응답을 새로 만들어 넘긴다. 두 가지 때문이다.
// - Pages의 max-age=600을 no-cache로 바꾼다. 그대로 두면 탭이 JS·CSS를 메모리에 10분 들고 있어,
//   같은 탭 새로고침이 서비스 워커를 거치지 않고 옛 파일을 쓴다(새 탭에서만 새 버전이 보임).
// - iOS 사파리는 리다이렉트를 거친 응답을 페이지 응답으로 쓰면 오류를 낸다. 새로 만들면 그 표시가 빠진다.
async function rebuild(res) {
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'no-cache');
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}
