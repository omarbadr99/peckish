#include "common.isph"
/* The film camera: a small ray tracer for one kind of object, a glass dish of liquid on a white table.
   Glass wall, water surface with waves, pigment as a coloured volume, beads, lifted ring layers, soft studio light, lens blur. */
struct Cam { float o[3], r[3], u[3], f[3], th; };
struct Lamp { float d[3], a[3], b[3], hw, hh, soft, power; };
struct Ball { float x0, y0, z0, x1, y1, z1, r; int kind; };
struct Film { float z, h, a, dx, dy; int map; };
struct DishU {
  float x0, y0, x1, y1, s, sx, sy, seed;
  const float * uniform map; const float * uniform mapB; const float * uniform wave;
  float mcx, mcy, mh; int mn, nz;
  float fx, fy, fr, fw;
  float wamp; int wn;
  float bg[3], bgB[3], thS[3], thJ[3], thSB[3], thJB[3];
  int nb; Ball b[8];
  int nf; Film film[4]; const float * uniform fmap; int fn; float fcx, fcy, fhw;
  float ox, oy;
};
/* the drop: a round body of liquid read from a (radius, height) table of distances, a glass tip, a pearl */
struct Zone { int on, nr, nz; float ax, ay, rb, ra, tz0, z1, dx, zt, ro, ri, tp, mk; Ball b; const float * uniform p0; const float * uniform p1; };
/* dye in the water: a block of cells, each with amount, hue (0 protein ... 3 fiber), and how much light arrives from above and from below */
struct Dye { int on, nx, ny, nz, steps; float cx, cy, hw, hy, z0, z1, k, amb, top, bot, sha; float S[12], J[12], F_[3]; const unsigned int32 * uniform m; };
/* thin round glass slips, one stain on each; listed from the highest down */
struct Slip { float z, a; int map; };
struct Frame {
  Cam c0, c1;
  int W, H, spp, seed;
  float lens, focus, expo, H0, zw, zf, menis, caus, kx, ky, kz, ksoft, spread, tableK, vign, slices, par, wallTint, room0, room1, room2, wet, sheet, cast, filmk, bend, horizon, glare;
  int nl; Lamp l[8];
  int ndrop; int nfly; Ball fly[24]; const float * uniform bn;
  float tfx, tfy, panel, panelS, panelD, aoK, floorK; int fsteps;
  Zone z;
  Dye dye;
  int ns, sn; float sr, sh, shw, pearl, shadeK, slipE; Slip sl[4]; const float * uniform sm;
};
static const uniform float RI = 0.958f, RC = 0.979f, RW2 = 0.021f;
static const uniform float NG0 = 1.50f, NW = 1.333f;

