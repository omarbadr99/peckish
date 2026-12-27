#include "common.isph"
/* Pigment of a day: the app's Watery material, written out per texel as optical depth and hiding colour,
   so the same dish can be looked at from any side. */
struct Colony { float x, y, R, Rn, w, b[4], age, amt; };
struct Thread { float ax, ay, qx, qy, bx, by, t1, a; };
struct Pig {
  float bg[3], P[12], edge[3], thr[3];
  float m1[4], m2[4], m3[4];
  float seed, px, gap, wob, det, lay, hf, ring[4];
  int n, nt;
  Colony c[8];
  Thread t[8];
};
struct Aff { v3 T, S; };
static inline void pigA(Aff &A, v3 P, float a, uniform float kA, uniform float kS) {
  float lum = P.x * 0.2126f + P.y * 0.7152f + P.z * 0.0722f;
  v3 t = exp3(log3(V3(max(P.x, 0.0004f), max(P.y, 0.0004f), max(P.z, 0.0004f))) * (a * kA * 0.55f * (1.0f - 0.6f * lum)));
  float h = 1.0f - exp(-a * kS * (0.45f + 0.8f * lum));
  t = t * (1.0f - h);
  A.T = A.T * t; A.S = A.S * t + P * h;
}
static inline float density(uniform const Pig &G, uniform float kf, float fA, float fB, float fH, float st, float gr, float v) {
  float d = mixf(0.9f, 0.2f + 1.4f * (mixf(fA, fB, kf / 3.0f) + 0.5f), clamp(G.m3[1], 0.0f, 1.3f));
  d *= mixf(1.18f, 0.78f, sat(v));
  d *= 1.0f - 0.85f * sstep(0.1f, 0.28f, fH + 0.06f * kf) * G.m2[3];
  d *= 1.0f - G.m2[1] * 0.38f * sstep(-0.05f, 0.45f, st * (0.8f + 0.2f * kf)) * sstep(0.15f, 0.95f, v);
  d *= 1.0f + 0.06f * gr;
  return max(d, 0.0f);
}
static inline v3 U3(uniform const float a[]) { return V3(a[0], a[1], a[2]); }

