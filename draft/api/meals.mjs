/* What the family changed in the collection of meals, kept for all their phones. The page to manage meals (manage/) sends the changes
   and the app fetches them when it opens (edits.js).

   They are one small file, peckish/meals.json, in a private Blob store connected to the project on Vercel: { v: when it was last
   written, meals: { id: change + at } }. What a change may look like is checked by tidy() in manage/meal.mjs.

   GET  gives { v, meals, store: is there a storage }. Anyone who can open the app can read that, like the meals themselves. Vercel
        keeps this answer for a few seconds. ?door, with the family code, also says what is set up: door: open, code or setup · maker:
        is there a photo maker · why: what is wrong. It is an address of its own, so nobody is given a kept answer for it.
   PUT  { changes: { id: { was: the time stamp the change is based on, change } } }, only with the family code. Gives back { v, saved:
        { id: new time stamp }, clash: { id: the newer version somebody else saved in the meantime } }. A change that is null takes
        the meal back to how it was. */
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { missing, say, sent, shut, stored, trouble, wait } from './_door.mjs';
import { tidy } from '../manage/meal.mjs';

const FILE = 'peckish/meals.json', MOST = 4e6, FRESH = 15000;

async function read() {
  const r = await get(FILE, { access: 'private', useCache: false }); if (!r || !r.stream) return { v: 0, meals: {} };
  const x = JSON.parse(await new Response(r.stream).text()); return { v: x.v || 0, meals: x.meals || {} };
}
/* Several phones that open at the same time are answered from one look into the storage. */
let last = null;
async function recent() { if (!last || Date.now() - last.at > FRESH) { const mine = last = { at: Date.now(), x: read() }; mine.x.catch(() => { if (last === mine) last = null; }); } return last.x; }

export async function GET(request) {
  const asks = request.headers.has('x-peckish-code') || new URL(request.url, 'http://here').searchParams.has('door'), no = asks ? await shut(request) : null, more = asks ? { door: !no ? 'open' : no[1].error === 'setup' ? 'setup' : 'code', short: no ? no[1].short : undefined, maker: no ? undefined : missing('CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN').length ? 0 : 1 } : {};
  const cache = asks ? 'no-store' : 'public, max-age=0, s-maxage=15, stale-while-revalidate=60';
  if (!stored()) return say(200, { v: 0, meals: {}, store: 0, ...more }, { 'cache-control': cache });
  /* When the storage doesn't answer, this must not look like "nothing was changed": the phones would throw away what they have. */
  try { return say(200, { ...(await (asks ? read() : recent())), store: 1, ...more }, { 'cache-control': cache }); } catch (e) { const t = trouble(e); return say(503, no || !asks ? { error: 'store', ...more } : { ...t, store: 1, ...more }); }
}

export async function PUT(request) {
  const no = await shut(request); if (no) return say(...no); if (!stored()) return say(503, { error: 'setup', missing: ['store'] });
  const { x, error } = await sent(request, MOST); if (error) return error;
  const all = Object.entries(x.changes && typeof x.changes === 'object' ? x.changes : {}), clean = {}; if (!all.length || all.length > 3000) return say(400, { error: 'refused', why: 'nothing to save' });
  for (const [id, c] of all) {
    const t = c && c.change ? tidy(id, c.change) : { change: null }; if (t.wrong || !c || !/^[A-Za-z][A-Za-z0-9-]{1,23}$/.test(id)) return say(400, { error: 'refused', id, why: t.wrong || 'id' });
    clean[id] = { was: Number(c.was) || 0, change: t.change };
  }
  try {
    /* Someone else may write at the same moment. Then the file isn't the one that was read any more, and it starts again. */
    for (let turn = 0; turn < 6; turn++) {
      let tag = ''; try { tag = (await head(FILE)).etag; } catch (e) { if (!(e instanceof BlobNotFoundError)) throw e; }
      const now = tag ? await read() : { v: 0, meals: {} }, saved = {}, clash = {}, at = Math.max(Date.now(), now.v + 1);
      for (const [id, { was, change }] of Object.entries(clean)) {
        const there = Object.hasOwn(now.meals, id) ? now.meals[id] : null, stamp = there ? there.at : 0, same = JSON.stringify(there && { ...there, at: 0 }) === JSON.stringify(change && { ...change, at: 0 });
        if (same) { saved[id] = stamp; continue; }   /* sent twice, or both had the same idea */
        if (stamp !== was) { clash[id] = there || {}; continue; }
        if (change) now.meals[id] = { ...change, at }; else delete now.meals[id]; saved[id] = change ? at : 0;
      }
      if (!Object.keys(saved).some(id => saved[id] === at || !clean[id].change)) return say(200, { v: now.v, saved, clash });
      try { await put(FILE, JSON.stringify({ v: at, meals: now.meals }), { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, ...(tag ? { ifMatch: tag, allowOverwrite: true } : {}) }); last = null; return say(200, { v: at, saved, clash }); } catch (e) {
        if (!(e instanceof BlobPreconditionFailedError) && !/already exists/i.test(e.message)) throw e; await wait(60 * (turn + 1) * (1 + Math.random()));
      }
    }
    return say(503, { error: 'store', why: 'Too many people are saving at the same time. Try again in a moment.' });
  } catch (e) { return say(503, trouble(e)); }
}
