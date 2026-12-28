/* Keeps Peckish on the phone, so it opens at once and works without internet.
   Every file of the app is stored under a short code for its content. When the list below changes, phones fetch only what is
   new, keep using the old version until all of it has arrived, and then offer to switch (see the end of app.js).
   pwa/build.mjs writes the list: run it after any change to the app's files. */
const FILES = {
  'app.js': 'ae4172ee62',
  'cookbook.js': 'ac6cbd4645',
  'data.js': 'be2aae51c9',
  'dish.js': '0ff12adf91',
  'fonts/geist-latin-ext.woff2': 'e97e0db858',
  'fonts/geist-latin.woff2': '3e202996e4',
  'icons/icon-192.png': '75222e13e9',
  'images/b-shakshuka.jpg': 'eafe02f984',
  'images/d-salmon-tray.jpg': '00af494fcf',
  'images/l-chicken-rice.jpg': '412adb47bc',
  'images/s-hummus.jpg': 'dba78c0e51',
  './': '25b6eae940',
  'keep.js': '21fe338914',
};

const HOME = self.registration.scope, CACHE = 'peckish ' + HOME;
const keyOf = path => HOME + (path === './' ? '' : path) + '?v=' + FILES[path];

async function keep(cache, path) {
  const res = await fetch(keyOf(path), { cache: 'reload', credentials: 'same-origin' }), type = res.headers.get('content-type') || '';
  /* Some hosts answer a missing file with a page. That must not be stored in the file's place. */
  if (!res.ok || (path !== './' && type.includes('text/html'))) throw new Error('Could not store ' + path + ' (' + res.status + ')');
  /* A redirected answer can't open a page later, so it is stored as a plain one. */
  await cache.put(keyOf(path), res.redirected ? new Response(await res.blob(), { headers: { 'content-type': type } }) : res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), have = new Set((await cache.keys()).map(r => r.url));
  const need = Object.keys(FILES).filter(p => !have.has(keyOf(p))), photo = p => p.startsWith('images/');
  await Promise.all(need.filter(p => !photo(p)).map(p => keep(cache, p)));
  /* One photo that fails must not hold back the app; it is stored the next time it is shown. */
  await Promise.allSettled(need.filter(photo).map(p => keep(cache, p)));
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), now = new Set(Object.keys(FILES).map(keyOf));
  await Promise.all((await cache.keys()).filter(r => !now.has(r.url)).map(r => cache.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'switch') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME)) return;
  let path = decodeURIComponent(url.slice(HOME.length)) || './';
  if (path === 'index.html') path = './';
  if (!Object.hasOwn(FILES, path)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(keyOf(path));
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && !res.redirected) await cache.put(keyOf(path), res.clone()).catch(() => {});
    return res;
  })());
});