static inline unsigned int hashu(unsigned int x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline float u01(unsigned int h) { return (h >> 8) * (1.0f / 16777216.0f); }

/* studio: a white room with darker sides, so glass gets edges, and soft boxes above */
static v3 env(uniform const Frame &F, v3 d, uniform float dim = 1.0f) {
  float el = d.z;
  float base = mixf(F.room0, F.room1, sstep(-0.02f, 0.55f, el));
  base = mixf(base, F.room2, sstep(0.55f, 1.0f, el));
  base *= dim; float add = 0;
  for (uniform int i = 0; i < F.nl; i++) {
    uniform const Lamp * uniform l = &F.l[i];
    float c = d.x * l->d[0] + d.y * l->d[1] + d.z * l->d[2];
    cif (c > 0.15f) {
      float ic = 1.0f / c;
      float u = abs(d.x * l->a[0] + d.y * l->a[1] + d.z * l->a[2]) * ic, v = abs(d.x * l->b[0] + d.y * l->b[1] + d.z * l->b[2]) * ic;
      float g = 1.0f - 0.55f * sat(sq(u / l->hw) + sq(v / l->hh)); add += l->power * g * (1.0f - sstep(l->hw - l->soft, l->hw + l->soft, u)) * (1.0f - sstep(l->hh - l->soft, l->hh + l->soft, v));
    }
  }
  float e = base + add;
  return V3(e * 0.985f, e * 0.995f, e);
}
static v3 envWet(uniform const Frame &F, v3 d, float slope) {
  float el = d.z; float base = mixf(F.room0, F.room1, sstep(-0.02f, 0.55f, el)); base = mixf(base, F.room2, sstep(0.55f, 1.0f, el)) * F.wet;
  base += F.horizon * (1.0f - sstep(0.10f, 0.52f, el)); float add = 0, g0 = mixf(F.glare, 1.0f, sstep(0.05f, 0.34f, slope));
  for (uniform int i = 0; i < min(F.nl, 2); i++) {
    uniform const Lamp * uniform l = &F.l[i]; float c = d.x * l->d[0] + d.y * l->d[1] + d.z * l->d[2];
    cif (c > 0.15f) {
      float ic = 1.0f / c; float u = abs(d.x * l->a[0] + d.y * l->a[1] + d.z * l->a[2]) * ic, v = abs(d.x * l->b[0] + d.y * l->b[1] + d.z * l->b[2]) * ic;
      float g = 1.0f - 0.55f * sat(sq(u / l->hw) + sq(v / l->hh)); uniform float so = l->soft * 4.5f; add += 0.8f * g0 * l->power * g * (1.0f - sstep(l->hw - so, l->hw + so, u)) * (1.0f - sstep(l->hh - so, l->hh + so, v));
    }
  }
  float e = base + add; return V3(e * 0.985f, e * 0.995f, e);
}
static inline float fresnel(float ci, float n1, float n2) {
  float r = n1 / n2; float s2 = r * r * (1.0f - ci * ci); float ct = sqrt(max(0.0f, 1.0f - s2));
  float a = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct + 1e-9f), b = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci + 1e-9f);
  return select(s2 >= 1.0f, 1.0f, 0.5f * (a * a + b * b));
}
/* bilinear reads */
struct Tex8 { v3 s, j; float ht, th; };
static inline Tex8 readMap(uniform const DishU * uniform D, const uniform float * uniform m, float x, float y, uniform float bgk = 1.0f) {
  uniform float inv = D->mn / (2.0f * D->mh);
  float fx = (x - (D->mcx - D->mh)) * inv - 0.5f, fy = (y - (D->mcy - D->mh)) * inv - 0.5f;
  Tex8 R; R.s = V3(D->bg[0], D->bg[1], D->bg[2]) * bgk; R.j = V3(0, 0, 0); R.ht = 1; R.th = 0;
  bool inside = fx > -1.0f && fy > -1.0f && fx < D->mn && fy < D->mn;
  fx = clamp(fx, 0.0f, D->mn - 1.001f); fy = clamp(fy, 0.0f, D->mn - 1.001f);
  int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy;
  int i0 = (iy * D->mn + ix) * 8, i1 = i0 + D->mn * 8;
  float w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
  cif (inside) {
    float v[8];
    #pragma ignore warning(perf)
    for (uniform int k = 0; k < 8; k++) v[k] = m[i0 + k] * w00 + m[i0 + 8 + k] * w10 + m[i1 + k] * w01 + m[i1 + 8 + k] * w11;
    R.s = V3(v[0], v[1], v[2]); R.j = V3(v[3], v[4], v[5]); R.ht = v[6]; R.th = v[7];
  }
  return R;
}
static inline Tex8 readMap3(uniform const DishU * uniform D, const uniform float * uniform m, int zi, float x, float y) {
  uniform float inv = D->mn / (2.0f * D->mh); uniform int64 lay = (uniform int64)D->mn * D->mn * 8;
  float fx = (x - (D->mcx - D->mh)) * inv - 0.5f, fy = (y - (D->mcy - D->mh)) * inv - 0.5f;
  Tex8 R; uniform float bk = 1.0f / D->nz; R.s = V3(D->bg[0], D->bg[1], D->bg[2]) * bk; R.j = V3(0, 0, 0); R.ht = 1; R.th = 0;
  bool inside = fx > -1.0f && fy > -1.0f && fx < D->mn && fy < D->mn;
  fx = clamp(fx, 0.0f, D->mn - 1.001f); fy = clamp(fy, 0.0f, D->mn - 1.001f);
  int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy;
  int i0 = (iy * D->mn + ix) * 8, i1 = i0 + D->mn * 8;
  float w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
  cif (inside) {
    float v[6];
    foreach_unique (l in zi) {
      uniform const float * uniform q = m + lay * l;
      #pragma ignore warning(perf)
      for (uniform int k = 0; k < 6; k++) v[k] = q[i0 + k] * w00 + q[i0 + 8 + k] * w10 + q[i1 + k] * w01 + q[i1 + 8 + k] * w11;
    }
    R.s = V3(v[0], v[1], v[2]); R.j = V3(v[3], v[4], v[5]);
  }
  return R;
}
struct Wav { float gx, gy, lap, h; };
static inline Wav readWave(uniform const DishU * uniform D, float x, float y) {
  Wav R; R.gx = 0; R.gy = 0; R.lap = 0; R.h = 0;
  if (D->wn > 0) {
    uniform int n = D->wn; uniform float inv = n / 2.0f;
    float fx = clamp((x + 1.0f) * inv - 0.5f, 0.0f, n - 1.001f), fy = clamp((y + 1.0f) * inv - 0.5f, 0.0f, n - 1.001f);
    int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy;
    int i0 = (iy * n + ix) * 4, i1 = i0 + n * 4;
    float w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
    float v[4]; uniform const float * uniform m = D->wave;
    #pragma ignore warning(perf)
    for (uniform int k = 0; k < 4; k++) v[k] = (m[i0 + k] * w00 + m[i0 + 4 + k] * w10 + m[i1 + k] * w01 + m[i1 + 4 + k] * w11) * D->wamp;
    float ed = 1.0f - sstep(0.905f, 0.945f, sqrt(x * x + y * y));
    /* a floating bead pushes the water aside: no ripples where the bead is */
    for (uniform int i = 0; i < D->nb; i++) {
      uniform const Ball * uniform b = &D->b[i]; if (b->z1 - b->r > 0.10f) continue;
      ed *= sstep(b->r * 0.80f, b->r * 1.75f, sqrt(sq(x - b->x1) + sq(y - b->y1)));
    }
    R.gx = v[0] * ed; R.gy = v[1] * ed; R.lap = v[2] * ed; R.h = v[3] * mixf(0.6f, 1.0f, ed);
  }
  R.gx += D->sx; R.gy += D->sy; R.h += D->sx * x + D->sy * y;
  /* the liquid is shallow: big swings ease off before they reach the floor */
  float q = R.h * (1.0f / 0.038f), k = 1.0f / sqrt(1.0f + q * q); R.h *= k; k = k * k * k; R.gx *= k; R.gy *= k; R.lap *= k;
  return R;
}
/* water climbs a little at the glass and at every bead */
static inline void meniscus(uniform const Frame &F, uniform const DishU * uniform D, float x, float y, float &h, float &gx, float &gy) {
  float r = sqrt(x * x + y * y) + 1e-6f;
  float e = F.menis * exp(-max(RI - r, 0.0f) / 0.020f); h += e; float k = e / 0.020f / r; gx += x * k; gy += y * k;
  for (uniform int i = 0; i < D->nb; i++) {
    uniform const Ball * uniform b = &D->b[i];
    uniform float dz = F.zw - b->z1; uniform float rc = b->r * b->r - dz * dz; if (rc <= 0) continue;
    rc = sqrt(rc);
    float dx = x - b->x1, dy = y - b->y1; float d2 = dx * dx + dy * dy;
    cif (d2 < 0.02f) { float d = sqrt(d2) + 1e-6f; float q = 0.55f * F.menis * exp(-max(d - rc, 0.0f) / 0.011f); h += q; float kk = -q / 0.011f / d; gx += dx * kk; gy += dy * kk; }
  }
}
/* height of the water above its rest level, with its slope */
static inline float surf(uniform const Frame &F, uniform const DishU * uniform D, v3 p, float &gx, float &gy) {
  Wav w = readWave(D, p.x, p.y); float h = w.h; gx = w.gx; gy = w.gy; meniscus(F, D, p.x, p.y, h, gx, gy); return h;
}
/* the light that reaches a point: key light with soft shadows from the beads */
static inline float ballVis(uniform const Ball * uniform b, float t, v3 p, v3 K, uniform float soft) {
  v3 v = V3(mixf(b->x0, b->x1, t) - p.x, mixf(b->y0, b->y1, t) - p.y, mixf(b->z0, b->z1, t) - p.z);
  float a = dot3(v, K); float d2 = max(dot3(v, v) - a * a, 0.0f); float pen = soft * max(a, 0.0f) + 0.0035f;
  float vis = sstep(b->r - pen, b->r + pen, sqrt(d2));
  return select(a > 0.0f, vis, 1.0f);
}
static inline float ballAO(uniform const Ball * uniform b, float t, v3 p) {
  v3 v = V3(mixf(b->x0, b->x1, t) - p.x, mixf(b->y0, b->y1, t) - p.y, mixf(b->z0, b->z1, t) - p.z);
  float d2 = dot3(v, v); float d = sqrt(d2) + 1e-6f;
  return 1.0f - 0.75f * sat(max(v.z, 0.0f) / d * (b->r * b->r) / max(d2, b->r * b->r));
}
/* reads from the lifted-ring maps */
static inline float filmH(uniform const DishU * uniform D, uniform const Film * uniform f, float x, float y) {
  uniform int n = D->fn; uniform float inv = n / (2.0f * D->fhw); uniform const float * uniform m = D->fmap + (uniform int64)f->map * n * n * 8;
  float fx = (x - f->dx - (D->fcx - D->fhw)) * inv - 0.5f, fy = (y - f->dy - (D->fcy - D->fhw)) * inv - 0.5f;
  bool in1 = fx > 0.0f && fy > 0.0f && fx < n - 1.001f && fy < n - 1.001f; float r = 0;
  cif (in1) { int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy; int i0 = (iy * n + ix) * 8 + 6, i1 = i0 + n * 8;
    #pragma ignore warning(perf)
    r = (m[i0] * (1 - ax) + m[i0 + 8] * ax) * (1 - ay) + (m[i1] * (1 - ax) + m[i1 + 8] * ax) * ay; }
  return r;
}
static inline Tex8 filmC(uniform const DishU * uniform D, uniform const Film * uniform f, float x, float y) {
  uniform int n = D->fn; uniform float inv = n / (2.0f * D->fhw); uniform const float * uniform m = D->fmap + (uniform int64)f->map * n * n * 8;
  float fx = clamp((x - f->dx - (D->fcx - D->fhw)) * inv - 0.5f, 0.0f, n - 1.001f), fy = clamp((y - f->dy - (D->fcy - D->fhw)) * inv - 0.5f, 0.0f, n - 1.001f);
  int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy; int i0 = (iy * n + ix) * 8, i1 = i0 + n * 8;
  float w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay; float v[7];
  #pragma ignore warning(perf)
  for (uniform int k = 0; k < 7; k++) v[k] = m[i0 + k] * w00 + m[i0 + 8 + k] * w10 + m[i1 + k] * w01 + m[i1 + 8 + k] * w11;
  Tex8 R; R.s = V3(v[0], v[1], v[2]); R.j = V3(v[3], v[4], v[5]); R.ht = v[6]; R.th = 0; return R;
}
/* colour the lifted rings let through towards a point below them */
static v3 filmLight(uniform const DishU * uniform D, v3 p, v3 K) {
  v3 T = V3(1, 1, 1), one = V3(1, 1, 1);
  for (uniform int i = 0; i < D->nf; i++) {
    uniform const Film * uniform s = &D->film[i]; if (s->a <= 0.0f) continue;
    cif (s->z > p.z + 0.02f) {
      float t = (s->z - p.z) / K.z; Tex8 m = filmC(D, s, p.x + K.x * t, p.y + K.y * t);
      v3 e = exp3(m.s * (-s->a * m.ht)); T = T * (e + m.j * (one - e));
    }
  }
  return T;
}
static v3 beadLook(uniform const Frame &F, uniform const DishU * uniform D, uniform const Ball * uniform b, float tm, v3 p, v3 n, v3 under, v3 K) {
  v3 q = n * (0.9f / max(b->r, 0.01f) * 0.045f);
  /* fired-clay grain */
  float g1 = gn(V2(q.x * 9.0f + q.z * 3.1f + b->r * 91.0f, q.y * 9.0f - q.z * 5.3f)), g2 = gn(V2(q.y * 21.0f + q.z * 9.7f, q.x * 21.0f - q.z * 7.7f + 4.0f));
  v3 nn = norm3(n + V3(g1 * 0.10f + g2 * 0.07f, g2 * 0.10f - g1 * 0.07f, 0.0f));
  float w = max((dot3(nn, K) + 0.42f) * (1.0f / 1.42f), 0.0f); float up = 0.5f + 0.5f * nn.z;
  v3 c = V3(0.985f, 0.982f, 0.974f) * (0.50f + 0.17f * up + 0.42f * w * w * (1.6f - 0.6f * w)) * (1.0f + 0.022f * g2);
  c = c + under * (0.20f * sq(1.0f - up));
  v3 h = norm3(K + V3(0, 0, 1));
  if (F.pearl > 0.0f) {                               /* a real pearl: brighter, smooth, with a trace of colour that turns with the view */
    float nv = sat(-(n.x * F.c0.f[0] + n.y * F.c0.f[1] + n.z * F.c0.f[2])), w1 = sat((dot3(n, K) + 0.55f) * (1.0f / 1.55f)), u1 = 0.5f + 0.5f * n.z;
    float b = 0.70f + 0.17f * u1 + 0.17f * w1 * w1 - 0.10f * sq(1.0f - nv) * (1.0f - u1); v3 q = V3(b * (1.0f + 0.022f * sin(7.0f * nv + 2.0f * u1)), b * (1.0f + 0.006f * sin(9.0f * nv + 1.0f)), b * (1.006f + 0.026f * cos(6.0f * nv - 2.5f * u1)));
    q = q + under * (0.10f * sq(1.0f - u1)) + V3(1, 1, 1) * (0.16f * pow(max(dot3(n, h), 0.0f), 60.0f) + 0.05f * pow(max(dot3(n, h), 0.0f), 9.0f)); return mix3(c, q, F.pearl);
  }
  c = c + V3(1, 1, 1) * (0.07f * pow(max(dot3(n, h), 0.0f), 48.0f));
  return c;
}
/* white table with the dish's contact shadow and the coloured light that falls through it */
static v3 table(uniform const Frame &F, uniform const DishU D[], uniform const int cand[], uniform int nc, v3 P, float tm, float u1, float u2) {
  float ao = 1.0f; v3 key = V3(1, 1, 1);
  v3 K = V3(F.kx + (u1 - 0.5f) * F.spread, F.ky + (u2 - 0.5f) * F.spread, F.kz); K = K / K.z;
  for (uniform int c = 0; c < nc; c++) {
    uniform const DishU * uniform d = &D[cand[c]];
    float x = (P.x - mixf(d->x0, d->x1, tm)) / d->s, y = (P.y - mixf(d->y0, d->y1, tm)) / d->s;
    float r2 = x * x + y * y;
    cif (r2 < 4.4f) {
      float r = sqrt(r2), e = max(r - 1.0f, 0.0f);
      ao *= 1.0f - F.aoK * (0.34f * exp(-e / 0.013f) + 0.17f * exp(-e / 0.085f) + 0.045f * exp(-e / 0.34f));
      /* key light on its way through the dish */
      float A = K.x * K.x + K.y * K.y, B = x * K.x + y * K.y, C = r2 - 1.0f, disc = B * B - A * C;
      cif (disc > 0.0f) {
        float sq0 = sqrt(disc); float h1a = (-B - sq0) / A, h2a = (-B + sq0) / A;
        float hh = max(h1a, 0.0f);
        cif (h2a > 0.0f && hh < F.H0) {
          v3 tr = V3(0.80f, 0.83f, 0.835f);
          tr = tr * mixf(0.62f, 1.0f, sat(abs(hh - (F.H0 - 0.02f)) / 0.026f));
          cif (hh < F.zw) {
            float zm = 0.5f * (hh + F.zw), m = (F.zw - hh) / (F.zw - F.zf) * 0.75f;
            Tex8 t = readMap(d, d->map, x + K.x * zm, y + K.y * zm, 1.0f / max(d->nz, 1));
            v3 one = V3(1, 1, 1), ex = exp3(t.s * (-m * max(d->nz, 1))); tr = tr * (ex + t.j * (one - ex) * 0.9f);
          }
          key = key * tr;
        }
      }
      if (d->nf > 0) key = key * mix3(V3(1, 1, 1), filmLight(d, V3(x, y, 0), K), F.cast);
    }
    for (uniform int i = 0; i < d->nb; i++) { }
  }
  float kv = 1.0f;
  for (uniform int i = 0; i < F.nfly; i++) { uniform const Ball * uniform b = &F.fly[i]; if (b->kind == 0) kv *= ballVis(b, tm, P, norm3(K), F.ksoft); }
  return (V3(1, 1, 1) * (1.0f - F.tableK) + key * (F.tableK * kv)) * ao;
}
static inline float sdWall(uniform const Frame &F, float r, float z, float &nr, float &nz) {
  float a = r - RC, b = max(z - (F.H0 - RW2), 0.0f); float l = sqrt(a * a + b * b) + 1e-9f; nr = a / l; nz = b / l; return l - RW2;
}
/* pigment and liquid along a straight path inside the water */
static void water(uniform const Frame &F, uniform const DishU * uniform D, v3 o, v3 d, float t, float u, v3 &thr, v3 &L, float shade) {
  uniform float dep = F.zw - F.zf;
  /* veils: each depth of pigment is a soft sheet, so detail stays crisp and shifts with the view */
  Wav wv = readWave(D, o.x, o.y); uniform int nz = D->nz; float ob = min(1.0f / max(abs(d.z), 0.2f), 2.6f); bool dn = d.z < 0.0f;
  float idz = 1.0f / select(abs(d.z) < 1e-5f, 1e-5f, d.z); float dl = clamp(dep + wv.h, 0.35f * dep, 2.0f * dep);
  for (uniform int k = 0; k < nz; k++) {
    int zi = select(dn, nz - 1 - k, k);
    float zz = F.zf + dl * ((zi + 0.5f + (u - 0.5f) * F.sheet) / nz); float ts = (zz - o.z) * idz;
    cif (ts > -1e-4f && ts <= t) {
      float px = o.x + d.x * ts, py = o.y + d.y * ts; float lag = max(1.0f - px * px - py * py, 0.0f); px -= wv.gx * F.par + D->ox * lag; py -= wv.gy * F.par + D->oy * lag;
      Tex8 m = readMap3(D, D->map, zi, px, py);
      if (D->mapB != NULL) {
        float dd = sqrt(sq(px - D->fx) + sq(py - D->fy)); float an = gn(V2(px, py) * 5.0f + D->seed) * 0.10f + gn(V2(px, py) * 17.0f + D->seed) * 0.03f;
        float w = 1.0f - sstep(D->fr - D->fw, D->fr + D->fw, dd + an);
        cif (w > 0.0f) { Tex8 b = readMap3(D, D->mapB, zi, px, py); m.s = mix3(m.s, b.s, w); m.j = mix3(m.j, b.j, w); }
      }
      v3 one = V3(1, 1, 1), ex = exp3(m.s * (-ob));
      L = L + thr * m.j * (one - ex) * shade; thr = thr * ex;
    }
  }
  /* the thread lies just under the surface */
  float zt = F.zf + dl * 0.72f; float ts = (zt - o.z) / select(abs(d.z) < 1e-5f, 1e-5f, d.z);
  cif (ts > 0.0f && ts <= t) {
    float qx = o.x + d.x * ts, qy = o.y + d.y * ts; float lag = max(1.0f - qx * qx - qy * qy, 0.0f); Tex8 tq = readMap(D, D->map, qx - D->ox * lag, qy - D->oy * lag); float a = tq.th;
    v3 S = V3(D->thS[0], D->thS[1], D->thS[2]), J = V3(D->thJ[0], D->thJ[1], D->thJ[2]), one = V3(1, 1, 1);
    if (D->mapB != NULL) { float w = 1.0f - sstep(D->fr - D->fw, D->fr + D->fw, sqrt(sq(o.x - D->fx) + sq(o.y - D->fy))); S = mix3(S, V3(D->thSB[0], D->thSB[1], D->thSB[2]), w); J = mix3(J, V3(D->thJB[0], D->thJB[1], D->thJB[2]), w); }
    v3 ex = exp3(S * (-a)); L = L + thr * J * (one - ex) * shade; thr = thr * ex;
  }
}
/* ---- dye in the water ------------------------------------------------------------------------------------------- */
static inline void dyeAt(uniform const Dye &Q, v3 p, float &c, float &h, float &up, float &dn) {
  float x = clamp((p.x - Q.cx + Q.hw) * (Q.nx / (2 * Q.hw)) - 0.5f, 0.0f, Q.nx - 1.001f), y = clamp((p.y - Q.cy + Q.hy) * (Q.ny / (2 * Q.hy)) - 0.5f, 0.0f, Q.ny - 1.001f), z = clamp((p.z - Q.z0) * (Q.nz / (Q.z1 - Q.z0)) - 0.5f, 0.0f, Q.nz - 1.001f);
  int i = (int)x, j = (int)y, k = (int)z; float a = x - i, b = y - j, e = z - k; int q = (k * Q.ny + j) * Q.nx + i; c = 0; h = 0; up = 0; dn = 0; float hw = 1e-4f;
  for (uniform int n = 0; n < 8; n++) {
    uniform int o = (n & 1) + ((n >> 1) & 1) * Q.nx + (n >> 2) * Q.nx * Q.ny; float w = ((n & 1) ? a : 1 - a) * ((n & 2) ? b : 1 - b) * ((n & 4) ? e : 1 - e);
    #pragma ignore warning(perf)
    unsigned int32 v = Q.m[q + o];
    float cc = (float)(int)(v & 255); cc = cc * cc * w; c += cc; h += (float)(int)((v >> 8) & 255) * (cc + 0.02f * w); hw += cc + 0.02f * w; up += (float)(int)((v >> 16) & 255) * w; dn += (float)(int)(v >> 24) * w;
  }
  c *= 1.0f / 65025.0f; h = h / hw * (3.0f / 255.0f); up *= 1.0f / 255.0f; dn *= 1.0f / 255.0f;
}
static void dyeMarch(uniform const Frame &F, v3 o, v3 d, float t, float u, v3 &thr, v3 &L) {
  uniform const Dye &Q = F.dye; float ix = 1.0f / select(abs(d.x) < 1e-6f, 1e-6f, d.x), iy = 1.0f / select(abs(d.y) < 1e-6f, 1e-6f, d.y), iz = 1.0f / select(abs(d.z) < 1e-6f, 1e-6f, d.z);
  float ax = (Q.cx - Q.hw - o.x) * ix, bx = (Q.cx + Q.hw - o.x) * ix, ay = (Q.cy - Q.hy - o.y) * iy, by = (Q.cy + Q.hy - o.y) * iy, az = (Q.z0 - o.z) * iz, bz = (Q.z1 - o.z) * iz;
  float t0 = max(max(min(ax, bx), min(ay, by)), max(min(az, bz), 0.0f)), t1 = min(min(max(ax, bx), max(ay, by)), min(max(az, bz), t));
  cif (t1 > t0) {
    uniform int N = Q.steps; float ds = (t1 - t0) / N, s = t0 + ds * u; v3 one = V3(1, 1, 1);
    for (uniform int k = 0; k < N; k++) {
      float c, h, up, dn; dyeAt(Q, o + d * s, c, h, up, dn);
      cif (c > 0.0008f) {
        h = clamp(h, 0.0f, 2.999f); int i = (int)h; float f = h - i; v3 S0, S1, J0, J1;
        #pragma ignore warning(perf)
        S0 = V3(Q.S[i * 3], Q.S[i * 3 + 1], Q.S[i * 3 + 2]); 
        #pragma ignore warning(perf)
        S1 = V3(Q.S[i * 3 + 3], Q.S[i * 3 + 4], Q.S[i * 3 + 5]);
        #pragma ignore warning(perf)
        J0 = V3(Q.J[i * 3], Q.J[i * 3 + 1], Q.J[i * 3 + 2]);
        #pragma ignore warning(perf)
        J1 = V3(Q.J[i * 3 + 3], Q.J[i * 3 + 4], Q.J[i * 3 + 5]);
        v3 ex = exp3(mix3(S0, S1, f) * (-c * Q.k * ds)); L = L + thr * mix3(J0, J1, f) * (one - ex) * (Q.amb + Q.top * up + Q.bot * dn); thr = thr * ex;
      }
      s += ds;
    }
  }
}
/* the dye's own soft shadow on the floor of the dish */
static v3 dyeShade(uniform const Frame &F, v3 p) { float c, h, up, dn; dyeAt(F.dye, p, c, h, up, dn); bool in1 = abs(p.x - F.dye.cx) < F.dye.hw && abs(p.y - F.dye.cy) < F.dye.hy; float a = select(in1, F.dye.sha * (1.0f - up), 0.0f); return V3(1.0f - a * (1.0f - F.dye.F_[0]), 1.0f - a * (1.0f - F.dye.F_[1]), 1.0f - a * (1.0f - F.dye.F_[2])); }
static v3 groundUnder(uniform const DishU * uniform D, float x, float y) { Tex8 t = readMap(D, D->map, x, y, 1.0f / max(D->nz, 1)); v3 one = V3(1, 1, 1), e = exp3(t.s * (-0.8f * max(D->nz, 1))); return e + t.j * (one - e); }

