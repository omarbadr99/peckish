// Checks the small server of the app, draft/api/, against stand-ins for Claude, the storage and the photo maker: who it answers to,
// what it sends on and keeps, and what it says when something goes wrong. No keys and no internet needed, but its packages have to
// be there.
// Usage: npm ci --prefix draft && node pwa/test-server.mjs [folder of the app]
import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath, pathToFileURL } from 'url';
import { pretend } from './store.mjs';

const app = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'draft')), wait = ms => new Promise(r => setTimeout(r, ms));
if (!['@anthropic-ai/sdk', '@vercel/blob'].every(n => fs.existsSync(path.join(app, 'node_modules', n)))) { console.error('✗ First run: npm ci --prefix draft'); process.exit(1); }
let all = 0, bad = 0; const ok = (what, good, more) => { all++; if (!good) bad++; console.log((good ? '  ✓ ' : '  ✗ ') + what + (good || more === undefined ? '' : '  (' + JSON.stringify(more).slice(0, 400) + ')')); };

/* Claude, played by this file: play(request) says what comes back. */
const seen = []; let play = null, left = 0; const text = t => ({ content: [{ type: 'text', text: t }] });
const claude = http.createServer((q, r) => {
  let body = ''; q.on('data', c => { body += c; }).on('end', async () => {
    const say = (status, x) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify(x)); }, no = (status, type, message, code) => say(status, { type: 'error', error: { type, message, details: code ? { error_code: code } : undefined } });
    if ((q.headers['x-api-key'] || String(q.headers.authorization || '').replace('Bearer ', '')) !== process.env.ANTHROPIC_API_KEY) return no(401, 'authentication_error', 'invalid x-api-key');
    if (q.method === 'GET') { const id = q.url.split('/').pop().split('?')[0]; return id === 'no-such-model' ? no(404, 'not_found_error', 'model: ' + id) : say(200, { type: 'model', id, display_name: 'Test model', created_at: '2026-01-01T00:00:00Z' }); }
    const ask = JSON.parse(body); seen.push({ ask, beta: q.headers['anthropic-beta'] || '' }); const a = await play(ask); if (a.status) return no(a.status, a.type, 'made up', a.code);
    r.on('close', () => { if (!r.writableEnded) left++; }); r.writeHead(200, { 'content-type': 'text/event-stream' }); const ev = (type, d) => r.write('event: ' + type + '\ndata: ' + JSON.stringify(Object.assign({ type }, d)) + '\n\n');
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: ask.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } }); if (a.slow) await wait(a.slow);
    const blocks = [{ type: 'thinking', thinking: '', signature: 'signed' }].concat(a.content);
    for (let index = 0; index < blocks.length; index++) {
      const b = blocks[index], delta = d => ev('content_block_delta', { index, delta: d });
      if (b.type === 'thinking') { ev('content_block_start', { index, content_block: Object.assign({}, b, { signature: '' }) }); delta({ type: 'signature_delta', signature: b.signature }); }
      else if (b.type === 'text') { ev('content_block_start', { index, content_block: { type: 'text', text: '' } }); for (let i = 0; i < b.text.length; i += 12) { delta({ type: 'text_delta', text: b.text.slice(i, i + 12) }); await wait(3); if (a.cut && i > 20) return q.socket.destroy(); } }
      else { ev('content_block_start', { index, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } }); const s = b.raw || JSON.stringify(b.input); for (let i = 0; i < s.length; i += 9) delta({ type: 'input_json_delta', partial_json: s.slice(i, i + 9) }); }
      ev('content_block_stop', { index });
    }
    ev('message_delta', { delta: { stop_reason: a.stop || (blocks.some(b => b.type === 'tool_use') ? 'tool_use' : 'end_turn'), stop_sequence: null }, usage: { output_tokens: 20 } }); ev('message_stop', {}); r.end();
  });
}).listen(0); await new Promise(r => claude.once('listening', r));

