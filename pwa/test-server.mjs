// Checks draft/api/chat.mjs, the small server behind the AI chat, against a stand-in for Claude's API: who it answers to, what it
// sends on, and what it says when something goes wrong. No key and no internet needed, but the server's one package has to be there.
// Usage: npm ci --prefix draft && node pwa/test-server.mjs [folder of the app]
import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath, pathToFileURL } from 'url';

const app = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'draft')), wait = ms => new Promise(r => setTimeout(r, ms));
if (!fs.existsSync(path.join(app, 'node_modules', '@anthropic-ai', 'sdk'))) { console.error('✗ First run: npm ci --prefix draft'); process.exit(1); }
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
play = () => ({ slow: 1200, content: [{ type: 'text', text: 'Too late for this answer, nobody is there.' }] }); const c = new AbortController(), n = left; setTimeout(() => c.abort(), 300); await send(good, { signal: c.signal }).catch(() => {}); await wait(1300); ok('whoever leaves stops the question at Claude too', left === n + 1, left - n);

console.log('\nsettings');
process.env.PECKISH_MODEL = 'no-such-model'; x = await send(check); ok('a model that doesn\'t exist is said', x.end.error === 'model' && /no-such-model/.test(x.end.why), x); process.env.PECKISH_MODEL = ''; x = await send(check); ok('a missing one is named', x.status === 503 && x.end.missing.join() === 'PECKISH_MODEL', x); x = await send(check, { code: 'wrong code 12' }); ok('but only to the family', x.status === 401 && !x.end.missing, x);
process.env.PECKISH_CODE = 'short'; x = await send(check); ok('a code that is too short is none', x.status === 503 && x.end.short === true, x); process.env.PECKISH_CODE = ''; x = await send(check); ok('without a code it answers nobody', x.status === 503 && x.end.missing.join() === 'PECKISH_CODE', x);

console.error = log; console.log('\n' + (bad ? bad + ' of ' + all + ' checks failed' : 'All ' + all + ' checks passed')); claude.closeAllConnections(); claude.close(); process.exit(bad ? 1 : 0);
