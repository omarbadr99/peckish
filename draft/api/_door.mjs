/* Who is let in. Everything here that costs something or changes something only answers to the family code: PECKISH_CODE in the
   settings of the project on Vercel, at least 8 characters. It is typed in once on every phone and computer. Files that start with an
   underscore are not addresses of their own. */
import { createHash, timingSafeEqual } from 'node:crypto';

export const wait = ms => new Promise(r => setTimeout(r, ms));
export const setting = n => (process.env[n] || '').trim();
export const missing = (...names) => names.filter(n => !setting(n));

/* Capitals and spaces don't matter in the code, a phone's keyboard changes them. Comparing takes equally long for every wrong one. */
const bare = t => String(t || '').normalize('NFC').toLowerCase().replace(/\s+/g, ''), print = t => createHash('sha256').update(bare(t)).digest();
function typed(request) { try { return decodeURIComponent(request.headers.get('x-peckish-code') || ''); } catch (e) { return ''; } }

/* Nothing for someone who may come in, otherwise the answer they get: [status, { error }]. */
export async function shut(request) {
  const from = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { if (from && new URL(from).host !== host) return [403, { error: 'code' }]; } catch (e) { return [403, { error: 'code' }]; }
  const code = setting('PECKISH_CODE'); if (bare(code).length < 8) return [503, { error: 'setup', missing: ['PECKISH_CODE'], short: !!code }];
  if (!timingSafeEqual(print(code), print(typed(request)))) { await wait(600); return [401, { error: 'code' }]; }
  return null;
}

export const say = (status, x, more) => new Response(JSON.stringify(x), { status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, more) });
/* What somebody sent, or nothing if it is too big or isn't an object. */
export async function sent(request, most) {
  const text = await request.text(); if (text.length > most) return { error: say(413, { error: 'too_big' }) };
  let x = null; try { x = JSON.parse(text); } catch (e) {} return x && typeof x === 'object' && !Array.isArray(x) ? { x } : { error: say(400, { error: 'refused', why: 'not readable' }) };
}

/* The storage: a private Blob store that is connected to the project on Vercel. That sets one of these. */
export const stored = () => !!(setting('BLOB_STORE_ID') || setting('BLOB_READ_WRITE_TOKEN'));
export const trouble = e => { console.error('peckish:', e && e.name, e && e.message); return { error: 'store', why: String((e && e.message) || 'The storage did not answer.').replace(/^Vercel Blob: /, '').slice(0, 300) }; };
