/* Keeps Peckish on the phone, so it opens at once and works without internet.
   Every file of the app is stored under a short code for its content. When the list below changes, phones fetch only what is
   new, keep using the old version until all of it has arrived, and then offer to switch (see the end of app.js).
   pwa/build.mjs writes the list: run it after any change to the app's files. */
const FILES = {
  'ai.js': '505cae6790',
  'app.js': 'aac9c8cf8f',
  'cookbook.js': 'ac6cbd4645',
  'data.js': 'be2aae51c9',
  'dish.js': '0ff12adf91',
  'fonts/geist-latin-ext.woff2': 'e97e0db858',
  'fonts/geist-latin.woff2': '3e202996e4',
  'food/apple.webp': '0b5c2df378',
  'food/avocado.webp': '3c7c44d224',
  'food/balls.webp': 'e870c1b782',
  'food/banana.webp': '0cfcede2fe',
  'food/beans.webp': 'b969c1bee6',
  'food/blueberries.webp': '82a49147ff',
  'food/bread.webp': '8aa00e649a',
  'food/broccoli.webp': '34f539861b',
  'food/burger.webp': '2a75e9e07e',
  'food/burrito.webp': '33fe0c3fa1',
  'food/butter.webp': '6c197606f1',
  'food/cake.webp': 'a961f5d58f',
  'food/carrot.webp': '3e6cb8ed93',
  'food/cheese.webp': '4755df73fd',
  'food/cherries.webp': '9b130783af',
  'food/chestnut.webp': '9f344c3ee9',
  'food/chicken.webp': '765ffaf826',
  'food/chilli.webp': 'a297027351',
  'food/chocolate.webp': '22cf1b3ed0',
  'food/coconut.webp': '9a0b669857',
  'food/coffee.webp': 'ba4fe7a75c',
  'food/cookie.webp': '083a4ad19d',
  'food/corn.webp': 'edfd8f999c',
  'food/croissant.webp': '848cab5497',
  'food/cucumber.webp': '505a9d36b3',
  'food/cup.webp': '72299039dc',
  'food/cupcake.webp': 'efd915c8cd',
  'food/curry.webp': '8b01009a8c',
  'food/custard.webp': '7cedaec0f4',
  'food/dumpling.webp': '37be4351f6',
  'food/egg.webp': '37f610c727',
  'food/eggplant.webp': '153bd6d734',
  'food/fish.webp': 'fe13c6082d',
  'food/flatbread.webp': 'a782ea15d7',
  'food/fries.webp': '09093ef74a',
  'food/garlic.webp': 'a5bbba7a29',
  'food/honey.webp': '176acf3853',
  'food/icecream.webp': '0265b1a3a1',
  'food/jar.webp': 'ed259f63bd',
  'food/kiwi.webp': 'b6437d38d9',
  'food/leaves.webp': 'cdf2139aa6',
  'food/lemon.webp': '8c86eb6d98',
  'food/mango.webp': '3d7a3de901',
  'food/milk.webp': 'fb31a134c2',
  'food/mushroom.webp': '9c48a0a5ce',
  'food/noodles.webp': 'f7f2c52a21',
  'food/olive.webp': 'f4154cb2b2',
  'food/onion.webp': '1ca6e32456',
  'food/orange.webp': 'a53ab74a3a',
  'food/pan.webp': 'e1b5bb610b',
  'food/pancakes.webp': 'd40979c640',
  'food/pasta.webp': 'ef99469493',
  'food/peach.webp': '4f8106cd77',
  'food/peanuts.webp': '7d63479156',
  'food/peas.webp': '18d9304cbc',
  'food/pepper.webp': '6e3cdef560',
  'food/pineapple.webp': '3993f5fb66',
  'food/pizza.webp': '36eafa6638',
  'food/popcorn.webp': '170651a7be',
  'food/pot.webp': '93ad8cea06',
  'food/potato.webp': 'f22ab901b3',
  'food/pretzel.webp': '1520e7c3d0',
  'food/rice.webp': '118c2ab1ac',
  'food/ricecake.webp': 'e6f28fdf8f',
  'food/salad.webp': '0a93dba521',
  'food/sandwich.webp': 'da4def71db',
  'food/shrimp.webp': '13147e95e9',
  'food/steak.webp': '50256befe7',
  'food/strawberry.webp': '1c14846488',
  'food/sushi.webp': 'c914661c62',
  'food/sweetpotato.webp': '8ac2f807e6',
  'food/taco.webp': '477fabaa7f',
  'food/tea.webp': '30bb975e63',
  'food/tomato.webp': '58361c8009',
  'food/waffle.webp': '66c0a61efe',
  'food/watermelon.webp': '6fd5dce477',
  'food/wheat.webp': '8e5317aa78',
  'globe.js': '90d011c485',
  'icons/icon-192.png': '75222e13e9',
  'images/b-shakshuka.jpg': 'eafe02f984',
  'images/d-salmon-tray.jpg': '00af494fcf',
  'images/l-chicken-rice.jpg': '412adb47bc',
  'images/s-hummus.jpg': 'dba78c0e51',
  './': '9aa192f961',
  'keep.js': '21fe338914',
  'meals.js': '16939b24ff',
  'plan.js': '3d0c9095b1',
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
  const need = Object.keys(FILES).filter(p => !have.has(keyOf(p))), photo = p => /^(images|food)\//.test(p);
  await Promise.all(need.filter(p => !photo(p)).map(p => keep(cache, p)));
  /* One picture that fails must not hold back the app; it is stored the next time it is shown. */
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
