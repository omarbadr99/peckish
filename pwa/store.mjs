// Stand-ins for what the server of the app talks to, for the tests: the private Blob storage on Vercel and the photo maker on
// Cloudflare. They answer calls of fetch() in this program, nothing leaves the computer. The storage is a list of files with a tag
// that is new after every write, like the real one.
//   const S = pretend();   S.files, S.calls, S.asked: [method, address, with the code] · S.trip = () => … happens just before the next write of the meals · S.sick = 1 breaks the
//   storage · S.maker = () => Response is the photo maker · S.code, S.connect(), S.open(app) the server's own functions
import path from 'path';
import { pathToFileURL } from 'url';

const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
export function pretend() {
  const S = { files: new Map(), calls: [], asked: [], trip: null, sick: 0, maker: null, code: 'Lemon tree 42' }, real = globalThis.fetch; let no = 0;
  const about = (p, f) => ({ url: 'https://teststore.private.blob.vercel-storage.com/' + p, downloadUrl: '', pathname: p, contentType: f.type, contentDisposition: '', cacheControl: '', size: f.b.length, uploadedAt: new Date().toISOString(), etag: f.tag });
  globalThis.fetch = async (at, o = {}) => {
    const u = new URL(String(at.url || at)), h = new Headers(o.headers || at.headers), m = (o.method || at.method || 'GET').toUpperCase();
    if (/^(?:localhost|127\.0\.0\.1)$/.test(u.hostname)) return real(at, o);
    if (u.hostname === 'api.cloudflare.com') { S.calls.push({ u, h, form: Object.fromEntries(o.body.entries()) }); return S.maker(Object.fromEntries(o.body.entries())); }
    if (S.sick) return json({ error: { code: 'store_suspended', message: 'This store has been suspended.' } }, 403);
    if (/blob\.vercel-storage\.com$/.test(u.hostname)) { S.calls.push({ read: u.pathname, fresh: u.searchParams.get('cache') === '0' }); const f = S.files.get(decodeURIComponent(u.pathname.slice(1))); return f ? new Response(f.b, { headers: { 'content-type': f.type, etag: 'W/' + f.tag } }) : new Response('', { status: 404 }); }
    if (m === 'PUT') {
      const p = u.searchParams.get('pathname'); if (S.trip && /meals\.json/.test(p)) { const f = S.trip; S.trip = null; f(); } const f = S.files.get(p), want = h.get('x-if-match');
      if (h.get('x-vercel-blob-access') !== 'private') return json({ error: { code: 'bad_request', message: 'not private' } }, 400);
      if (want ? !f || f.tag !== want : f && h.get('x-allow-overwrite') !== '1') return want ? json({ error: { code: 'precondition_failed', message: 'x' } }, 412) : json({ error: { code: 'bad_request', message: 'This blob already exists, use `allowOverwrite: true` if you want to overwrite it.' } }, 400);
      const n = { b: Buffer.from(await new Response(o.body).arrayBuffer()), type: h.get('x-content-type') || 'application/octet-stream', tag: '"' + ++no + '"' }; S.files.set(p, n); return json(about(p, n));
    }
    const p = u.searchParams.get('url'), f = S.files.get(p); return f ? json(about(p, f)) : json({ error: { code: 'not_found', message: 'The requested blob does not exist' } }, 404);
  };
  /* Its settings, as they are on Vercel. */
  S.connect = ({ code = 1, store = 1, maker = 1 } = {}) => {
    for (const n of ['PECKISH_CODE', 'BLOB_STORE_ID', 'BLOB_READ_WRITE_TOKEN', 'VERCEL_OIDC_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']) delete process.env[n];
    if (code) process.env.PECKISH_CODE = S.code; if (store) process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_madeup'; if (maker) Object.assign(process.env, { CLOUDFLARE_ACCOUNT_ID: 'acc0unt', CLOUDFLARE_API_TOKEN: 'made-up-token' });
  };
  S.open = async app => { const load = f => import(pathToFileURL(path.join(app, 'api', f))); S.meals = await load('meals.mjs'); S.photo = await load('photo.mjs'); return S; };
  S.saved = () => { const f = S.files.get('peckish/meals.json'); return f ? JSON.parse(f.b) : { v: 0, meals: {} }; };
  /* A request from the test's own web host, answered by the server's functions. */
  S.answer = async (q, body, url) => {
    const f = (url.pathname.endsWith('meals') ? S.meals : S.photo)[q.method]; if (!f) return [405, {}]; S.asked.push([q.method, url.pathname + url.search, 'x-peckish-code' in q.headers]); const h = new Headers(); for (const k in q.headers) h.set(k, q.headers[k]);
    const r = await f(new Request(url, { method: q.method, headers: h, body: body ? JSON.stringify(body) : undefined })), type = r.headers.get('content-type'); return /json/.test(type) ? [r.status, await r.json()] : [r.status, Buffer.from(await r.arrayBuffer()), type];
  };
  return S;
}
