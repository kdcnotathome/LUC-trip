// 旅行手帳 V1.1
const APP = 'trip-app-V1.1-google-room-cat-7-auth-refresh';   // 內部快取識別碼，顯示版本仍為 V1.1
const LIBS = 'trip-libs';      // 字型、雲端程式、QR 產生器

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', './index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'].map(u=>new Request(u,{cache:'reload'})))).catch(() => {}));
  // 快取登入所需的 SDK，讓已登入過的使用者在離線時有機會恢復本機資料。
  e.waitUntil(caches.open(LIBS).then(c=>Promise.allSettled(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(async f=>{const u='https://www.gstatic.com/firebasejs/10.12.2/'+f;if(!(await c.match(u))){const r=await fetch(u);if(r.ok)await c.put(u,r)}}))).catch(()=>{}));
  self.skipWaiting();
});

// 只保留需要的快取，舊的離線地圖會在這裡被清掉
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (![APP, LIBS].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const LIB_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (LIB_HOSTS.includes(url.hostname)) return e.respondWith(cacheFirst(req, LIBS));
  if (url.origin === location.origin) return e.respondWith(shell(e));
  // 其他（Google 地圖、天氣、雲端同步）直接走網路
});

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === 'opaque') c.put(req, r.clone());
    return r;
  } catch (err) {
    return new Response('', { status: 504 });
  }
}

async function shell(e) {
  const c = await caches.open(APP);
  const hit = await c.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request,{cache:'no-cache'}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
  if (e.request.mode === 'navigate' || new URL(e.request.url).pathname.endsWith('/index.html')) {
    return (await net) || hit || (await c.match('./index.html')) || new Response('目前離線', {status:503});
  }
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || new Response('目前離線，請先連網打開一次', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}