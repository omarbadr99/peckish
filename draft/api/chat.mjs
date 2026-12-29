/* Peckish, the assistant for the app on a phone. The page sends the conversation and the tools it offers. This passes them on to
   Claude with the family's own API key and streams the answer back. The page runs the tools itself, on the log in the phone, and
   nothing is kept here. It only answers to the family code, which is typed in once on every phone.

   Settings of the project on Vercel, under Environment Variables:
     ANTHROPIC_API_KEY   the key, from the Claude Console. Give it a monthly limit there.
     PECKISH_CODE        the family code, at least 8 characters
     PECKISH_MODEL       the model that answers
     PECKISH_EFFORT      low, medium or high. Medium if it is left out.

   What it sends back is one JSON value per line: {"t": "some text"} while the answer is being written, then {"end": the message} or
   {"error": what went wrong}. Empty lines only keep the connection open. */
import Anthropic from '@anthropic-ai/sdk';
import { createHash, timingSafeEqual } from 'node:crypto';

const ROLE = 'You are the assistant inside Peckish, a family’s private food log and meal planner. Help only with food, cooking, meals, shopping for them, the log and the plan. For anything else say in one short sentence that this is what you are here for.';
const MOST = 4.4e6, BEAT = 8000, HEAD = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const line = x => JSON.stringify(x) + '\n', answer = (status, x) => new Response(line(x), { status, headers: HEAD });
const wait = ms => new Promise(r => setTimeout(r, ms));

/* Capitals and spaces don't matter in the code, a phone's keyboard changes them. Comparing takes equally long for every wrong one. */
const bare = t => String(t || '').normalize('NFC').toLowerCase().replace(/\s+/g, ''), print = t => createHash('sha256').update(bare(t)).digest();
const setting = n => (process.env[n] || '').trim();
function typed(request) { try { return decodeURIComponent(request.headers.get('x-peckish-code') || ''); } catch (e) { return ''; } }

/* What went wrong, in one word the page has a sentence for. why is only shown to someone who knows the family code. */
function reason(e) {
  if (!(e instanceof Anthropic.APIError)) return { error: 'down' };
  const s = e.status, why = e.apiMessage || undefined;
  if (s === 402 || e.errorCode === 'enforced_spend_limit_reached') return { error: 'budget', why };
  if (s === 401 || s === 403) return { error: 'key', why };
  if (s === 404) return { error: 'model', why };
  if (s === 413) return { error: 'too_big' };
  if (s === 429) return { error: 'busy' };
  return s && s < 500 ? { error: 'refused_request', why } : { error: 'down' };
}

/* The page's request, checked for its shape. Everything inside a message is passed on as it is, because Claude has to get its own
   earlier words back unchanged. */
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
function read(body) {
  const { system, messages, tools } = body, ok = Array.isArray(messages) && messages.length > 0 && messages.length < 80 && messages.every(m => plain(m) && (m.role === 'user' || m.role === 'assistant') && (typeof m.content === 'string' ? !!m.content : Array.isArray(m.content) && m.content.length > 0));
  if (!ok || typeof system !== 'string' || system.length > 6e4 || !Array.isArray(tools) || tools.length > 24 || !tools.every(t => plain(t) && /^[a-z_]{1,48}$/.test(t.name) && plain(t.input_schema))) return null;
  return {
    /* These stay the same from one question to the next, so they are kept warm and cost little the second time. */
    system: [{ type: 'text', text: ROLE }, { type: 'text', text: system || ' ', cache_control: { type: 'ephemeral' } }], cache_control: { type: 'ephemeral' },
    tools: tools.map(t => ({ name: t.name, description: String(t.description || ''), input_schema: t.input_schema, eager_input_streaming: true })), messages,
  };
}

export async function POST(request) {
  const from = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { if (from && new URL(from).host !== host) return answer(403, { error: 'code' }); } catch (e) { return answer(403, { error: 'code' }); }
  const code = setting('PECKISH_CODE'); if (bare(code).length < 8) return answer(503, { error: 'setup', missing: ['PECKISH_CODE'], short: !!code });
  if (!timingSafeEqual(print(code), print(typed(request)))) { await wait(600); return answer(401, { error: 'code' }); }
  const missing = ['ANTHROPIC_API_KEY', 'PECKISH_MODEL'].filter(n => !setting(n)); if (missing.length) return answer(503, { error: 'setup', missing });

  const text = await request.text(); if (text.length > MOST) return answer(413, { error: 'too_big' });
  let body; try { body = JSON.parse(text); } catch (e) { body = null; } if (!plain(body)) return answer(400, { error: 'refused_request' });
  const model = setting('PECKISH_MODEL'), client = new Anthropic({ apiKey: setting('ANTHROPIC_API_KEY'), maxRetries: 1, timeout: 55000 });

  /* Connecting a phone: do the key and the model work? Asking that costs nothing. */
  if (body.check) { try { const m = await client.models.retrieve(model); return answer(200, { ok: 1, name: m.display_name || model }); } catch (e) { return answer(502, reason(e)); } }

  const ask = read(body); if (!ask) return answer(400, { error: 'refused_request' });
  const effort = /^(?:low|medium|high)$/.test(setting('PECKISH_EFFORT')) ? setting('PECKISH_EFFORT') : 'medium', enc = new TextEncoder();
  let stream = null, beat = 0, gone = false; const leave = () => { gone = true; clearInterval(beat); if (stream) stream.abort(); };
  if (request.signal) request.signal.addEventListener('abort', leave);
  return new Response(new ReadableStream({
    async start(out) {
      const put = x => { if (gone) return; try { out.enqueue(enc.encode(x)); } catch (e) { leave(); } }; let said = false;
      put('\n'); beat = setInterval(() => put('\n'), BEAT);
      /* If the model declines for safety, another one may answer instead. A model that doesn't know that, or effort, says 400: then
         once more without them. */
      const once = simple => {
        stream = client.beta.messages.stream(Object.assign({ model, max_tokens: 8000 }, ask, simple ? {} : { output_config: { effort }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }));
        stream.on('text', t => { said = true; put(line({ t })); }); return stream.finalMessage();
      };
      try {
        let m = null;
        for (let simple = false, again = 0; !m;) {
          try { m = await once(simple); } catch (e) {
            if (gone || said) throw e; const api = e instanceof Anthropic.APIError;
            if (api && e.status === 400 && !simple) simple = true; else if (!api && again < 2) again++; else throw e;   /* not from the API: a tool's input that can't be read */
          }
        }
        put(line({ end: { content: m.content, stop_reason: m.stop_reason } }));
      } catch (e) {
        if (!gone) { console.error('peckish:', e.status || '', e.type || e.name, e.requestID || ''); put(line(reason(e))); }
      }
      /* Always closed, also when nobody is there any more: otherwise the function would go on until its time is up. */
      clearInterval(beat); gone = true; try { out.close(); } catch (e) {}
    },
    cancel: leave,
  }), { headers: HEAD });
}