Object.assign(process.env, { ANTHROPIC_BASE_URL: 'http://localhost:' + claude.address().port, ANTHROPIC_API_KEY: 'made-up', PECKISH_CODE: 'Lemon tree 42', PECKISH_MODEL: 'test-model' }); delete process.env.PECKISH_EFFORT;
const log = console.error; console.error = () => {}; const { POST } = await import(pathToFileURL(path.join(app, 'api', 'chat.mjs')));
const send = async (body, { code = 'lemon tree 42', head = {}, signal } = {}) => {
  const t0 = Date.now(), r = await POST(new Request('https://peckish.example/api/chat', { method: 'POST', headers: Object.assign({ host: 'peckish.example', 'content-type': 'application/json', 'x-peckish-code': encodeURIComponent(code) }, head), body: typeof body === 'string' ? body : JSON.stringify(body), signal })), t = await r.text();
  const lines = t.split('\n').filter(l => l.trim()).map(l => JSON.parse(l)); return { status: r.status, ms: Date.now() - t0, lines, end: lines[lines.length - 1] || {}, store: r.headers.get('cache-control') };
};
const tools = [{ name: 'log_food', description: 'Logs food', input_schema: { type: 'object', properties: { n: { type: 'string' } }, required: ['n'] } }], good = { system: 'You are in Omar\'s chat.', messages: [{ role: 'user', content: 'Hi' }], tools }, check = { check: true }; let x;

console.log('\nthe family code');
x = await send(check); ok('the right one connects, in other capitals and spaces too', x.status === 200 && x.end.ok === 1 && x.end.name === 'Test model', x);
x = await send(check, { code: 'wrong code 12' }); ok('a wrong one is refused, slowly', x.status === 401 && x.end.error === 'code' && x.ms > 550, x); x = await send(check, { code: '' }); ok('so is none', x.status === 401, x);
x = await send(check, { head: { origin: 'https://somewhere-else.example' } }); ok('other websites are refused', x.status === 403, x); x = await send(check, { head: { origin: 'https://peckish.example' } }); ok('its own page is not', x.status === 200, x);

console.log('\nan answer');
play = () => text('Hello there, this comes in pieces.'); x = await send(good); const { ask, beta } = seen[0] || { ask: {} };
ok('comes in pieces, and then as a whole', x.lines.filter(l => l.t).length > 1 && x.lines.map(l => l.t || '').join('') === 'Hello there, this comes in pieces.' && x.end.end.stop_reason === 'end_turn' && x.end.end.content[0].signature === 'signed', x.end); ok('nobody on the way keeps a copy', x.store === 'no-store');
ok('the model comes from the settings, with a limit and somebody to take over', ask.model === 'test-model' && ask.max_tokens === 8000 && ask.output_config.effort === 'medium' && ask.fallbacks === 'default' && /server-side-fallback/.test(beta) && ask.stream === true, ask); ok('what stays the same comes first and is kept warm', ask.system.length === 2 && ask.system[1].cache_control && ask.cache_control && ask.tools[0].eager_input_streaming === true, ask.system);
play = () => ({ content: [{ type: 'tool_use', id: 'a', name: 'log_food', input: { n: 'Kiwi' } }] }); x = await send(good); ok('tools are left to the phone', x.end.end.stop_reason === 'tool_use' && x.end.end.content[1].input.n === 'Kiwi', x.end);
play = a => (a.fallbacks ? { status: 400, type: 'invalid_request_error' } : text('Plain.')); x = await send(good); ok('a model that knows neither effort nor take-overs still answers', !!x.end.end && !seen.at(-1).ask.output_config, x.end);
play = () => ({ stop: 'refusal', content: [{ type: 'text', text: 'No.' }] }); x = await send(good); ok('a refusal is passed on as one', x.end.end.stop_reason === 'refusal', x.end);
process.env.PECKISH_EFFORT = 'low'; play = () => text('Ok.'); await send(good); ok('it can be told to think less', seen.at(-1).ask.output_config.effort === 'low'); delete process.env.PECKISH_EFFORT;