/* a lifted ring met on the way down through air: enter its surface, travel through the coloured liquid, leave bent */
static inline v3 filmN(uniform const DishU * uniform D, uniform const Film * uniform f, v3 p) {
  uniform float e = 0.0022f; float h0 = f->h * 0.5f;
  float gx = (filmH(D, f, p.x + e, p.y) - filmH(D, f, p.x - e, p.y)) * h0 / (2 * e), gy = (filmH(D, f, p.x, p.y + e) - filmH(D, f, p.x, p.y - e)) * h0 / (2 * e);
  return norm3(V3(-gx, -gy, select(p.z >= f->z, 1.0f, -1.0f)));
}
static void oneFilm(uniform const Frame &F, uniform const DishU * uniform D, uniform const Film * uniform f, v3 &o, v3 &d, uniform float zlo, uniform float zhi, float &tmax, float u, v3 &thr, v3 &L, v3 K, bool on, bool &seen) {
    v3 one = V3(1, 1, 1);
    if (f->a <= 0.0f || f->h <= 0.0f) return;
    /* a ring belongs to the air above the dish as soon as its top clears the rim, so it is never cut in two */
    uniform const float top = f->z + f->h * 0.5f; if (zlo >= F.H0 ? top <= zlo : (f->z <= zlo || top > zhi)) return;
    uniform float hh = f->h * 0.5f; uniform bool fine = F.fsteps > 0;
    float idz = select(d.z > 0.0f, 1.0f / max(d.z, 1e-5f), 1.0f / min(d.z, -1e-5f)); float tA = (f->z + hh - o.z) * idz, tB = (f->z - hh - o.z) * idz; float ta = max(min(tA, tB), 0.0f), tz = max(tA, tB);
    bool take = on; if (f->map == 4) take = take && !seen;
    if (fine) {                                       /* seen almost edge-on: only search where the ring can be */
      uniform float rb = D->fhw * 0.92f; float px = o.x - D->fcx, py = o.y - D->fcy, A = d.x * d.x + d.y * d.y + 1e-12f, B = px * d.x + py * d.y, q = B * B - A * (px * px + py * py - rb * rb);
      take = take && q > 0.0f; q = sqrt(max(q, 0.0f)); ta = max(ta, (-B - q) / A); tz = min(tz, (-B + q) / A); take = take && tz > ta;
    } else {
      float cx = o.x + d.x * 0.5f * (ta + tz) - D->fcx, cy = o.y + d.y * 0.5f * (ta + tz) - D->fcy; take = take && d.z < -1e-3f && abs(cx) < D->fhw + 0.1f && abs(cy) < D->fhw + 0.1f;
    }
    cif (take && tz > 0.0f && ta < tmax) {
      uniform int NS = fine ? F.fsteps : 14; float st = (tz - ta) / NS, t = ta + st * u, t0 = ta; bool hit = false, go = true;
      for (uniform int k = 0; k < NS; k++) {
        if (!any(go)) break;
        if (go) { v3 p = o + d * t; if (abs(p.z - f->z) < hh * filmH(D, f, p.x, p.y)) { hit = true; go = false; } else { t0 = t; t += st; if (t > tz) go = false; } }
      }
      cif (hit) {
        for (uniform int k = 0; k < 5; k++) { float tm = 0.5f * (t0 + t); v3 p = o + d * tm; if (abs(p.z - f->z) < hh * filmH(D, f, p.x, p.y)) t = tm; else t0 = tm; }
        cif (t < tmax) {
          v3 p = o + d * t; v3 n = filmN(D, f, p); float ci = -dot3(d, n); if (ci < 0.0f) ci = 0.02f; ci = clamp(ci, 0.02f, 1.0f);
          float fr = fresnel(ci, 1.0f, NW) * F.filmk; v3 rf = d + n * (2.0f * ci);
          v3 e = V3(0.80f, 0.83f, 0.85f); if (rf.z > 0.0f) { float sl = sqrt(n.x * n.x + n.y * n.y); e = envWet(F, norm3(rf), sl) * mixf(0.40f, 1.0f, sstep(0.05f, 0.5f, sl)); }
          L = L + thr * e * fr; thr = thr * (1.0f - fr);
          float eta = 1.0f / NW; float k2 = 1.0f - eta * eta * (1.0f - ci * ci);
          v3 di = norm3(d * eta + n * (eta * ci - sqrt(max(k2, 0.0f))));
          /* inside */
          uniform float sq = f->h * 0.42f; float s = sq * (0.4f + 0.6f * u), s0 = 0; bool in2 = true;
          for (uniform int k = 0; k < 14; k++) {
            if (!any(in2)) break;
            if (in2) { v3 q = p + di * s; if (abs(q.z - f->z) < hh * filmH(D, f, q.x, q.y)) { s0 = s; s += sq; } else in2 = false; }
          }
          for (uniform int k = 0; k < 4; k++) { float sm = 0.5f * (s0 + s); v3 q = p + di * sm; if (abs(q.z - f->z) < hh * filmH(D, f, q.x, q.y)) s0 = sm; else s = sm; }
          v3 q = p + di * s0; v3 mid = p + di * (s0 * 0.5f);
          Tex8 m = filmC(D, f, mid.x, mid.y);
          v3 li = filmLight(D, V3(mid.x, mid.y, f->z + hh), K) * 0.40f + one * 0.60f;
          v3 ex = exp3(m.s * (-f->a * min(s0 / f->h, 2.5f)));
          L = L + thr * m.j * (one - ex) * li; thr = thr * ex;
          v3 n2 = filmN(D, f, q); float c2 = dot3(di, n2); v3 out = di;
          cif (c2 > 0.0f) { float k3 = 1.0f - NW * NW * (1.0f - c2 * c2); if (k3 > 0.0f) out = norm3(di * NW - n2 * (NW * c2 - sqrt(k3))); else out = norm3(di - n2 * (2.0f * c2)); }
          o = q + out * 1e-3f; d = out; tmax -= t; seen = true;
        }
      }
    }
}
/* rings are listed from the highest down: a ray going down meets them in that order, a ray going up the other way round */
static void lifted(uniform const Frame &F, uniform const DishU * uniform D, v3 &o, v3 &d, uniform float zlo, uniform float zhi, float tmax, float u, v3 &thr, v3 &L, v3 K, bool on, bool &seen) {
  bool up = d.z > 0.0f;
  for (uniform int i = 0; i < D->nf; i++) oneFilm(F, D, &D->film[i], o, d, zlo, zhi, tmax, u, thr, L, K, on && !up, seen);
  if (F.fsteps > 0) for (uniform int i = D->nf - 1; i >= 0; i--) oneFilm(F, D, &D->film[i], o, d, zlo, zhi, tmax, u, thr, L, K, on && up, seen);
}
static inline float hitBall(uniform const Ball * uniform b, float tm, v3 o, v3 d) {
  v3 c = V3(mixf(b->x0, b->x1, tm) - o.x, mixf(b->y0, b->y1, tm) - o.y, mixf(b->z0, b->z1, tm) - o.z);
  float a = dot3(c, d); float q = b->r * b->r - (dot3(c, c) - a * a);
  float t = a - sqrt(max(q, 0.0f));
  return select(q > 0.0f && t > 1e-5f, t, 1e9f);
}
static inline v3 ballN(uniform const Ball * uniform b, float tm, v3 p) { return (p - V3(mixf(b->x0, b->x1, tm), mixf(b->y0, b->y1, tm), mixf(b->z0, b->z1, tm))) / b->r; }