/* maps: 3 = the liquid in three depths, bottom to top; 5 = liquid, then core, fats, carbs, fiber each on their own */
export void pigment_rows(uniform const Pig &G, uniform float out[], uniform int N, uniform float cx, uniform float cy, uniform float hw, uniform int y0, uniform int y1, uniform int maps) {
  uniform const float WALLIN = 0.958f, WALL = 0.935f;
  uniform float st = 2 * hw / N, kA = G.m1[0], kS = G.m1[1];
  foreach (yi = y0 ... y1, xi = 0 ... N) {
    v2 p = V2(cx - hw + (xi + 0.5f) * st, cy - hw + (yi + 0.5f) * st);
    float r = len2(p);
    Aff A[5]; for (uniform int k = 0; k < maps; k++) { A[k].T = V3(1, 1, 1); A[k].S = V3(0, 0, 0); }
    float thr = 0, ht[5]; for (uniform int k = 0; k < maps; k++) ht[k] = 0;
    cif (r < 1.0f) {
      float mz = sstep(0.82f, WALLIN, r);
      v2 q = p * (1.0f - 0.055f * mz * mz);
      float t = 1.0f + 0.9f * pow(mz, 2.4f) + 0.06f * fbm(q * 2.2f + G.seed);
      v3 lb = log3(V3(max(G.bg[0], 0.003f), max(G.bg[1], 0.003f), max(G.bg[2], 0.003f)));
      if (maps == 5) A[0].T = exp3(lb * t); else for (uniform int k = 0; k < maps; k++) A[k].T = exp3(lb * (t / maps));
      for (uniform int i = 0; i < G.n; i++) {
        uniform const Colony * uniform c = &G.c[i];
        uniform float R = c->R; if (R < 0.004f) continue;
        v2 d = V2(q.x - c->x, q.y - c->y); float rr = len2(d);
        cif (rr < R * (1.3f + 0.7f * G.m1[3]) + 0.02f) {
          uniform float ag = c->age;
          v2 so = V2(c->w * 1.37f + 11.0f, c->w * 2.11f + 5.0f);
          float cv = h1(V2(c->w, 7.7f));
          v2 dn = d / R, nd = d / c->Rn; v2 sa = so + V2(ag * 0.13f, -ag * 0.09f);
          v2 W = V2(fbm3(nd * 1.7f + sa), fbm3(nd * 1.7f + sa + 7.3f)) * (G.m3[0] * 0.2f);
          v2 nw = nd + W;
          v2 W2 = V2(fbm3(nw * 5.5f + so * 1.7f), fbm3(nw * 5.5f + so * 1.7f + 3.1f)) * (G.m3[0] * 0.045f * (0.25f + 0.75f * G.hf));
          v2 dw = dn + W + W2; nw = nw + W2;
          float rho = len2(dw); v2 dir = dw / max(rho, 1e-4f);
          v2 sd = so + V2(ag * 0.21f, ag * 0.17f);
          float e = fbm3(dir * 1.2f + sd) * 0.16f + gn(dir * 4.5f + sd * 1.9f) * 0.05f * (0.30f + 0.70f * G.hf) + gn(dir * 19.0f + sd * 2.3f) * 0.016f * G.hf;
          v2 u = d / max(rr, 1e-5f);
          float cu = c->x * u.x + c->y * u.y;
          float tc = -cu + sqrt(max(0.0f, cu * cu - (c->x * c->x + c->y * c->y) + WALL * WALL));
          /* the line where two meals meet wanders a little instead of running dead straight */
          float wand = (gn(q * 6.5f + G.seed) * 0.022f + gn(q * 17.0f + G.seed * 1.7f) * 0.008f + gn(q * 43.0f) * 0.0025f) * G.wob;
          for (uniform int j = 0; j < G.n; j++) {
            if (j == i || G.c[j].R < 0.004f) continue;
            uniform const Colony * uniform o = &G.c[j];
            uniform float dx = c->x - o->x, dy = c->y - o->y; float ud = u.x * dx + u.y * dy;
            float tt = -(R * R - o->R * o->R + dx * dx + dy * dy) / (2.0f * min(ud, -1e-5f)) - G.gap + (i < j ? wand : -wand);
            tc = select(ud < 0.0f, min(tc, tt), tc);
          }
          float clipN = max(tc, 0.0f) / R, s = rr / R; float conv = rho / max(s, 1e-3f);
          uniform float wobK = 0.03f * (0.10f + 0.90f * G.hf);
          float B0 = min(c->b[0] * (1.0f + 0.6f * e + gn(dir * 6.0f + so + 1.3f) * wobK), (clipN - (1.0f - c->b[0]) * 0.6f) * conv);
          float B1 = min(c->b[1] * (1.0f + 0.75f * e + gn(dir * 7.5f + so + 2.6f) * wobK), (clipN - (1.0f - c->b[1]) * 0.6f) * conv);
          float B2 = min(c->b[2] * (1.0f + 0.9f * e + gn(dir * 9.0f + so + 3.9f) * wobK), (clipN - (1.0f - c->b[2]) * 0.6f) * conv);
          float Bf = 1.0f + e, Bp = clipN * conv; float B3 = min(Bf, Bp);
          B0 = max(B0, 0.0f); B1 = max(B1, B0); B2 = max(B2, B1); B3 = max(B3, B2);
          float pressed = 1.0f - sstep(-0.01f, 0.02f, Bp - Bf);
          float pxR = G.px / R;
          float en0 = (fbm3(nw * 11.0f + so * 1.1f) * 0.07f + gn(nw * 38.0f + so) * 0.018f + gn(nw * 83.0f + so) * 0.007f * G.det) * (0.4f + 0.9f * G.m1[2]) * G.hf;
          float soft = G.m1[2] * sstep(-0.25f, 0.3f, fbm3(dir * 2.5f + so * 1.3f + 9.0f));
          v2 sn = so + V2(-ag * 0.11f, ag * 0.07f);
          float fA = fbm(nw * 3.2f + sn), fB = fbm(nw * 7.5f + sn + 3.7f), fH = fbm3(nw * 5.0f + so * 2.9f + ag * 0.08f);
          float stt = gn(dir * 36.0f + dir * rho * 3.0f + so), gr = gn(q * 420.0f + so);
          float pacc = sstep(0.84f, 1.0f, s / max(clipN, 1e-3f)) * pressed;
          float am0 = c->amt, k3 = 0.012f + 0.03f * soft;
          float d3 = density(G, 3, fA, fB, fH, stt, gr, 0.5f), d2 = density(G, 2, fA, fB, fH, stt, gr, 0.5f), d1 = density(G, 1, fA, fB, fH, stt, gr, 0.5f), d0 = density(G, 0, fA, fB, fH, stt, gr, 0.5f);
          soft *= G.hf; float w = mixf(1.2f * pxR, 0.09f, soft), wOut = mixf(mixf(1.2f * pxR, 0.11f, soft), 1.0f * pxR, pressed);
          uniform int NL = maps == 5 ? 1 : maps;
          for (uniform int l = 0; l < NL; l++) {
            uniform float z = NL > 1 ? (uniform float)l / (NL - 1) - 0.5f : 0.0f, wl = NL > 1 ? (l == 0 ? 0.40f : l == 1 ? 0.34f : 0.26f) : 1.0f;
            /* veils and filaments, different at every depth */
            uniform float o1 = 3.7f * l + ag * (0.10f + 0.07f * l), o2 = 1.9f * l - ag * (0.05f + 0.06f * l);
            v2 ol = V2(o1, o2);
            v2 a1 = nw * 2.7f + so * 0.7f + ol;
            v2 wv = V2(fbm3(a1), fbm3(a1 + 5.2f));
            float veil = fbm3(nw * 4.6f + wv * 1.9f + so + ol * 1.3f);
            float fz = 1.0f - 2.1f * abs(gn(nw * 9.0f + wv * 5.5f + ol * 0.7f)), fy = 1.0f - 2.1f * abs(gn(nw * 21.0f + wv * 9.0f + ol + 2.2f));
            float dt = clamp(1.0f + G.det * (1.5f * veil + 0.42f * (fz - 0.55f) + 0.24f * (fy - 0.55f)), 0.12f, 2.4f);
            float en = en0 + G.lay * G.hf * (veil * 0.10f + z * 0.075f * (0.4f + gn(dir * 3.0f + so + 5.0f) + 0.5f));
            float am = am0 * wl * dt;
            uniform int m0 = maps == 5 ? 1 : l, m1 = maps == 5 ? 2 : l, m2 = maps == 5 ? 3 : l, m3 = maps == 5 ? 4 : l;
            float lo = B2 + en * 0.5f, hi = B3 + (1.0f - pressed) * en;
            float v = (rho - lo) / max(hi - lo, 1e-3f), acc = exp(-max(0.0f, hi - rho) / k3) * G.m3[2] + pacc * 0.8f;
            float band = sstep(lo - w, lo + w, rho) * (1.0f - sstep(hi - wOut, hi + wOut, rho));
            float a = G.ring[3] * am * band * d3 * mixf(1.22f, 0.80f, sat(v)) * (1.0f + acc);
            pigA(A[m3], mix3(U3(&G.P[9]), U3(G.edge), clamp(acc * 0.5f, 0.0f, 0.65f)), a, kA, kS); ht[m3] += a;
            lo = B1 + en * 0.45f; hi = B2 + en * 0.5f; v = (rho - lo) / max(hi - lo, 1e-3f);
            acc = exp(-max(0.0f, hi - rho) / k3) * G.m3[2] + pacc * 0.5f;
            band = sstep(lo - w, lo + w, rho) * (1.0f - sstep(hi - w, hi + w, rho));
            a = G.ring[2] * am * band * d2 * mixf(1.22f, 0.80f, sat(v)) * (1.0f + acc);
            pigA(A[m2], U3(&G.P[6]), a, kA, kS); ht[m2] += a;
            lo = B0 + en * 0.4f; hi = B1 + en * 0.45f; v = (rho - lo) / max(hi - lo, 1e-3f);
            acc = exp(-max(0.0f, hi - rho) / k3) * G.m3[2] + pacc * 0.3f;
            band = sstep(lo - w, lo + w, rho) * (1.0f - sstep(hi - w, hi + w, rho));
            a = G.ring[1] * am * band * d1 * mixf(1.22f, 0.80f, sat(v)) * (1.0f + acc);
            pigA(A[m1], U3(&G.P[3]), a, kA, kS); ht[m1] += a;
            hi = B0 + en * 0.4f; acc = exp(-max(0.0f, hi - rho) / k3) * G.m3[2];
            band = 1.0f - sstep(hi - w, hi + w, rho);
            a = G.ring[0] * am * band * d0 * mixf(1.22f, 0.80f, sat(rho / max(hi, 1e-3f))) * (1.0f + acc);
            pigA(A[m0], U3(&G.P[0]), a, kA, kS); ht[m0] += a;
          }
          uniform int mh = maps == 5 ? 4 : 0;
          float halo = G.ring[3] * G.hf * am0 * (1.0f - pressed) * G.m1[3] * 0.5f * exp(-max(0.0f, rho - B3) / (0.025f + 0.1f * G.m1[3])) * sstep(B3 - 0.02f, B3 + 0.03f, rho) * (0.5f + fbm3(nw * 4.0f + so * 3.3f) + 0.5f);
          pigA(A[mh], U3(&G.P[9]), halo, kA * 0.7f, kS * 0.35f);
          float ln = 1.0f - 0.18f * am0 * pressed * exp(-sq((s - clipN) / (2.5f * pxR + 0.002f)));
          A[0].T = A[0].T * ln; A[0].S = A[0].S * ln;
        }
      }
      /* threads from meal to meal */
      float dT = 1e3f;
      for (uniform int i = 0; i < G.nt; i++) {
        uniform const Thread * uniform h = &G.t[i];
        uniform float ox = h->ax, oy = h->ay; float best = 1e3f;
        for (uniform int k = 1; k <= 22; k++) {
          uniform float tt = h->t1 * k / 22.0f; uniform float um = 1 - tt;
          uniform float nx = um * um * h->ax + 2 * um * tt * h->qx + tt * tt * h->bx, ny = um * um * h->ay + 2 * um * tt * h->qy + tt * tt * h->by;
          uniform float ex = nx - ox, ey = ny - oy; uniform float il = 1.0f / max(ex * ex + ey * ey, 1e-12f);
          float px = q.x - ox, py = q.y - oy; float hh = sat((px * ex + py * ey) * il);
          best = min(best, sq(px - ex * hh) + sq(py - ey * hh)); ox = nx; oy = ny;
        }
        best = sqrt(best);
        float core = 1.0f - sstep(0.00275f - G.px * 0.6f, 0.00275f + G.px * 0.6f, best), glow = 0.44f * exp(-sq(best / 0.0125f));
        thr = max(thr, h->a * (core * (0.65f + 0.7f * (fbm3(q * 38.0f + G.seed) + 0.5f)) + glow * (0.15f + 0.45f * G.m1[3])));
      }
    }
    /* optical depth and hiding colour */
    for (uniform int k = 0; k < maps; k++) {
      uniform float * uniform o = out + (uniform int64)k * N * N * 8;
      int ix = (yi * N + xi) * 8;
      v3 T = V3(clamp(A[k].T.x, 1e-5f, 1.0f), clamp(A[k].T.y, 1e-5f, 1.0f), clamp(A[k].T.z, 1e-5f, 1.0f));
      v3 J = A[k].S / V3(max(1.0f - T.x, 1e-4f), max(1.0f - T.y, 1e-4f), max(1.0f - T.z, 1e-4f));
      #pragma ignore warning(perf)
      o[ix] = -log(T.x);
      #pragma ignore warning(perf)
      o[ix + 1] = -log(T.y);
      #pragma ignore warning(perf)
      o[ix + 2] = -log(T.z);
      #pragma ignore warning(perf)
      o[ix + 3] = J.x;
      #pragma ignore warning(perf)
      o[ix + 4] = J.y;
      #pragma ignore warning(perf)
      o[ix + 5] = J.z;
      #pragma ignore warning(perf)
      o[ix + 6] = ht[k];
      #pragma ignore warning(perf)
      o[ix + 7] = thr;
    }
  }
}