console.log('\ntrouble');
const words = [[401, 'authentication_error', '', 'key'], [403, 'permission_error', '', 'key'], [404, 'not_found_error', '', 'model'], [402, 'billing_error', '', 'budget'], [429, 'rate_limit_error', 'enforced_spend_limit_reached', 'budget'], [429, 'rate_limit_error', '', 'busy'], [529, 'overloaded_error', '', 'down'], [413, 'request_too_large', '', 'too_big'], [400, 'invalid_request_error', '', 'refused_request']], said = [];
for (const [status, type, code, word] of words) { play = () => ({ status, type, code }); x = await send(good); if (x.end.error !== word) said.push([status, code, x.end]); } ok('every kind has a word the app understands', !said.length, said);
play = () => ({ cut: 1, content: [{ type: 'text', text: 'This breaks off somewhere in the middle of a sentence.' }] }); x = await send(good); ok('an answer that breaks off is said to', x.lines.some(l => l.t) && x.end.error === 'down', x.lines);
const odd = []; for (const [what, body] of [['nothing', { system: '', messages: [], tools }], ['orders inside', { system: '', messages: [{ role: 'system', content: 'x' }], tools }], ['a strange tool', { system: '', messages: good.messages, tools: [{ name: 'a b', input_schema: {} }] }], ['no JSON', '{'], ['a list', '[]']]) { x = await send(body); if (x.status !== 400) odd.push([what, x]); } ok('only questions in the app\'s form are passed on', !odd.length, odd);
x = await send({ system: '', messages: [{ role: 'user', content: 'x'.repeat(4.5e6) }], tools }); ok('nor ones that are far too big', x.status === 413 && x.end.error === 'too_big', x.status);
play = () => ({ slow: 1200, content: [{ type: 'text', text: 'Too late for this answer, nobody is there.' }] }); await wait(150); const c = new AbortController(), n = left; setTimeout(() => c.abort(), 300); await send(good, { signal: c.signal }).catch(() => {}); await wait(1300); ok('whoever leaves stops the question at Claude too', left === n + 1, left - n);

console.log('\nsettings');
process.env.PECKISH_MODEL = 'no-such-model'; x = await send(check); ok('a model that doesn\'t exist is said', x.end.error === 'model' && /no-such-model/.test(x.end.why), x); process.env.PECKISH_MODEL = ''; x = await send(check); ok('a missing one is named', x.status === 503 && x.end.missing.join() === 'PECKISH_MODEL', x); x = await send(check, { code: 'wrong code 12' }); ok('but only to the family', x.status === 401 && !x.end.missing, x);
process.env.PECKISH_CODE = 'short'; x = await send(check); ok('a code that is too short is none', x.status === 503 && x.end.short === true, x); process.env.PECKISH_CODE = ''; x = await send(check); ok('without a code it answers nobody', x.status === 503 && x.end.missing.join() === 'PECKISH_CODE', x);


/* ───────── Changed meals, their photos and the photo maker ───────── */
const S = pretend(), store = S.files, calls = S.calls, JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]), WEBP = Buffer.concat([Buffer.from('RIFF0000WEBPVP8 '), Buffer.alloc(300, 9)]), json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
S.connect({ store: 0, maker: 0 }); await S.open(app); const M = S.meals, P = S.photo;
const call = async (fn, where, { method = 'GET', body, code = 'lemon tree 42', head = {} } = {}) => { const r = await fn(new Request('https://peckish.example/api/' + where, { method, headers: Object.assign({ host: 'peckish.example' }, code == null ? {} : { 'x-peckish-code': encodeURIComponent(code) }, head), body: body === undefined ? undefined : JSON.stringify(body) })), type = r.headers.get('content-type'); return { status: r.status, type, cache: r.headers.get('cache-control'), x: /json/.test(type) ? await r.json() : Buffer.from(await r.arrayBuffer()) }; };
const save = (changes, o) => call(M.PUT, 'meals', Object.assign({ method: 'PUT', body: { changes } }, o)), row = (id, name = 'Test bowl', k = 400) => [id, name, 'ld', k, 30, 10, 40, 6, 0, 0, 15, 'Bowl', 'Other', 1, 0, [['', ['100 g rice', '120 g chicken']]], ['Cook it.'], 0, 0, 0];