/* a flying droplet of water bends the ray and lets it carry on */
static inline void throughDrop(uniform const Frame &F, uniform const Ball * uniform b, float tm, float t, v3 &o, v3 &d, v3 &thr, v3 &L) {
  v3 p = o + d * t; v3 n = ballN(b, tm, p); float ci = clamp(-dot3(d, n), 0.01f, 1.0f); float fr = fresnel(ci, 1.0f, NW); v3 rf = d + n * (2.0f * ci);
  v3 e = V3(0.85f, 0.88f, 0.9f); if (rf.z > 0.0f) e = env(F, norm3(rf), 0.7f);
  L = L + thr * e * fr; thr = thr * (1.0f - fr);
  float eta = 1.0f / NW; v3 di = norm3(d * eta + n * (eta * ci - sqrt(max(1.0f - eta * eta * (1.0f - ci * ci), 0.0f))));
  float ch = -2.0f * dot3(di, n) * b->r; v3 q = p + di * ch; v3 n2 = ballN(b, tm, q); float c2 = clamp(dot3(di, n2), 0.01f, 1.0f); float k = 1.0f - NW * NW * (1.0f - c2 * c2);
  v3 u = di; if (k > 0.0f) u = norm3(di * NW - n2 * (NW * c2 - sqrt(k)));
  o = q + n2 * 1e-4f; d = u;
}
/* light on the dish floor: key with bead shadows and the glass wall's shadow, plus wave caustics */
static v3 floorLit(uniform const Frame &F, uniform const DishU * uniform D, v3 p, float tm, v3 K, v3 Kw, float u1, float u2) {
  float key = 1.0f, ao = 1.0f;
  for (uniform int i = 0; i < D->nb; i++) { uniform const Ball * uniform b = &D->b[i]; key *= ballVis(b, tm, p, Kw, F.ksoft); ao *= ballAO(b, tm, p); }
  float up = (F.zw - p.z) / Kw.z; float x = p.x + Kw.x * up, y = p.y + Kw.y * up;
  float A = K.x * K.x + K.y * K.y, B = x * K.x + y * K.y, C = x * x + y * y - RI * RI;
  float h = F.zw + (-B + sqrt(max(B * B - A * C, 0.0f))) / A * K.z;
  float rim = sstep(F.H0 + 0.05f, F.H0 - 0.05f, h); key *= 1.0f - 0.22f * rim - 0.25f * exp(-sq((h - F.H0 + 0.01f) / 0.022f));
  Wav w = readWave(D, x, y);
  float ca = clamp(1.0f - F.caus * w.lap, 0.45f, 2.2f);
  float v = (1.0f - F.floorK + F.floorK * key * ca) * ao;
  v3 c = V3(v, v, v);
  if (D->nf > 0) { float a = u1 * 6.2831853f, b = sqrt(u2) * F.spread * 0.9f; v3 Kj = norm3(V3(F.kx + cos(a) * b, F.ky + sin(a) * b, F.kz)); c = c * mix3(V3(1, 1, 1), filmLight(D, p, Kj), F.cast); }
  return c;
}