/* relief: thick pigment catches the light on one side, as in the app; written into channel 6 of the first map */
export void relief_rows(uniform float o[], uniform int N, uniform int maps, uniform float hw, uniform int y0, uniform int y1, uniform float ht[], uniform float amt, uniform int stage) {
  uniform float L = sqrt(0.45f * 0.45f + 0.55f * 0.55f + 0.7f * 0.7f), lx = -0.45f / L, ly = -0.55f / L, lz = 0.7f / L, sc = N / (2 * hw);
  if (stage == 0) {
    foreach (y = y0 ... y1, x = 0 ... N) { float h = 0; for (uniform int k = 0; k < maps; k++) {
      #pragma ignore warning(perf)
      h += o[((uniform int64)k * N * N + y * N + x) * 8 + 6]; } ht[y * N + x] = h; }
    return;
  }
  foreach (y = y0 ... y1, x = 0 ... N) {
    int xa = max(x - 1, 0), xb = min(x + 1, N - 1), ya = max(y - 1, 0), yb = min(y + 1, N - 1);
    #pragma ignore warning(perf)
    float gx = (ht[y * N + xb] - ht[y * N + xa]) * 0.5f * sc * 0.0035f;
    #pragma ignore warning(perf)
    float gy = (ht[yb * N + x] - ht[ya * N + x]) * 0.5f * sc * 0.0035f;
    float g = sqrt(gx * gx + gy * gy); float f = select(g > 0.35f, 0.35f / g, 1.0f); gx *= f; gy *= f;
    float il = rsqrt(gx * gx + gy * gy + 1.0f); float dn = (-gx * lx - gy * ly + lz) * il;
    #pragma ignore warning(perf)
    o[(y * N + x) * 8 + 6] = mixf(1.0f, dn / lz, amt);
  }
}

/* lifted rings: each ring becomes a body of liquid with round sides; channel 6 is its thickness (0 to 1) */
export void film_cov(uniform const float o[], uniform float h[], uniform int N, uniform int y0, uniform int y1) {
  foreach (y = y0 ... y1, x = 0 ... N) {
    #pragma ignore warning(perf)
    float v = o[(y * N + x) * 8 + 6]; h[y * N + x] = sat(v * 4.0f);
  }
}
export void film_body(uniform float o[], uniform const float h[], uniform int N, uniform int y0, uniform int y1, uniform float lo, uniform float hi) {
  foreach (y = y0 ... y1, x = 0 ... N) {
    float t = sat((h[y * N + x] - lo) / (hi - lo)); int i = (y * N + x) * 8;
    #pragma ignore warning(perf)
    o[i + 6] = sqrt(t * (2.0f - t));
  }
}
