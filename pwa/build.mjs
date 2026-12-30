// Writes the list of the app's files into draft/sw.js, each with a short code for its content. Phones use it to store the app
// for offline use and to notice a new version, so run this after any change in draft/ and before putting the app online.
// Usage: node pwa/build.mjs            write the list
//        node pwa/build.mjs --check    only say whether the list is up to date (exit code 1 when it is not)
//        node pwa/build.mjs <folder>   the same for a copy of the app somewhere else
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

const other = process.argv.slice(2).find(a => !a.startsWith('--'));
const app = other ? path.resolve(other) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'draft'), swFile = path.join(app, 'sw.js');
/* Not needed offline: the worker itself, what only the phone's system asks for, licences, what runs on the server, and the page to
   manage the meals. The photos of the meals are kept once they have been shown (see sw.js). */
const skip = f => f === 'sw.js' || f === 'manifest.webmanifest' || (f.startsWith('icons/') && f !== 'icons/icon-192.png') || f.startsWith('screenshots/') || f.endsWith('.txt') || f.startsWith('photos/') || f.startsWith('manage/') || f.startsWith('api/') || f.startsWith('node_modules/') || /^(package(-lock)?|vercel)\.json$/.test(f) || path.basename(f).startsWith('.');
const files = fs.readdirSync(app, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => path.relative(app, path.join(d.parentPath || d.path, d.name)).split(path.sep).join('/')).filter(f => !skip(f)).sort();
const code = f => createHash('sha256').update(fs.readFileSync(path.join(app, f))).digest('hex').slice(0, 10);
const list = 'const FILES = {\n' + files.map(f => "  '" + (f === 'index.html' ? './' : f) + "': '" + code(f) + "',\n").join('') + '};';

const old = fs.readFileSync(swFile, 'utf8'), next = old.replace(/const FILES = \{[^}]*\};/, list);
if (!next.includes(list)) { console.error('✗ No file list found in sw.js'); process.exit(1); }
if (process.argv.includes('--check')) {
  if (old !== next) { console.error('✗ The list in sw.js is out of date. Run: node pwa/build.mjs'); process.exit(1); }
  console.log('The list in sw.js is up to date.');
} else {
  if (old !== next) fs.writeFileSync(swFile, next);
  const kb = files.reduce((a, f) => a + fs.statSync(path.join(app, f)).size, 0) / 1024;
  console.log((old === next ? 'Already up to date: ' : 'Wrote sw.js: ') + files.length + ' files, ' + Math.round(kb) + ' KB kept on the phone');
}