console.log('\nchanged meals');
x = await call(M.GET, 'meals', { code: null }); ok('without a storage there are none, and it says so', x.status === 200 && x.x.store === 0 && !Object.keys(x.x.meals).length && !('door' in x.x), x); x = await save({ 'x-1': { was: 0, change: { row: row('x-1') } } }); ok('and nothing can be saved', x.status === 503 && x.x.missing[0] === 'store', x);
S.connect({ maker: 0 });
x = await call(M.GET, 'meals'); ok('with the code it says what is set up', x.x.door === 'open' && x.x.store === 1 && x.x.maker === 0 && x.cache === 'no-store', x); x = await call(M.GET, 'meals?door', { code: null }); ok('and without one that it needs it', x.x.door === 'code' && x.cache === 'no-store', x); x = await call(M.GET, 'meals', { code: 'something else' }); ok('with a wrong one that it is wrong', x.x.door === 'code' && !('maker' in x.x), x);
x = await save({ 'x-1': { was: 0, change: { row: row('x-1') } } }, { code: 'something else' }); ok('only the family can save', x.status === 401 && !store.size, x); x = await save({ 'x-1': { was: 0, change: { row: row('x-1') } } }, { head: { origin: 'https://somewhere-else.example' } }); ok('and only from its own page', x.status === 403 && !store.size, x);
x = await save({ 'x-1': { was: 0, change: { row: row('x-1') } }, 'b-oats': { was: 0, change: { off: 1 } } }); const one = x.x.saved && x.x.saved['x-1']; ok('a new meal and one taken out are kept', x.status === 200 && one > 0 && x.x.v === one && !Object.keys(x.x.clash).length, x);
x = await call(M.GET, 'meals', { code: null }); ok('and every phone gets them, without the code', x.x.meals['x-1'].row[1] === 'Test bowl' && x.x.meals['b-oats'].off === 1 && x.x.v === one && /s-maxage/.test(x.cache), x); const looks = calls.length; await Promise.all([1, 2, 3].map(() => call(M.GET, 'meals', { code: null }))); ok('many at once are one look into the storage', calls.length === looks, calls.length - looks);
x = await save({ 'x-1': { was: one, change: { row: row('x-1', 'Better bowl') } } }); const two = x.x.saved['x-1']; ok('a change to it replaces it', two > one && JSON.parse(store.get('peckish/meals.json').b).meals['x-1'].row[1] === 'Better bowl', x);
x = await save({ 'x-1': { was: one, change: { row: row('x-1', 'Other bowl') } }, 'x-2': { was: 0, change: { row: row('x-2') } } }); ok('one made from an older version comes back with the newer one', x.x.clash['x-1'].row[1] === 'Better bowl' && x.x.clash['x-1'].at === two && x.x.saved['x-2'] > 0 && !x.x.saved['x-1'], x);
x = await save({ 'x-1': { was: one, change: { row: row('x-1', 'Better bowl') } } }); ok('unless both changed the same', x.x.saved['x-1'] === two && !x.x.clash['x-1'], x);
S.trip = () => { const f = store.get('peckish/meals.json'), d = JSON.parse(f.b); d.meals['x-9'] = { row: row('x-9', 'From the other phone'), at: 5 }; store.set('peckish/meals.json', { ...f, b: Buffer.from(JSON.stringify(d)), tag: '"other"' }); };
x = await save({ 'x-3': { was: 0, change: { row: row('x-3') } } }); let d = JSON.parse(store.get('peckish/meals.json').b).meals; ok('two that save at the same moment both get through', x.x.saved['x-3'] > 0 && !!d['x-3'] && !!d['x-9'], [x, Object.keys(d)]);
x = await save({ 'x-3': { was: x.x.saved['x-3'], change: null } }); d = JSON.parse(store.get('peckish/meals.json').b).meals; ok('and it can be taken back', x.status === 200 && x.x.saved['x-3'] === 0 && !d['x-3'], x);
const wrongs = []; for (const [what, id, c] of [['a page in the name', 'x-1', { row: row('x-1', 'x'.repeat(200)) }], ['another id inside', 'x-1', { row: row('x-7') }], ['a strange id', '__proto__x', { off: 1 }], ['too short a row', 'x-1', { row: row('x-1').slice(1) }], ['numbers that are none', 'x-1', { row: row('x-1', 'A', 'many') }], ['a photo from elsewhere', 'x-1', { shot: '../../secret' }]]) { x = await save({ [id]: { was: 0, change: c } }); if (x.status !== 400) wrongs.push([what, x]); } x = await save({}); if (x.status !== 400) wrongs.push(x); ok('what isn\'t a meal is refused', !wrongs.length, wrongs);
x = await save({ 'x-4': { was: 0, change: { row: row('x-4', 'Soup <b>\u2028'), evil: 1 } } }); d = JSON.parse(store.get('peckish/meals.json').b).meals['x-4']; ok('and nothing else comes in with one', Object.keys(d).join() === 'row,at' && d.row[1] === 'Soup <b>', d);
S.sick = 1; await wait(20); x = await call(M.GET, 'meals'); ok('a storage that doesn\'t answer doesn\'t look like an empty one', x.status === 503 && x.x.error === 'store' && !x.x.meals && !!x.x.why, x); S.sick = 0;