/* ---- the drop -------------------------------------------------------------------------------------------------- */
/* what a ray sees after glass or water has bent it: a wide white screen behind the subject, a quiet grey room around it */
static v3 screen(uniform const Frame &F, v3 d) {
  float c = d.x * F.c0.f[0] + d.y * F.c0.f[1] + d.z * F.c0.f[2]; float w = sstep(F.panel - F.panelS, F.panel + F.panelS, c);
  v3 e = env(F, d) + V3(F.panelD * 0.94f, F.panelD * 0.98f, F.panelD); if (d.z < 0.0f) e = mix3(V3(0.90f, 0.935f, 0.95f), e, sstep(-0.10f, 0.0f, d.z)); return mix3(e, V3(1, 1, 1), w);
}
/* light that comes through the drop never outshines the white behind it, or it would burn a notch into the drop's edge */
static inline v3 through(uniform const Frame &F, v3 d) { v3 e = screen(F, d); return V3(min(e.x, 0.95f), min(e.y, 0.97f), min(e.z, 0.98f)); }
static inline float zread(uniform const Zone &Z, uniform const float * uniform m, float r, float z) {
  float x = clamp(r / Z.dx - 0.5f, 0.0f, Z.nr - 1.001f), y = clamp((z - Z.tz0) / Z.dx - 0.5f, 0.0f, Z.nz - 1.001f); int ix = (int)x, iy = (int)y; float ax = x - ix, ay = y - iy; int i0 = iy * Z.nr + ix, i1 = i0 + Z.nr;
  #pragma ignore warning(perf)
  float v = (m[i0] * (1 - ax) + m[i0 + 1] * ax) * (1 - ay) + (m[i1] * (1 - ax) + m[i1 + 1] * ax) * ay; return v;
}
/* the same table through a smooth cubic, for the slope of the surface */
static inline void zslope(uniform const Zone &Z, uniform const float * uniform m, float r, float z, float &gr, float &gz) {
  float x = clamp(r / Z.dx - 0.5f, -0.5f, Z.nr - 2.001f), y = clamp((z - Z.tz0) / Z.dx - 0.5f, 1.0f, Z.nz - 2.001f); int ix = (int)floor(x), iy = (int)floor(y); float t = x - ix, s = y - iy;
  float a[4], da[4], b[4], db[4];
  a[0] = (1 - t) * (1 - t) * (1 - t) / 6; a[1] = (3 * t * t * t - 6 * t * t + 4) / 6; a[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6; a[3] = t * t * t / 6; da[0] = -(1 - t) * (1 - t) / 2; da[1] = (3 * t * t - 4 * t) / 2; da[2] = (-3 * t * t + 2 * t + 1) / 2; da[3] = t * t / 2;
  b[0] = (1 - s) * (1 - s) * (1 - s) / 6; b[1] = (3 * s * s * s - 6 * s * s + 4) / 6; b[2] = (-3 * s * s * s + 3 * s * s + 3 * s + 1) / 6; b[3] = s * s * s / 6; db[0] = -(1 - s) * (1 - s) / 2; db[1] = (3 * s * s - 4 * s) / 2; db[2] = (-3 * s * s + 2 * s + 1) / 2; db[3] = s * s / 2;
  gr = 0; gz = 0;
  for (uniform int j = 0; j < 4; j++) { float v = 0, q = 0; int row = clamp(iy - 1 + j, 0, Z.nz - 1) * Z.nr;
    for (uniform int i = 0; i < 4; i++) { int k = ix - 1 + i; k = select(k < 0, -1 - k, k); k = min(k, Z.nr - 1);
      #pragma ignore warning(perf)
      float w = m[row + k]; v += a[i] * w; q += da[i] * w; }
    gr += b[j] * q; gz += db[j] * v; }
}
/* distance to the liquid (negative inside): the simulated body near the axis, the rippled pool further out, the filled bore above */
static inline float zliq(uniform const Frame &F, uniform const DishU * uniform D, uniform const Zone &Z, v3 q, float r, float tm) {
  float f = zread(Z, Z.p0, r, q.z); if (Z.p1 != NULL) f = mixf(f, zread(Z, Z.p1, r, q.z), tm);
  if (r > Z.ra && q.z < F.zw + 0.06f) { float gx, gy; float h = surf(F, D, q, gx, gy); f = mixf(f, q.z - F.zw - h, sstep(Z.ra, Z.rb, r)); }
  /* above the tip the liquid fills the bore and the small gap round the lip; it reaches into the glass so the two always touch */
  uniform float w = 0.5f * (Z.ro - Z.ri); float up = q.z - Z.zt, bore = max(r - (Z.ri + 0.4f * w + Z.tp * 0.8f * max(up, 0.0f)), -up), lip = max(r - (Z.ro - 1e-5f), max(-up, up - 0.9f * w));
  return select(up > 0.0f && r < Z.ro + Z.tp * up, min(bore, lip), min(f, min(bore, lip)));
}
static inline float zglass(uniform const Zone &Z, v3 q, float r, float &gr, float &gz) {
  float up = max(q.z - Z.zt, 0.0f), ro = Z.ro + Z.tp * up, ri = Z.ri + Z.tp * 0.8f * up; float rm = 0.5f * (ro + ri), w = 0.5f * (ro - ri), a = r - rm, b = min(q.z - Z.zt - w, 0.0f); float l = sqrt(a * a + b * b) + 1e-9f; gr = a / l; gz = b / l; return l - w;
}
static void zoneCore(uniform const Frame &F, uniform const DishU * uniform D, v3 &o, v3 &d, v3 &thr, v3 &L, bool &alive, bool &bent, int med, float tm, float u1, float u2, v3 K, v3 Kw, uniform float ng, uniform int depth);
/* the drop and the tip, mirrored in the water */
static v3 zoneMirror(uniform const Frame &F, uniform const DishU * uniform D, v3 p, v3 rf, v3 e, float tm, float u1, float u2, v3 K, v3 Kw, uniform float ng) {
  uniform const Zone &Z = F.z; float ox = p.x - Z.ax, oy = p.y - Z.ay, A = rf.x * rf.x + rf.y * rf.y + 1e-12f, B = ox * rf.x + oy * rf.y, C = ox * ox + oy * oy; uniform const float rc = 0.17f; float q = B * B - A * (C - rc * rc); v3 r = e;
  cif (q > 0.0f && (B < 0.0f || C < rc * rc)) {
    v3 o = p, d = rf, thr = V3(1, 1, 1), L = V3(0, 0, 0); bool al = true, bt = false; float t0 = (-B - sqrt(q)) / A; if (t0 > 0.0f) o = o + d * t0; else o = o + V3(0, 0, 1) * 3e-4f;
    zoneCore(F, D, o, d, thr, L, al, bt, 0, tm, u1, u2, K, Kw, ng, 1); if (!al) r = L; else if (bt) r = L + thr * through(F, d);
  }
  return r;
}
static void zoneCore(uniform const Frame &F, uniform const DishU * uniform D, v3 &o, v3 &d, v3 &thr, v3 &L, bool &alive, bool &bent, int med, float tm, float u1, float u2, v3 K, v3 Kw, uniform float ng, uniform int depth) {
  uniform const Zone &Z = F.z; bool go = alive; v3 pc = V3(mixf(Z.b.x0, Z.b.x1, tm), mixf(Z.b.y0, Z.b.y1, tm), mixf(Z.b.z0, Z.b.z1, tm)); uniform float dep = F.zw - F.zf; uniform const float off = 2.2e-4f; uniform const float rb = depth > 0 ? 0.175f : Z.rb;
  for (uniform int ev = 0; ev < 18; ev++) {
    if (!any(go)) break;
    cif (go) {
      float ox = o.x - Z.ax, oy = o.y - Z.ay, A = d.x * d.x + d.y * d.y + 1e-12f, B = ox * d.x + oy * d.y, C = ox * ox + oy * oy - rb * rb;
      float ts = (-B + sqrt(max(B * B - A * C, 0.0f))) / A, tt = select(d.z > 1e-6f, (Z.z1 - o.z) / max(d.z, 1e-6f), 1e9f), tf = select(d.z < -1e-6f, (F.zf - o.z) / min(d.z, -1e-6f), 1e9f);
      float tend = select(med == 2, min(tf, 2.0f), min(min(ts, tt), tf)); float t = 0, gr = 0, gz = 0, fl = 0; int hit = 0; bool m = true;
      for (uniform int k = 0; k < 110; k++) {
        if (!any(m)) break;
        if (m) {
          v3 q = o + d * t; float r = sqrt(sq(q.x - Z.ax) + sq(q.y - Z.ay)); fl = zliq(F, D, Z, q, r, tm); float fg = zglass(Z, q, r, gr, gz); v3 pv = q - pc; float fp = sqrt(dot3(pv, pv)) - Z.b.r;
          float s = select(med == 1, -fg, min(select(med == 2, -fl, fl), min(fg, fp)));
          if (s < 7e-5f) { hit = select(med == 1 || s == fg, 2, select(s == fp, 3, 1)); m = false; } else { t += max(s, 1.6e-4f); if (t > tend) m = false; }
        }
      }
      if (med == 2) { float len = min(t, tend); thr = thr * exp3(V3(D->bg[0], D->bg[1], D->bg[2]) * (-len / dep)); }
      if (med == 1) thr = thr * exp3(V3(-3.2f, -1.5f, -1.2f) * min(t, tend));      /* clear glass is a little cool where it is seen edge on */
      cif (hit == 0) {
        cif (med == 2) { v3 p = o + d * min(tf, 2.0f); L = L + thr * floorLit(F, D, p, tm, K, Kw, u1, u2); alive = false; }
        else cif (med == 1) { L = L + thr * 0.85f; alive = false; }
        else o = o + d * tend;
        go = false;
      } else cif (hit == 3) {
        v3 p = o + d * t; v3 n = norm3(p - pc); L = L + thr * beadLook(F, D, &Z.b, tm, p, n, V3(0.90f, 0.95f, 0.97f), K); alive = false; go = false;
      } else cif (hit == 2) {
        v3 p = o + d * t; float r = sqrt(sq(p.x - Z.ax) + sq(p.y - Z.ay)) + 1e-9f; v3 n = V3((p.x - Z.ax) / r * gr, (p.y - Z.ay) / r * gr, gz);
        if (med == 0 && Z.mk > 0.0f) {                                                 /* measuring marks etched on the front of the tip, every fifth one longer */
          float up = p.z - Z.zt - 0.026f, th = atan2(p.x - Z.ax, p.y - Z.ay), k = floor(up / 0.0125f + 0.5f), l = 1.0f - sstep(0.0004f, 0.0009f, abs(up - 0.0125f * k)); int ki = (int)k;
          float end = select(ki % 5 == 0, 0.55f, 0.02f); l = l * sstep(-0.64f, -0.60f, th) * (1.0f - sstep(end, end + 0.04f, th)); if (ki < 0) l = 0.0f; thr = thr * mix3(V3(1, 1, 1), V3(0.42f, 0.57f, 0.64f), Z.mk * l);
        }
        cif (med != 1) {
          float n1 = select(med == 2, NW, 1.0f), ci = clamp(-dot3(d, n), 0.01f, 1.0f), fr = fresnel(ci, n1, ng); L = L + thr * screen(F, norm3(d + n * (2.0f * ci))) * fr; thr = thr * (1.0f - fr);
          float eta = n1 / ng; d = norm3(d * eta + n * (eta * ci - sqrt(max(1.0f - eta * eta * (1.0f - ci * ci), 0.0f)))); o = p - n * off; med = 1;
        } else {
          v3 q = p + n * 4e-4f; float rq = sqrt(sq(q.x - Z.ax) + sq(q.y - Z.ay)); bool wet = zliq(F, D, Z, q, rq, tm) < 0.0f; float n2 = select(wet, NW, 1.0f), ci = clamp(dot3(d, n), 0.01f, 1.0f), eta = ng / n2, k2 = 1.0f - eta * eta * (1.0f - ci * ci);
          cif (k2 <= 0.0f) { d = norm3(d - n * (2.0f * ci)); o = p - n * off; }
          else { float fr = fresnel(ci, ng, n2); L = L + thr * (fr * 0.8f); thr = thr * (1.0f - fr); d = norm3(d * eta - n * (eta * ci - sqrt(k2))); o = p + n * off; med = select(wet, 2, 0); }
        }
        bent = true;
      } else {
        v3 p = o + d * t; float r = sqrt(sq(p.x - Z.ax) + sq(p.y - Z.ay)) + 1e-9f; float a0, b0; zslope(Z, Z.p0, r, p.z, a0, b0);
        if (Z.p1 != NULL) { float a1, b1; zslope(Z, Z.p1, r, p.z, a1, b1); a0 = mixf(a0, a1, tm); b0 = mixf(b0, b1, tm); }
        float il = rsqrt(max(a0 * a0 + b0 * b0, 1e-12f)); v3 n = V3((p.x - Z.ax) / r * a0 * il, (p.y - Z.ay) / r * a0 * il, b0 * il);
        if (p.z > Z.zt + 1e-4f) n = V3((p.x - Z.ax) / r, (p.y - Z.ay) / r, 0);
        if (r > Z.ra) { float gx, gy; float h = surf(F, D, p, gx, gy); n = norm3(mix3(n, norm3(V3(-gx, -gy, 1.0f)), sstep(Z.ra, Z.rb, r))); }
        cif (med == 0) {
          float ci = -dot3(d, n); if (ci < 0.02f) n = norm3(n - d * (0.03f - ci)); ci = clamp(-dot3(d, n), 0.02f, 1.0f); float fr = fresnel(ci, 1.0f, NW); v3 rf = d + n * (2.0f * ci);
          bool pool = p.z < F.zw + 0.055f && n.z > 0.35f; v3 e = screen(F, norm3(rf));
          cif (pool) { rf.z = max(rf.z, 0.03f); rf = norm3(rf); e = envWet(F, rf, sqrt(max(1.0f - n.z * n.z, 0.0f)) / max(n.z, 0.1f)); if (depth == 0) e = zoneMirror(F, D, p, rf, e, tm, u1, u2, K, Kw, ng); } else bent = true;
          L = L + thr * e * fr; thr = thr * (1.0f - fr); float eta = 1.0f / NW; d = norm3(d * eta + n * (eta * ci - sqrt(max(1.0f - eta * eta * (1.0f - ci * ci), 0.0f)))); o = p - n * off; med = 2;
        } else {
          float ci = clamp(dot3(d, n), 0.01f, 1.0f), k2 = 1.0f - NW * NW * (1.0f - ci * ci);
          cif (k2 <= 0.0f) { d = norm3(d - n * (2.0f * ci)); o = p - n * off; }
          else { float fr = fresnel(ci, NW, 1.0f); L = L + thr * (fr * 0.7f); thr = thr * (1.0f - fr); d = norm3(d * NW - n * (NW * ci - sqrt(k2))); o = p + n * off; med = 0; }
          bent = true;
        }
      }
    }
  }
  if (go) { L = L + thr * (depth > 0 ? V3(0.9f, 0.93f, 0.94f) : screen(F, d)); alive = false; }
}

/* ---- glass slips ------------------------------------------------------------------------------------------------ */
static inline void stain(uniform const Frame &F, uniform int map, float x, float y, v3 &S, v3 &J) {
  uniform int n = F.sn; uniform float inv = n / (2.0f * F.shw); uniform const float * uniform m = F.sm + (uniform int64)map * n * n * 8; float fx = (x + F.shw) * inv - 0.5f, fy = (y + F.shw) * inv - 0.5f; bool in1 = fx > 0.0f && fy > 0.0f && fx < n - 1.001f && fy < n - 1.001f; S = V3(0, 0, 0); J = V3(0, 0, 0);
  cif (in1) {
    int ix = (int)fx, iy = (int)fy; float ax = fx - ix, ay = fy - iy; int i0 = (iy * n + ix) * 8, i1 = i0 + n * 8; float w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay, v[6];
    #pragma ignore warning(perf)
    for (uniform int k = 0; k < 6; k++) v[k] = m[i0 + k] * w00 + m[i0 + 8 + k] * w10 + m[i1 + k] * w01 + m[i1 + 8 + k] * w11;
    S = V3(v[0], v[1], v[2]); J = V3(v[3], v[4], v[5]);
  }
}
static void slips(uniform const Frame &F, v3 &o, v3 &d, v3 &thr, v3 &L, bool &alive, float tb, float u, uniform float ng) {
  uniform const float Rs = F.sr, hh = F.sh * 0.5f, Rc = Rs - hh; v3 one = V3(1, 1, 1); bool dn = d.z <= 0.0f; float iz = 1.0f / select(abs(d.z) < 1e-5f, select(dn, -1e-5f, 1e-5f), d.z), A = d.x * d.x + d.y * d.y + 1e-12f, B = o.x * d.x + o.y * d.y, q = B * B - A * (o.x * o.x + o.y * o.y - Rs * Rs);
  bool near = alive && q > 0.0f; q = sqrt(max(q, 0.0f)); float c0 = (-B - q) / A, c1 = (-B + q) / A;
  for (uniform int i = 0; i < 2 * F.ns; i++) {
    if (!any(near && alive)) break;
    uniform int k = i < F.ns ? i : 2 * F.ns - 1 - i; uniform const Slip * uniform s = &F.sl[k]; if (s->a <= 0.0f) continue; bool on = near && alive && (i < F.ns ? dn : !dn);
    float tA = (s->z + hh - o.z) * iz, tB = (s->z - hh - o.z) * iz; float t0 = max(max(min(tA, tB), c0), 0.0f), t1 = min(max(tA, tB), c1);
    cif (on && t1 > t0 && t0 < tb) {
      float x0 = o.x + d.x * t0, y0 = o.y + d.y * t0, r0 = sqrt(x0 * x0 + y0 * y0), x1 = o.x + d.x * t1, y1 = o.y + d.y * t1, r1 = sqrt(x1 * x1 + y1 * y1);
      cif (r0 < Rc) {                                  /* through the faces */
        float ci = clamp(abs(d.z), 0.02f, 1.0f), fr = fresnel(ci, 1.0f, ng); fr = 2.0f * fr / (1.0f + fr) * s->a; v3 rf = V3(d.x, d.y, -d.z); v3 e = V3(1.0f - 0.06f * F.slipE, 1.0f - 0.035f * F.slipE, 1.0f - 0.025f * F.slipE); if (rf.z > 0.0f) e = mix3(V3(1, 1, 1), mix3(env(F, rf), V3(1, 1, 1), 0.55f * (1.0f - sstep(0.15f, 0.75f, rf.z))), F.slipE);
        L = L + thr * e * fr; thr = thr * (1.0f - fr); float cg = sqrt(1.0f - (1.0f - ci * ci) / (ng * ng)); v3 S, J; float tm = select(dn, t0, t1); stain(F, s->map, o.x + d.x * tm, o.y + d.y * tm, S, J); v3 ex = exp3(S * (-s->a / cg)); L = L + thr * J * (one - ex) * 0.96f; thr = thr * ex * mix3(one, V3(0.972f, 0.988f, 0.990f), s->a);
        cif (r1 >= Rc) { float g = s->a * 0.42f; L = L + thr * V3(0.62f, 0.76f, 0.80f) * g; thr = thr * (1.0f - g); }       /* leaves through the far edge */
      } else {                                         /* the polished edge: light that has run through the stained glass */
        float v = clamp((o.z + d.z * t0 - s->z) / hh, -1.0f, 1.0f); float cr = sqrt(1.0f - v * v); v3 n = V3(x0 / r0 * cr, y0 / r0 * cr, v); float ci = clamp(-dot3(d, n), 0.03f, 1.0f), fr = fresnel(ci, 1.0f, ng); v3 rf = d + n * (2.0f * ci);
        v3 Sa = V3(0, 0, 0); float len = min(c1 - c0, 1.4f); for (uniform int j = 0; j < 6; j++) { v3 S, J; float t = c0 + len * (j + u) / 6.0f; stain(F, s->map, o.x + d.x * t, o.y + d.y * t, S, J); Sa = Sa + S * (1.0f / 6.0f); }
        v3 gl = exp3(Sa * -1.25f) * V3(0.80f, 0.905f, 0.925f) * (0.66f + 0.34f * cr); float cov = s->a * sat(cr * 3.0f); v3 col = screen(F, norm3(rf)) * fr + gl * (1.0f - fr); L = L + thr * col * cov; thr = thr * (1.0f - cov);
        cif (max(thr.x, max(thr.y, thr.z)) < 0.01f) alive = false;
      }
    }
  }
}

/* everything that can happen to a ray inside one dish, in the dish's own coordinates */
static void dishPath(uniform const Frame &F, uniform const DishU * uniform D, v3 &o, v3 &d, v3 &thr, v3 &L, bool &alive, float tm, float u, float u1, float u2, uniform float ng, v3 K, v3 Kw, bool &seen) {
  int med = 0; bool inn = alive;
  for (uniform int ev = 0; ev < 16; ev++) {
    if (!any(inn)) break;
    cif (inn) {
      cif (med == 0) {
        if (D->nf > 0) {
          float tq = 1e9f; for (uniform int i = 0; i < D->nb; i++) tq = min(tq, hitBall(&D->b[i], tm, o, d));
          lifted(F, D, o, d, F.zw, F.H0, tq, u, thr, L, K, inn && o.x * o.x + o.y * o.y < RI * RI, seen);
        }
        if (F.ndrop > 0) {
          float td = 1e9f; int id = -1; for (uniform int i = 0; i < F.nfly; i++) if (F.fly[i].kind == 1) { float q = hitBall(&F.fly[i], tm, o, d); if (q < td) { td = q; id = i; } }
          float tz = select(d.z < 0.0f, (F.zw - o.z) / min(d.z, -1e-5f), 1e9f), t2 = select(d.z > 0.0f, (F.H0 - o.z) / max(d.z, 1e-5f), 1e9f);
          cif (inn && id >= 0 && td < tz && td < t2) { foreach_unique (q in id) throughDrop(F, &F.fly[q], tm, td, o, d, thr, L); }
        }
        float r2 = o.x * o.x + o.y * o.y, A = d.x * d.x + d.y * d.y + 1e-12f, B = o.x * d.x + o.y * d.y;
        float tOut = (-B + sqrt(max(0.0f, B * B - A * (r2 - 1.001f)))) / A;
        float tTop = select(d.z > 1e-5f, (F.H0 + 2e-4f - o.z) / d.z, 1e9f); float tEnd = min(tOut, tTop);
        float tw = select(d.z < -1e-4f, (F.zw - o.z) / d.z, 1e9f);
        bool direct = r2 < RI * RI && tw < 1e8f && sq(o.x + d.x * tw) + sq(o.y + d.y * tw) < RI * RI;
        float t = tw, nr = 0, nz = 1; int hit = 1;
        cif (!direct) {
          hit = 0; t = 0; bool go = true;
          for (uniform int k = 0; k < 56; k++) {
            if (!any(go)) break;
            if (go) {
              v3 p = o + d * t; float r = sqrt(p.x * p.x + p.y * p.y); float s = sdWall(F, r, p.z, nr, nz);
              if (t >= tw - 1e-6f && r < RI) { hit = 1; go = false; }
              else if (s < 1.2e-4f) { hit = 2; go = false; }
              else if (t > tEnd || p.z < 0.0f) { hit = select(p.z < 0.0f && r < 1.0f, 3, 0); go = false; }
              else { float nt = t + max(s, 1e-4f); t = select(t < tw && nt > tw && r < RI + 0.03f, tw, nt); }
            }
          }
          if (go) hit = 0;
        }
        float gx = 0, gy = 0;
        cif (hit == 1) {
          if (D->wn > 300) {                          /* tall waves seen from low down: walk forward to the first crest in the way */
            float iz = 1.0f / min(d.z, -0.03f); float ta = max((F.zw + 0.046f - o.z) * iz, 0.0f), te = max((F.zw - 0.036f - o.z) * iz, ta); uniform int NS = 22;
            float st = (te - ta) / NS, t0 = ta, tn = te; bool go = true;
            for (uniform int k = 1; k <= NS; k++) {
              if (!any(go)) break;
              if (go) {
                float t1 = ta + st * k; v3 p = o + d * t1; float g = p.z - F.zw - surf(F, D, p, gx, gy);
                if (g < 0.0f) { tn = t1; go = false; } else t0 = t1;
              }
            }
            for (uniform int k = 0; k < 6; k++) { float tm = 0.5f * (t0 + tn); v3 p = o + d * tm; float g = p.z - F.zw - surf(F, D, p, gx, gy); if (g < 0.0f) tn = tm; else t0 = tm; }
            t = 0.5f * (t0 + tn); v3 p = o + d * t; float h = surf(F, D, p, gx, gy);
          } else
          for (uniform int k = 0; k < 4; k++) {
            v3 p = o + d * t; Wav w = readWave(D, p.x, p.y); float h = w.h; gx = w.gx; gy = w.gy; meniscus(F, D, p.x, p.y, h, gx, gy);
            t = mixf(t, max((F.zw + h - o.z) / min(d.z, -0.03f), 0.0f), 0.85f);
          }
        }
        /* beads above the liquid */
        float tb = 1e9f; int ib = -1;
        for (uniform int i = 0; i < D->nb; i++) { float q = hitBall(&D->b[i], tm, o, d); if (q < tb) { tb = q; ib = i; } }
        cif (ib >= 0 && tb < t && hit != 0) {
          v3 p = o + d * tb;
          foreach_unique (q in ib) { v3 n = ballN(&D->b[q], tm, p); L = L + thr * beadLook(F, D, &D->b[q], tm, p, n, groundUnder(D, p.x, p.y), K); }
          inn = false; alive = false;
        } else cif (hit == 0) {
          o = o + d * min(t, tEnd); inn = false;
        } else cif (hit == 1) {
          v3 p = o + d * t;
          v3 n = norm3(V3(-gx, -gy, 1.0f)); float ci = -dot3(d, n);
          if (ci < 0.02f) n = norm3(n + V3(0, 0, 1) * 0.35f); ci = clamp(-dot3(d, n), 0.02f, 1.0f);
          float fr = fresnel(ci, 1.0f, NW);
          v3 rf = d + n * (2.0f * ci); rf.z = max(rf.z, 0.03f); rf = norm3(rf);
          v3 e = envWet(F, rf, sqrt(gx * gx + gy * gy));
          for (uniform int i = 0; i < D->nb; i++) {
            if (D->b[i].z1 < F.zw + 0.02f) continue;
            float q = hitBall(&D->b[i], tm, p, rf);
            cif (q < 1e8f) { v3 pb = p + rf * q; e = beadLook(F, D, &D->b[i], tm, pb, ballN(&D->b[i], tm, pb), groundUnder(D, p.x, p.y), K); }
          }
          if (D->nf > 0) e = e * filmLight(D, p, V3(rf.x, rf.y, max(rf.z, 0.15f)));
          if (F.z.on > 0) e = zoneMirror(F, D, p, rf, e, tm, u1, u2, K, Kw, ng);
          L = L + thr * e * fr; thr = thr * (1.0f - fr);
          float eta = 1.0f / NW, k2 = 1.0f - (1.0f / (NW * NW)) * (1.0f - ci * ci);
          d = norm3(d * eta + n * (eta * ci - sqrt(max(k2, 0.0f)))); o = p; o.z = min(o.z, F.zw + 0.03f); med = 2;
        } else cif (hit == 3) {
          L = L + thr * 0.92f; inn = false; alive = false;
        } else {
          v3 p = o + d * t; float r = sqrt(p.x * p.x + p.y * p.y) + 1e-9f;
          v3 n = V3(p.x / r * nr, p.y / r * nr, nz); float ci = clamp(-dot3(d, n), 0.001f, 1.0f);
          float fr = fresnel(ci, 1.0f, ng); v3 rf = d + n * (2.0f * ci);
          v3 e = V3(0.86f, 0.87f, 0.875f); if (rf.z > 0.0f) e = env(F, norm3(rf));
          L = L + thr * e * fr; thr = thr * (1.0f - fr);
          float eta = 1.0f / ng; float k2 = 1.0f - eta * eta * (1.0f - ci * ci);
          d = norm3(d * eta + n * (eta * ci - sqrt(max(k2, 0.0f)))); o = p - n * 3e-4f; med = 1;
        }
      } else cif (med == 1) {
        float t = 0, nr = 1, nz = 0, r = 1; bool go = true; bool base = false; v3 p = o;
        for (uniform int k = 0; k < 40; k++) {
          if (!any(go)) break;
          if (go) {
            p = o + d * t; r = sqrt(p.x * p.x + p.y * p.y); float s = -sdWall(F, r, max(p.z, 0.0f), nr, nz);
            if (p.z <= 0.0f) { base = true; go = false; }
            else if (s < 1.2e-4f && k > 0) go = false;
            else { float nt = t + max(s, 2e-4f); t = select(d.z < 0.0f, min(nt, -o.z / d.z + 1e-5f), nt); }
          }
        }
        v3 ab = exp3(V3(0.60f, 0.26f, 0.30f) * (-t * F.wallTint)); thr = thr * ab;
        cif (base) { float g = 0.90f; L = L + thr * V3(g, g * 1.01f, g * 1.01f); inn = false; alive = false; }
        else {
          v3 n = V3(p.x / r * nr, p.y / r * nr, nz); float ci = clamp(dot3(d, n), 0.001f, 1.0f);
          Wav ww = readWave(D, p.x * 0.97f, p.y * 0.97f); bool wet = r < RC && p.z <= F.zw + F.menis * 0.8f + ww.h;
          cif (wet && p.z < F.zf) { v3 g = groundUnder(D, p.x * 0.95f, p.y * 0.95f); L = L + thr * g * 0.92f; inn = false; alive = false; }
          else {
            float n2 = select(wet, NW, 1.0f); float eta = ng / n2; float k2 = 1.0f - eta * eta * (1.0f - ci * ci);
            cif (k2 <= 0.0f) { d = norm3(d - n * (2.0f * ci)); o = p - n * 4e-4f; }
            else {
              float fr = fresnel(ci, ng, n2); L = L + thr * (fr * 0.55f); thr = thr * (1.0f - fr);
              d = norm3(d * eta - n * (eta * ci - sqrt(k2))); o = p + n * 4e-4f; med = select(wet, 2, 0);
              if (!wet && r > RC && nz < 0.2f) { inn = false; }
            }
          }
        }
      } else {
        float r2 = o.x * o.x + o.y * o.y, A = d.x * d.x + d.y * d.y + 1e-12f, B = o.x * d.x + o.y * d.y;
        float tc = (-B + sqrt(max(0.0f, B * B - A * (r2 - RI * RI)))) / A;
        Wav wu = readWave(D, o.x, o.y); float tz = select(d.z < 0.0f, (F.zf - o.z) / min(d.z, -1e-5f), (F.zw + 1e-4f + wu.h - o.z) / max(d.z, 1e-5f)); tz = max(tz, 0.0f);
        float tb = 1e9f; int ib = -1;
        for (uniform int i = 0; i < D->nb; i++) { float q = hitBall(&D->b[i], tm, o, d); if (q < tb) { tb = q; ib = i; } }
        float t = min(min(tc, tz), tb);
        float rl = 1.0f; if (d.z < 0.0f) { Tex8 e = readMap(D, D->map, o.x + d.x * tz * 0.5f, o.y + d.y * tz * 0.5f); rl = e.ht; } thr = thr * rl;
        cif (tb <= t) {
          /* the way to a bead is short: colour it by distance, so the part under the surface takes on the ink in front of it */
          v3 q = o + d * (t * 0.5f); Tex8 m = readMap3(D, D->map, D->nz / 2, q.x, q.y); float k = D->nz * min(t * 1.6f / (F.zw - F.zf), 1.5f);
          v3 one = V3(1, 1, 1), ex = exp3(m.s * (-k)); L = L + thr * m.j * (one - ex); thr = thr * ex;
        } else water(F, D, o, d, t, u, thr, L, 1.0f);
        if (F.dye.on > 0) dyeMarch(F, o, d, t, u2, thr, L);
        v3 p = o + d * t;
        cif (tb <= t) {
          foreach_unique (q in ib) { v3 n = ballN(&D->b[q], tm, p); L = L + thr * beadLook(F, D, &D->b[q], tm, p, n, groundUnder(D, p.x, p.y), Kw); }
          inn = false; alive = false;
        } else cif (tz <= tc) {
          cif (d.z < 0.0f) { v3 fl = floorLit(F, D, p, tm, K, Kw, u1, u2); if (F.dye.on > 0) fl = fl * dyeShade(F, p); L = L + thr * fl; inn = false; alive = false; }
          else {
            float ci = clamp(d.z, 0.001f, 1.0f), eta = NW; float k2 = 1.0f - eta * eta * (1.0f - ci * ci);
            cif (k2 <= 0.0f) { d.z = -d.z; o = p; o.z -= 2e-4f; }
            else { d = norm3(d * eta - V3(0, 0, 1) * (eta * ci - sqrt(k2))); o = p; o.z = F.zw + 4e-4f; med = 0; }
          }
        } else {
          float r = sqrt(p.x * p.x + p.y * p.y) + 1e-9f; v3 n = V3(p.x / r, p.y / r, 0); float ci = clamp(dot3(d, n), 0.001f, 1.0f);
          float eta = NW / ng; float k2 = 1.0f - eta * eta * (1.0f - ci * ci);
          d = norm3(d * eta - n * (eta * ci - sqrt(max(k2, 0.0f)))); o = p + n * 4e-4f; med = 1;
        }
      }
    }
  }
  if (inn) { L = L + thr * 0.75f; alive = false; }
}

/* ---- the pearl in deep, still water on a white field ----------------------------------------------------------- */
static v3 field(uniform const Frame &F, v3 d) {                     /* a light box seen through water: white, a breath cooler towards the edges and below */
  float c = 1.0f / max(d.x * F.c0.f[0] + d.y * F.c0.f[1] + d.z * F.c0.f[2], 0.2f), x = (d.x * F.c0.r[0] + d.y * F.c0.r[1] + d.z * F.c0.r[2]) * c / F.c0.th, y = (d.x * F.c0.u[0] + d.y * F.c0.u[1] + d.z * F.c0.u[2]) * c / F.c0.th;
  float r = sqrt(x * x * 0.36f + sq(y - 0.25f)), a = F.shadeK * sstep(0.35f, 1.9f, r); return V3(1.0f - 0.95f * a, 1.0f - 0.50f * a, 1.0f - 0.36f * a);
}
static v3 dyeThrough(uniform const Frame &F, v3 p, v3 d, float u, uniform float far, uniform int N) { v3 th = V3(1, 1, 1), l = V3(0, 0, 0); uniform float ds = far / N; float a = 0; v3 S = V3(0, 0, 0);
  for (uniform int i = 0; i < N; i++) { float c, h, up, dn; v3 q = p + d * (ds * (i + u)); dyeAt(F.dye, q, c, h, up, dn); bool in1 = abs(q.x - F.dye.cx) < F.dye.hw && abs(q.y - F.dye.cy) < F.dye.hy && q.z > F.dye.z0 && q.z < F.dye.z1; c = select(in1, c, 0.0f); h = clamp(h, 0.0f, 2.999f); int j = (int)h; float f = h - j; v3 A, B;
    #pragma ignore warning(perf)
    A = V3(F.dye.S[j * 3], F.dye.S[j * 3 + 1], F.dye.S[j * 3 + 2]);
    #pragma ignore warning(perf)
    B = V3(F.dye.S[j * 3 + 3], F.dye.S[j * 3 + 4], F.dye.S[j * 3 + 5]);
    S = S + mix3(A, B, f) * (c * F.dye.k * ds); }
  return exp3(S * -1.0f); }
static v3 deepShot(uniform const Frame &F, uniform const DishU * uniform D, v3 o, v3 d, float tm, float u1, float u2, float u3, v3 K) {
  v3 L = V3(0, 0, 0), thr = V3(1, 1, 1); float tp = hitBall(&F.fly[0], tm, o, d); bool on = tp < 1e8f;
  if (F.dye.on > 0 && F.dye.nx > 1) dyeMarch(F, o, d, tp, u3, thr, L);
  cif (on) {
    v3 p = o + d * tp, n = ballN(&F.fly[0], tm, p); v3 c = beadLook(F, D, &F.fly[0], tm, p, n, V3(0.92f, 0.95f, 0.97f), K);
    if (F.dye.on > 0 && F.dye.nx > 1) { float ph = 6.2831853f * u1, sr = sqrt(u2), cz = sqrt(1.0f - u2); v3 a = norm3(abs(n.z) < 0.9f ? cross3(n, V3(0, 0, 1)) : cross3(n, V3(1, 0, 0))), b = cross3(n, a); v3 w = n * cz + a * (sr * cos(ph)) + b * (sr * sin(ph)); c = c * mix3(V3(1, 1, 1), dyeThrough(F, p + n * 0.0015f, w, u3, 0.09f, 8), 0.9f); }
    L = L + thr * c;
  } else L = L + thr * field(F, d);
  /* small bubbles: clear, with the dark rim that air has in water */
  for (uniform int i = 1; i < F.nfly; i++) { uniform const Ball * uniform b = &F.fly[i]; if (b->kind != 2) continue;
    v3 q = o - V3(mixf(b->x0, b->x1, tm), mixf(b->y0, b->y1, tm), mixf(b->z0, b->z1, tm)); float B = dot3(q, d), m2 = (dot3(q, q) - B * B) / (b->r * b->r);
    cif (m2 < 1.0f && -B < tp) { float m = sqrt(m2); float k = 1.0f - 0.62f * sstep(0.52f, 0.97f, m) * (1.0f - 0.35f * sstep(0.94f, 1.0f, m)); v3 e = q + d * (-B - sqrt(1.0f - m2) * b->r); float g = exp(-(sq(e.x / b->r + 0.42f) + sq(e.z / b->r - 0.52f)) * 34.0f); L = L * V3(k * 0.97f, mixf(k, 1.0f, 0.10f), mixf(k, 1.0f, 0.16f)) + V3(1, 1, 1) * (0.55f * g); } }
  return L;
}
static v3 radiance(uniform const Frame &F, uniform const DishU D[], uniform const int cand[], uniform int nc, v3 o, v3 d, float tm, float u1, float u2, float u3, uniform float ng) {
  v3 L = V3(0, 0, 0), thr = V3(1, 1, 1); bool alive = true, seen = false; int last = -1;
  v3 K = norm3(V3(F.kx, F.ky, F.kz)); if (F.dye.on == 2) return deepShot(F, &D[0], o, d, tm, u1, u2, u3, K); v3 Kw = V3(K.x / NW, K.y / NW, 0); Kw.z = sqrt(1.0f - Kw.x * Kw.x - Kw.y * Kw.y);
  /* beads still in the air */
  float tb = 1e9f; int ib = -1;
  if (F.ndrop > 0) {
    float td = 1e9f; int id = -1; for (uniform int i = 0; i < F.nfly; i++) if (F.fly[i].kind == 1) { float q = hitBall(&F.fly[i], tm, o, d); if (q < td) { td = q; id = i; } }
    cif (id >= 0 && o.z + d.z * td > F.H0) { foreach_unique (q in id) throughDrop(F, &F.fly[q], tm, td, o, d, thr, L); }
  }
  for (uniform int i = 0; i < F.nfly; i++) if (F.fly[i].kind == 0) { float q = hitBall(&F.fly[i], tm, o, d); if (q < tb) { tb = q; ib = i; } }
  for (uniform int c = 0; c < nc; c++) if (D[cand[c]].nf > 0) lifted(F, &D[cand[c]], o, d, F.H0, 9.0f, tb, u3, thr, L, K, true, seen);
  for (uniform int i = 0; i < 1; i++) if (nc > 0 && D[cand[0]].nf > 0) { tb = 1e9f; ib = -1; for (uniform int j = 0; j < F.nfly; j++) if (F.fly[j].kind == 0) { float q = hitBall(&F.fly[j], tm, o, d); if (q < tb) { tb = q; ib = j; } } }
  bool bent = false;
  if (F.ns > 0) slips(F, o, d, thr, L, alive, tb, u3, ng);
  if (F.z.on > 0) {
    uniform const Zone &Z = F.z; float ox = o.x - Z.ax, oy = o.y - Z.ay, A = d.x * d.x + d.y * d.y + 1e-12f, B = ox * d.x + oy * d.y, q = B * B - A * (ox * ox + oy * oy - Z.rb * Z.rb); float te = (-B - sqrt(max(q, 0.0f))) / A;
    cif (q > 0.0f && B < 0.0f && o.z + d.z * te > F.zw - 0.012f && o.z + d.z * te < Z.z1) { o = o + d * max(te, 0.0f); zoneCore(F, &D[0], o, d, thr, L, alive, bent, 0, tm, u1, u2, K, Kw, ng, 0); }
  }
  for (uniform int k = 0; k < 4; k++) {
    if (!any(alive)) break;
    cif (alive) {
      float t0 = 1e9f; int id = -1;
      for (uniform int c = 0; c < nc; c++) {
        uniform const DishU * uniform q = &D[cand[c]]; uniform float is = 1.0f / q->s;
        float ox = (o.x - mixf(q->x0, q->x1, tm)) * is, oy = (o.y - mixf(q->y0, q->y1, tm)) * is, oz = o.z * is;
        float A = (d.x * d.x + d.y * d.y) + 1e-12f, B = ox * d.x + oy * d.y, C = ox * ox + oy * oy - 1.0f; float disc = B * B - A * C;
        cif (disc > 0.0f && c != last) {
          float s = sqrt(disc); float a = (-B - s) / A, b = (-B + s) / A, idz = 1.0f / select(abs(d.z) < 1e-6f, -1e-6f, d.z);
          float z1 = (F.H0 - oz) * idz, z2 = -oz * idz; a = max(a, min(z1, z2)); b = min(b, max(z1, z2));
          if (a < b && b > 0.0f) { a = max(a, 0.0f) * q->s; if (a < t0) { t0 = a; id = c; } }
        }
      }
      float tt = select(d.z < -1e-5f, -o.z / d.z, 1e9f);
      cif (k == 0 && ib >= 0 && tb < t0 && tb < tt) {
        v3 p = o + d * tb; foreach_unique (q in ib) { L = L + thr * beadLook(F, &D[0], &F.fly[q], tm, p, ballN(&F.fly[q], tm, p), V3(0.9f, 0.93f, 0.95f), K); } alive = false;
      } else cif (id < 0 || tt < t0) {
        cif (tt < 1e8f) {
          v3 p = o + d * tt;
          L = L + thr * table(F, D, cand, nc, p, tm, u1, u2);
        } else { if (bent) L = L + thr * through(F, d); else L = L + thr * 1.0f; }
        alive = false;
      } else {
        foreach_unique (c in id) {
          uniform const DishU * uniform q = &D[cand[c]];
          v3 C = V3(mixf(q->x0, q->x1, tm), mixf(q->y0, q->y1, tm), 0);
          v3 lo = (o + d * t0 - C) / q->s;
          dishPath(F, q, lo, d, thr, L, alive, tm, u3, u1, u2, ng, K, Kw, seen);
          o = lo * q->s + C;
        }
        last = id;
      }
    }
  }
  if (alive) { if (bent) L = L + thr * through(F, d); else L = L + thr; }
  return L;
}

export void trace_tile(uniform const Frame &F, uniform const DishU D[], uniform const int cand[], uniform int nc, uniform float out[], uniform int x0, uniform int x1, uniform int y0, uniform int y1) {
  uniform float a1 = 1.0f / 1.1347241384f, al[7]; al[0] = a1; for (uniform int i = 1; i < 7; i++) al[i] = al[i - 1] * a1;
  uniform float asp = (uniform float)F.W / F.H;
  uniform float wn[3]; wn[0] = 0; wn[1] = 0; wn[2] = 0;
  for (uniform int s = 0; s < F.spp; s++) for (uniform int k = 0; k < 3; k++) wn[k] += (s % 3) == k ? 1.9f : 0.55f;
  foreach_tiled (y = y0 ... y1, x = x0 ... x1) {
    unsigned int h = hashu((unsigned int)x * 1973U + (unsigned int)y * 9277U * 131U + (unsigned int)F.seed * 26699U + 1U);
    float r0[7]; static const uniform int BX[7] = { 0, 37, 11, 71, 53, 97, 23 }, BY[7] = { 0, 17, 83, 41, 109, 61, 7 };
    for (uniform int i = 0; i < 7; i++) {
      #pragma ignore warning(perf)
      r0[i] = F.bn[((y + BY[i]) & 127) * 128 + ((x + BX[i]) & 127)] + (F.seed & 1023) * al[(i * 3 + 2) % 7]; r0[i] = fract(r0[i]); }
    v3 sum = V3(0, 0, 0);
    for (uniform int s = 0; s < F.spp; s++) {
      float q[7]; for (uniform int i = 0; i < 7; i++) q[i] = fract(r0[i] + al[i] * (s + 1));
      float tx = select(q[0] < 0.5f, sqrt(2 * q[0]) - 1, 1 - sqrt(2 - 2 * q[0])), ty = select(q[1] < 0.5f, sqrt(2 * q[1]) - 1, 1 - sqrt(2 - 2 * q[1]));
      float nx = (2.0f * (x + 0.5f + tx * 0.85f) / F.W - 1.0f) * asp, ny = 1.0f - 2.0f * (y + 0.5f + ty * 0.85f) / F.H;
      float lr = sqrt(q[2]) * F.lens, la = 6.2831853f * q[3], tm = q[4];
      float th = mixf(F.c0.th, F.c1.th, tm);
      v3 co = V3(mixf(F.c0.o[0], F.c1.o[0], tm), mixf(F.c0.o[1], F.c1.o[1], tm), mixf(F.c0.o[2], F.c1.o[2], tm));
      v3 cr = V3(mixf(F.c0.r[0], F.c1.r[0], tm), mixf(F.c0.r[1], F.c1.r[1], tm), mixf(F.c0.r[2], F.c1.r[2], tm));
      v3 cu = V3(mixf(F.c0.u[0], F.c1.u[0], tm), mixf(F.c0.u[1], F.c1.u[1], tm), mixf(F.c0.u[2], F.c1.u[2], tm));
      v3 cf = V3(mixf(F.c0.f[0], F.c1.f[0], tm), mixf(F.c0.f[1], F.c1.f[1], tm), mixf(F.c0.f[2], F.c1.f[2], tm));
      v3 dir = cf + cr * (nx * th) + cu * (ny * th);
      v3 lo = cr * (lr * cos(la)) + cu * (lr * sin(la));
      v3 o = co + lo, d = norm3(dir * (F.focus / max(1.0f + F.tfx * nx * th + F.tfy * ny * th, 0.08f)) - lo);
      uniform int ch = s % 3; uniform float ng = NG0 + 0.022f * (ch - 1);
      v3 c = radiance(F, D, cand, nc, o, d, tm, q[5], q[6], fract(q[5] * 7.31f + q[3]), ng);
      c = V3(min(c.x, 12.0f), min(c.y, 12.0f), min(c.z, 12.0f));
      /* split the glass colours a touch: each sample sees one wavelength band a little more */
      uniform float wr = ch == 0 ? 1.9f : 0.55f, wg = ch == 1 ? 1.9f : 0.55f, wb = ch == 2 ? 1.9f : 0.55f;
      sum = sum + c * V3(wr, wg, wb);
    }
    v3 c = V3(sum.x * F.expo / wn[0], sum.y * F.expo / wn[1], sum.z * F.expo / wn[2]);
    int ix = (y * F.W + x) * 3;
    #pragma ignore warning(perf)
    out[ix] = c.x;
    #pragma ignore warning(perf)
    out[ix + 1] = c.y;
    #pragma ignore warning(perf)
    out[ix + 2] = c.z;
  }
}
