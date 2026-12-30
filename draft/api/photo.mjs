/* The photos a family made for its meals, and the free photo maker.

   GET  ?id=…&v=…      a photo, &s=1 for the small one. Each one has its own code v, so it never changes and can be kept for good.
   PUT  { id, v, big, small }, only with the family code: stores a photo, both sizes as base64.
   POST { prompt, seed }, only with the family code: makes a new picture and gives it back. The page cuts it to the rim of the plate.

   The photo maker is FLUX.2 [klein] 4B by Black Forest Labs, an open model (Apache 2.0). It runs on Cloudflare Workers AI, whose free
   plan includes about 95 pictures of this size every day. When they are used up it says no, and starts again at midnight UTC.
   Settings of the project on Vercel: CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. The photos that come with the app were made
   with the same model on an ordinary computer (photos/). */
import { get, put } from '@vercel/blob';
import { missing, say, sent, setting, shut, stored, trouble } from './_door.mjs';
import { ID } from '../manage/meal.mjs';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b', SIZE = 1024, V = /^[a-z0-9]{4,16}$/;
const file = (id, v, small) => 'peckish/photos/' + id + '-' + v + (small ? '-s' : '');
/* What kind of picture it is, by its first bytes. Nothing else is stored or passed on. */
const kind = b => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : b.length > 12 && b.readUInt32BE(0) === 0x89504e47 ? 'image/png' : '');

export async function GET(request) {
  const q = new URL(request.url, 'http://here').searchParams, id = q.get('id') || '', v = q.get('v') || ''; if (!ID.test(id) || !V.test(v) || !stored()) return say(404, { error: 'none' });
  try {
    const r = await get(file(id, v, q.get('s') === '1'), { access: 'private' }); if (!r || !r.stream) return say(404, { error: 'none' });
    return new Response(r.stream, { headers: { 'content-type': /^image\/(?:webp|jpeg)$/.test(r.blob.contentType) ? r.blob.contentType : 'application/octet-stream', 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return say(503, { error: trouble(e).error }); }
}

export async function PUT(request) {
  const no = await shut(request); if (no) return say(...no); if (!stored()) return say(503, { error: 'setup', missing: ['store'] });
  const { x, error } = await sent(request, 2.2e6); if (error) return error;
  const l = [x.big, x.small].map(t => Buffer.from(typeof t === 'string' ? t : '', 'base64')); if (!ID.test(x.id) || !V.test(x.v) || l.some(b => !/webp|jpeg/.test(kind(b))) || l[0].length > 1.2e6 || l[1].length > 2e5) return say(400, { error: 'refused', why: 'photo' });
  try { await Promise.all(l.map((b, i) => put(file(x.id, x.v, i), b, { access: 'private', contentType: kind(b), allowOverwrite: true, cacheControlMaxAge: 31536000 }))); return say(200, { ok: 1 }); } catch (e) { return say(503, trouble(e)); }
}

/* What Cloudflare says when it says no, in one word the page has a sentence for. */
function reason(status, x) {
  const e = (x && Array.isArray(x.errors) && x.errors[0]) || {}, why = String(e.message || '').slice(0, 300), code = Number(e.code) || 0;
  if (/daily free|allocation|neurons/i.test(why) || code === 4006 || code === 3036) return [429, { error: 'limit' }];
  if (status === 401 || status === 403 || /authenticat|not authorized|could not route|object identifier/i.test(why)) return [502, { error: 'key', why }];
  if (status === 429 || code === 3040 || /capacity/i.test(why)) return [503, { error: 'busy' }];
  if (/nsfw|safety|flagged/i.test(why) || code === 3030) return [422, { error: 'declined', why }];
  return [502, { error: status && status < 500 ? 'refused' : 'down', why }];
}

export async function POST(request) {
  const no = await shut(request); if (no) return say(...no); const without = missing('CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'); if (without.length) return say(503, { error: 'setup', missing: without });
  const { x, error } = await sent(request, 2e4); if (error) return error; const prompt = typeof x.prompt === 'string' ? x.prompt.trim() : ''; if (prompt.length < 10 || prompt.length > 3000) return say(400, { error: 'refused', why: 'description' });
  const form = new FormData(); form.set('prompt', prompt); form.set('width', String(SIZE)); form.set('height', String(SIZE)); form.set('seed', String((Number(x.seed) >>> 0) % 2147483647));
  let r; try { r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(setting('CLOUDFLARE_ACCOUNT_ID')) + '/ai/run/' + MODEL, { method: 'POST', headers: { authorization: 'Bearer ' + setting('CLOUDFLARE_API_TOKEN') }, body: form, signal: AbortSignal.timeout(50000) }); } catch (e) { return say(...reason(0)); }
  let pic = null, told = null;
  try { const b = Buffer.from(await r.arrayBuffer()); if (r.ok && kind(b)) pic = b; else { told = JSON.parse(b.toString('utf8')); const t = told && told.result && told.result.image; if (r.ok && typeof t === 'string') pic = Buffer.from(t.replace(/^data:[^,]*,/, ''), 'base64'); } } catch (e) {}
  if (!pic || !kind(pic)) { console.error('peckish: photo maker', r.status, JSON.stringify(told && told.errors).slice(0, 300)); return say(...reason(r.ok ? 0 : r.status, told)); }
  return new Response(pic, { headers: { 'content-type': kind(pic), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