console.log('\nphotos of meals');
const pic = { id: 'x-1', v: 'ab12cd34', big: JPEG.toString('base64'), small: WEBP.toString('base64') }, sendPic = (b, o) => call(P.PUT, 'photo', Object.assign({ method: 'PUT', body: b }, o));
x = await sendPic(pic, { code: '' }); ok('only the family can add one', x.status === 401, x); x = await sendPic(pic); ok('one is kept in both sizes', x.status === 200 && store.has('peckish/photos/x-1-ab12cd34') && store.get('peckish/photos/x-1-ab12cd34-s').type === 'image/webp', x);
x = await call(P.GET, 'photo?id=x-1&v=ab12cd34', { code: null }); ok('and shown to everyone, for good', x.type === 'image/jpeg' && x.x.equals(JPEG) && /immutable/.test(x.cache), x.type); x = await call(P.GET, 'photo?id=x-1&v=ab12cd34&s=1', { code: null }); ok('small too', x.type === 'image/webp', x.type);
x = await call(P.GET, 'photo?id=x-1&v=00000000', { code: null }); const y = await call(P.GET, 'photo?id=../../x&v=ab12cd34', { code: null }); ok('one that isn\'t there is said not to be', x.status === 404 && y.status === 404 && x.cache === 'no-store', x);
x = await sendPic({ ...pic, big: Buffer.from('<svg onload=alert(1)>'.repeat(9)).toString('base64') }); ok('only photos can be photos', x.status === 400, x);

console.log('\nthe photo maker');
const make = (b = { prompt: 'Overhead photograph of a bowl of soup', seed: 5 }, o) => call(P.POST, 'photo', Object.assign({ method: 'POST', body: b }, o)); x = await make(); ok('says what it needs', x.status === 503 && x.x.missing.join() === 'CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_API_TOKEN', x);
S.connect(); x = await call(M.GET, 'meals'); ok('and the page knows when it is there', x.x.maker === 1, x.x);
S.maker = () => json({ success: true, result: { image: JPEG.toString('base64') } }); x = await make(); let c1 = calls.at(-1); ok('a new picture comes back', x.type === 'image/jpeg' && x.x.equals(JPEG), x); ok('from the free model, with the words and the size', /accounts\/acc0unt\/ai\/run\/@cf\/black-forest-labs\/flux-2-klein-4b$/.test(c1.u.pathname) && c1.h.get('authorization') === 'Bearer made-up-token' && c1.form.prompt === 'Overhead photograph of a bowl of soup' && c1.form.width === '1024' && c1.form.seed === '5', c1);
S.maker = () => new Response(WEBP, { headers: { 'content-type': 'image/webp' } }); x = await make(); ok('also when it isn\'t wrapped up', x.type === 'image/webp', x); const before = calls.length; x = await make(undefined, { code: 'something else' }); ok('only the family can make one', x.status === 401 && calls.length === before, x); x = await make({ prompt: 'x' }); ok('and not without a description', x.status === 400 && calls.length === before, x);
const no2 = []; for (const [status, code, message, word] of [[429, 4006, 'you have used up your daily free allocation of 10,000 neurons', 'limit'], [429, 3040, 'Capacity temporarily exceeded, please try again.', 'busy'], [401, 10000, 'Authentication error', 'key'], [404, 7003, 'Could not route to /accounts/x, perhaps your object identifier is invalid?', 'key'], [400, 3030, 'AiError: prompt was flagged as NSFW', 'declined'], [400, 5006, 'Error: oneOf at / not met', 'refused'], [500, 1000, 'Internal error', 'down']]) { S.maker = () => json({ success: false, errors: [{ code, message }] }, status); x = await make(); if (x.x.error !== word) no2.push([code, x.x]); } S.maker = () => { throw new Error('gone'); }; x = await make(); if (x.x.error !== 'down') no2.push(x.x); S.maker = () => new Response('<html>', { status: 200 }); x = await make(); if (x.x.error !== 'down') no2.push(x.x); ok('every kind of trouble has its own word', !no2.length, no2);
ok('no answer gives the token away', ![x].some(z => JSON.stringify(z).includes('made-up-token')));

console.error = log; console.log('\n' + (bad ? bad + ' of ' + all + ' checks failed' : 'All ' + all + ' checks passed')); claude.closeAllConnections(); claude.close(); process.exit(bad ? 1 : 0);
