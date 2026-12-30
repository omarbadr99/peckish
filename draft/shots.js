/* Which photo shows which meal, and its glass ball in the page. The photos and the glass that suits each are listed in photos.js, the
   ones a family made itself in edits.js, foods.js finds one for everyday food by its name, and globe.js draws the glass.

   A ball is a place in the page, ball(entry, 'big') as text, and balls(element) draws every one in it that isn't drawn yet. later(fn,
   canvas) says when: app.js does it in small steps, so that nothing stutters. */
window.Shots = ({ esc, later }) => {
  const G = window.Globe, E = window.Edits, NONE = { id: '', v: '', ti: 7 };
  const shots = new Map(String(window.PHOTOS || '').split(' ').filter(Boolean).map(x => { const [id, v] = x.split(':'); return [id, { id, v: v.slice(0, -1), ti: Number(v.slice(-1)) }]; }));
  function of(id) { if (!id) return null; const own = E.shot(id); return own ? { id, v: own.slice(0, -1), ti: Number(own.slice(-1)), own } : shots.get(id) || null; }
  /* A meal shows its own photo or, until it has one, plain glass: never the photo of something with a similar name. Food that was only
     named gets the photo of that food, or an empty plate. So does the part of a meal someone gets who doesn't eat all of it. */
  const look = e => { const part = e.baby && !e.ing, l = part ? null : of(e.r || e.id); if (l) return l; const f = !part && (e.ing || e.r) ? '' : window.Foods(e.n); return (f === 'f-empty' && part ? null : of(f)) || NONE; };
  const file = (l, big) => (!l.id ? '' : l.own ? E.shotUrl(l.id, l.own, !big) : 'photos/' + (big ? '' : 's/') + l.id + '.webp?v=' + l.v);
  const ink = ti => G.TINT[ti] || G.TINT[7];
  const ball = (e, cls, attrs) => { const l = look(e), T = ink(l.ti); return '<span class="ball ' + (cls || '') + '" style="--g:' + T[0] + ';--i:' + T[1] + '"' + (attrs ? ' ' + attrs : '') + '><canvas data-ball="' + esc(file(l, /\bbig\b/.test(cls || '')) + '|' + l.ti) + '"></canvas></span>'; };
  /* A large photo takes a moment on a slow connection. Until it is here, its small one stands in for it. */
  async function draw(cv) {
    const was = cv.dataset.ball, [src, ti] = was.split('|'), tint = Number(ti), small = src.includes('api/photo') ? src.replace(/&s=1$/, '') + '&s=1' : src.replace(/^photos\/(?!s\/)/, 'photos/s/'); if (small === src || !src) return G.photo(cv, src, tint);
    let done = false; const big = G.ready(src).then(ok => { done = true; return ok; }); await Promise.race([big, new Promise(r => setTimeout(r, 160))]);
    if (!done && cv.dataset.ball === was) { await G.photo(cv, small, tint); if (!(await big)) return; } if (cv.dataset.ball === was) return G.photo(cv, src, tint);
  }
  function balls(el) {
    el.querySelectorAll('canvas[data-ball]').forEach(cv => {
      if (cv._ball === cv.dataset.ball) return; cv._ball = cv.dataset.ball;
      const [src, ti] = cv.dataset.ball.split('|'); if (!G.again(cv, src, Number(ti))) later(() => draw(cv), cv);
    });
  }
  /* The first word of a name in the colour of its glass. */
  const title = (n, ti) => { const m = n.match(/^(\S+)([\s\S]*)$/); return m ? '<em style="--i:' + ink(ti)[1] + '">' + esc(m[1]) + '</em>' + esc(m[2]) : ''; };
  return { of, look, file, ink, ball, balls, draw, title };
};
