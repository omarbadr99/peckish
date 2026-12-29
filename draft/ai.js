/* Peckish, the assistant for the app on a phone. Inside Claude the page asks Claude directly. Installed on a phone it asks the small
   server beside it (api/chat.mjs), which holds the family's API key and only answers to the family code. The code is typed in once
   in Settings and stays on this phone, apart from the log.

   Ai() gives back on(), connect(code), leave() and sample. sample works like the one inside Claude: it takes the conversation and
   the tools, runs the tools here, on the log in this phone, and gives back the answer. */
window.Ai = () => {
  const KEY = 'peckish.ai', WHERE = 'api/chat', STEPS = 16, QUIET = 30000;
  let code = ''; try { code = localStorage.getItem(KEY) || ''; } catch (e) {}
  const fail = (code, more) => Object.assign(new Error(code), { code }, more), wait = ms => new Promise(r => setTimeout(r, ms));
  /* The words the server has for what went wrong, and the ones the conversation has sentences for. */
  const TOLD = { too_big: 'prompt_too_large', busy: 'rate_limited', refused_request: 'down' };

  async function post(body, key, signal) {
    let r; try { r = await fetch(WHERE, { method: 'POST', headers: { 'content-type': 'application/json', 'x-peckish-code': encodeURIComponent(key) }, body: JSON.stringify(body), signal }); } catch (e) { throw fail(signal && signal.aborted ? 'cancelled' : 'offline'); }
    if (r.ok) return r; let told = null; try { told = JSON.parse(await r.text()); } catch (e) {}
    if (!told || !told.error) throw fail(r.status === 404 || r.status === 405 || r.status === 501 ? 'no_server' : r.status === 413 ? 'prompt_too_large' : 'down');
    throw fail(TOLD[told.error] || told.error, { missing: told.missing, short: told.short, why: told.why });
  }

  /* One answer: a line of JSON for every piece of it. The server sends something every few seconds, so a long silence means that the
     connection is gone, even when the phone hasn't noticed. */
  async function round(body, signal, onText) {
    const own = new AbortController(), off = () => own.abort(); if (signal.aborted) throw fail('cancelled'); signal.addEventListener('abort', off);
    let t = 0, text = ''; const alive = () => { clearTimeout(t); t = setTimeout(off, QUIET); };
    try {
      alive(); const r = await post(body, code, own.signal), from = r.body.getReader(), dec = new TextDecoder(); let rest = '';
      for (;;) {
        let x; try { x = await from.read(); } catch (e) { throw fail(signal.aborted ? 'cancelled' : 'cut'); } if (x.done) break;
        alive(); rest += dec.decode(x.value, { stream: true }); const lines = rest.split('\n'); rest = lines.pop();
        for (const l of lines) {
          if (!l.trim()) continue; const y = JSON.parse(l);
          if (y.t) { text += y.t; onText(text); } else if (y.end) return y.end; else if (y.error) throw fail(TOLD[y.error] || y.error, { why: y.why });
        }
      }
      throw fail('cut');
    } catch (e) { throw signal.aborted ? fail('cancelled', { text }) : e.code === 'cancelled' ? fail('cut') : e.code ? e : fail('cut'); }
    finally { clearTimeout(t); signal.removeEventListener('abort', off); }
  }
  /* A phone that is locked or shows another app loses the connection. Nothing was done by then, so it is asked again when it is back. */
  const back = () => new Promise(r => { if (!document.hidden) return r(); const f = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', f); r(); }; document.addEventListener('visibilitychange', f); });
  async function patient(body, signal, onText) {
    for (let left = 2; ; left--) {
      try { return await round(body, signal, onText); } catch (e) { if (!left || !/^(?:cut|down|offline)$/.test(e.code) || (e.code === 'offline' && !document.hidden && left < 2)) throw e; await back(); await wait(700); if (signal.aborted) throw fail('cancelled'); onText(''); }
    }
  }

  /* Does what came for a tool look like what it asked for? If not, it goes back as it is, to be sent again. */
  function odd(v, s) {
    if (s.type === 'object') return !v || typeof v !== 'object' || Array.isArray(v) || (s.required || []).some(k => v[k] == null) || Object.keys(s.properties || {}).some(k => v[k] != null && odd(v[k], s.properties[k]));
    if (s.type === 'array') return !Array.isArray(v) || v.some(x => odd(x, s.items || {}));
    return !!v && typeof v === 'object';
  }
  async function run(call, tools) {
    const back = (content, bad) => Object.assign({ type: 'tool_result', tool_use_id: call.id, content: content.length > 32000 ? content.slice(0, 32000) + ' … [cut]' : content }, bad ? { is_error: true } : {});
    const tool = tools.find(t => t.name === call.name); if (!tool) return back('There is no tool with that name.', 1);
    if (odd(call.input, tool.inputSchema)) return back(JSON.stringify({ INVALID_JSON: JSON.stringify(call.input) }), 1);
    try { const r = await tool.execute(call.input); return back(typeof r === 'string' ? r : JSON.stringify(r == null ? { ok: true } : r)); } catch (e) { return back(String((e && e.message) || 'That did not work.'), 1); }
  }

  /* Photos go along as JPEGs, smaller when there are several, so that a message stays well under what the server takes. */
  async function picture(blob, most) {
    let bmp; try { bmp = await createImageBitmap(blob); } catch (e) { throw fail('image_rejected'); }
    const s = Math.min(1, most / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', .76).split(',')[1] } };
  }

  async function sample(input, o) {
    const signal = o.signal || new AbortController().signal, tools = o.tools || [], shots = o.images || [], onText = t => { if (o.onText) o.onText({ text: t }); };
    const messages = input.map(m => ({ role: m.role, content: m.content })), last = messages[messages.length - 1];
    if (shots.length) last.content = (await Promise.all(shots.map(b => picture(b, [1500, 1250, 1050, 900][shots.length - 1] || 800)))).concat({ type: 'text', text: last.content });
    const body = { system: o.system || '', tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })), messages }; let said = '', odds = 0;
    for (let step = 0; step < STEPS; step++) {
      const m = await patient(body, signal, onText), at = m.content.map(b => b.type).lastIndexOf('fallback');
      if (m.stop_reason === 'refusal') throw fail('refused'); if (m.stop_reason === 'schema_enforcement_failed') { if (odds++ < 1) continue; throw fail('down'); }
      /* If another model took over halfway, only the words from before that stay, and the marker of where it happened. */
      const content = m.content.filter((b, i) => i >= at || b.type === 'text' || b.type === 'fallback'), text = content.filter(b => b.type === 'text').map(b => b.text).join('').trim(); if (text) said = text;
      const calls = m.stop_reason === 'tool_use' ? content.filter(b => b.type === 'tool_use') : [];
      if (!calls.length && m.stop_reason !== 'pause_turn') return { text: said };
      messages.push({ role: 'assistant', content }); if (!calls.length) continue;
      const results = []; for (const c of calls) { if (signal.aborted) throw fail('cancelled', { text: said }); results.push(await run(c, tools)); }
      messages.push({ role: 'user', content: results });
    }
    return { text: said };
  }
  sample.limits = async () => ({ images: { maxCount: 4 }, tools: { maxCount: 24 } });
  /* The instructions go to the server apart from the conversation, so that they are only paid for in full once in a while. */
  sample.apart = true;

  return {
    on: () => !!code, sample,
    /* Tries the code. If the server knows it and can reach Claude, this phone keeps it. */
    async connect(typed) {
      const r = await post({ check: true }, typed), x = JSON.parse(await r.text()); if (!x.ok) throw fail('down');
      code = typed; try { localStorage.setItem(KEY, code); } catch (e) {} return x.name;
    },
    leave() { code = ''; try { localStorage.removeItem(KEY); } catch (e) {} },
  };
};
