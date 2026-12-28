// Draws the app's icons with the app's own dish renderer (draft/dish.js), so they always match the dishes inside, and takes
// the pictures Android shows when it asks to install. Run it again when the look of the dish or of the main screens changes.
// Usage: node pwa/art.mjs   (needs Playwright with Chromium)
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'draft'), out = path.join(app, 'icons');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
await page.setContent('<body></body>');
/* The renderer keeps its drawing function to itself; the icon needs it, to place three splashes by hand. */
await page.addScriptTag({ content: fs.readFileSync(path.join(app, 'dish.js'), 'utf8').replace('return { PALS, palette', 'return { S, drawDish, PALS, palette') });

const files = await page.evaluate(() => {
  /* Three meals in Petri blue, joined like in the app and clear of the rim. */
  const meals = [
    { id: 'a', deg: -114, far: 0.45, R: 0.4, m: { p: 38, f: 16, c: 48, b: 9 } },
    { id: 'b', deg: 5, far: 0.5, R: 0.345, m: { p: 26, f: 20, c: 40, b: 8 } },
    { id: 'c', deg: 123, far: 0.46, R: 0.385, m: { p: 34, f: 12, c: 62, b: 7 } },
  ];
  const cols = meals.map(({ id, deg, far, R, m }) => ({ id, x: far * Math.cos(deg * Math.PI / 180), y: far * Math.sin(deg * Math.PI / 180), R, m }));
  const dish = document.createElement('canvas'); dish.style.cssText = 'width:512px;height:512px'; document.body.appendChild(dish);
  Dish.S.pal = 'Petri blue';
  Dish.drawDish(dish, { seed: 7, meals: meals.map(x => ({ id: x.id, ...x.m })) }, cols, 1);
  /* The dish fills 91% of its canvas. Fade its soft shadow out before the canvas ends, so no edge shows. */
  const d = dish.getContext('2d'), n = dish.width, fade = d.createRadialGradient(n / 2, n / 2, n * 0.457, n / 2, n / 2, n * 0.499);
  fade.addColorStop(0, '#000'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  d.globalCompositeOperation = 'destination-in'; d.fillStyle = fade; d.fillRect(0, 0, n, n);

  const sheet = (size, bg, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (bg) { x.fillStyle = bg; x.fillRect(0, 0, size, size); } draw(x, size); return c.toDataURL('image/png').split(',')[1]; };
  const icon = (size, share, bg) => sheet(size, bg, (x, s) => { const w = s * share / 0.91; x.drawImage(dish, (s - w) / 2, (s - w) / 2, w, w); });
  /* Shortcuts reuse the tab bar's line drawings. */
  const line = paths => sheet(96, '#ffffff', (x, s) => { x.translate(s * 0.23, s * 0.23); x.scale(s * 0.54 / 24, s * 0.54 / 24); x.lineWidth = 1.8; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#121212'; paths.forEach(p => x.stroke(new Path2D(p))); });
  return {
    'icon-192.png': icon(192, 0.96), 'icon-512.png': icon(512, 0.96),
    'maskable-192.png': icon(192, 0.78, '#ffffff'), 'maskable-512.png': icon(512, 0.78, '#ffffff'),
    'apple-touch-icon.png': icon(180, 0.86, '#ffffff'),
    'shortcut-log.png': line(['M12 5v14M5 12h14']),
    'shortcut-calendar.png': line(['M7 5.5h10a3 3 0 0 1 3 3V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8.5a3 3 0 0 1 3-3z', 'M4 10h16M8.5 3.5v4M15.5 3.5v4']),
    'shortcut-recipes.png': line(['M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16z', 'M5 16a3.5 3.5 0 0 1 3.5-3.5H19M9.5 8.5h5']),
  };
});
const write = (dir, name, data) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), data); console.log(name, Math.round(data.length / 1024) + ' KB'); };
for (const [name, b64] of Object.entries(files)) write(out, name, Buffer.from(b64, 'base64'));

/* Three screens with the sample family, always on the same day and with the same dishes. */
const types = { html: 'text/html', js: 'text/javascript', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(app, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!f.startsWith(app) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => server.listen(0, r));
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await phone.addInitScript(() => { let n = 11; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; });
await phone.clock.setFixedTime(new Date(2026, 11, 28, 15, 0)); await phone.goto('http://localhost:' + server.address().port + '/'); await phone.evaluate(() => document.fonts.ready);
const shot = async name => { await phone.waitForTimeout(900); write(path.join(app, 'screenshots'), name, await phone.screenshot({ type: 'jpeg', quality: 86 })); };
await shot('day.jpg');
await phone.tap('[data-tab=cal]'); await shot('calendar.jpg');
await phone.tap('[data-tab=book]'); await phone.tap('[data-recipe=b-shakshuka]'); await shot('recipe.jpg');
await browser.close(); server.close();
