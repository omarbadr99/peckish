/* One drop of liquid, round about its axis: it hangs from a glass tip, thins, lets go, falls and joins the water.
   Free-surface flow on a staggered (r, z) grid. The surface is a level set, surface tension enters as the pressure at the surface.
   Units: mm, ms, mg.  Usage: drop <settings> <first shape> <out> */
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <algorithm>
#include <cstring>
typedef double D; using std::vector; using std::min; using std::max;
static int nr, nz, ia, jt; static D dx, sig, nu, g, a, zt, Uin, tend, dto, spongeR, spongeK;
static vector<D> phi, u, w, P; static vector<char> sol;
#define C(i, j) ((j) * nr + (i))
#define U(i, j) ((j) * (nr + 1) + (i))
#define W(i, j) ((j) * nr + (i))
static inline D wen(D a, D b, D c, D d, D e) {
  D s1 = 13. / 12 * (a - 2 * b + c) * (a - 2 * b + c) + .25 * (a - 4 * b + 3 * c) * (a - 4 * b + 3 * c), s2 = 13. / 12 * (b - 2 * c + d) * (b - 2 * c + d) + .25 * (b - d) * (b - d), s3 = 13. / 12 * (c - 2 * d + e) * (c - 2 * d + e) + .25 * (3 * c - 4 * d + e) * (3 * c - 4 * d + e);
  D ep = 1e-6 * max(max(max(a * a, b * b), max(c * c, d * d)), e * e) + 1e-99; D x = .1 / ((s1 + ep) * (s1 + ep)), y = .6 / ((s2 + ep) * (s2 + ep)), z = .3 / ((s3 + ep) * (s3 + ep)); D s = x + y + z;
  return (x * (2 * a - 7 * b + 11 * c) + y * (-b + 5 * c + 2 * d) + z * (2 * c + 5 * d - e)) / (6 * s);
}
/* one-sided derivative chosen by the flow direction, from seven values in a row */
static inline D up(const D *q, D v) { D d[6]; for (int k = 0; k < 6; k++) d[k] = (q[k + 1] - q[k]) / dx; return v > 0 ? wen(d[0], d[1], d[2], d[3], d[4]) : wen(d[5], d[4], d[3], d[2], d[1]); }
static inline D ph(const vector<D> &f, int i, int j) { if (i < 0) i = -1 - i; if (i >= nr) i = nr - 1; if (j < 0) j = 0; if (j >= nz) j = nz - 1; return f[C(i, j)]; }
static inline D uu(const vector<D> &f, int i, int j) { D s = 1; if (i < 0) { i = -i; s = -1; } if (i > nr) i = nr; if (j < 0) j = 0; if (j >= nz) j = nz - 1; return s * f[U(i, j)]; }
static inline D ww(const vector<D> &f, int i, int j) { if (i < 0) i = -1 - i; if (i >= nr) i = nr - 1; if (j < 0) j = 0; if (j > nz) j = nz; return f[W(i, j)]; }
static void pin(vector<D> &f) {
  /* the glass tip stays wet up to its outer edge and no liquid climbs the outside */
  for (int j = max(jt - 1, 0); j < nz; j++) for (int i = 0; i < nr; i++) {
    if (j >= jt && i < ia) f[C(i, j)] = min(f[C(i, jt - 1)], -.3 * dx) - .5 * dx * (j - jt);
    else if (j >= jt) f[C(i, j)] = max(f[C(i, j)], .35 * dx);
    else if (j == jt - 1 && i < ia - 1) f[C(i, j)] = min(f[C(i, j)], -.45 * dx);
  }
}
static void advectPhi(D dt) {
  vector<D> a0 = phi, a1 = phi, a2 = phi; const D B = 7 * dx;
  auto L = [&](const vector<D> &f, int i, int j) { D ur = .5 * (u[U(i, j)] + u[U(i + 1, j)]), uz = .5 * (w[W(i, j)] + w[W(i, j + 1)]); D q[7]; for (int k = 0; k < 7; k++) q[k] = ph(f, i + k - 3, j); D r = ur * up(q, ur); for (int k = 0; k < 7; k++) q[k] = ph(f, i, j + k - 3); return -(r + uz * up(q, uz)); };
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) if (fabs(phi[C(i, j)]) < B && !sol[C(i, j)]) a1[C(i, j)] = a0[C(i, j)] + dt * L(a0, i, j);
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) if (fabs(phi[C(i, j)]) < B && !sol[C(i, j)]) a2[C(i, j)] = .75 * a0[C(i, j)] + .25 * (a1[C(i, j)] + dt * L(a1, i, j));
  vector<D> a3 = a2;
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) if (fabs(phi[C(i, j)]) < B && !sol[C(i, j)]) a3[C(i, j)] = a0[C(i, j)] / 3 + 2. / 3 * (a2[C(i, j)] + dt * L(a2, i, j));
  phi.swap(a3); pin(phi);
}
/* cubic interpolation of the field with its slope; x and y count cells from the first cell centre */
static void cubic(const vector<D> &f, D x, D y, D &v, D &gx, D &gy) {
  int i = (int)floor(x), j = (int)floor(y); D s = x - i, t = y - j; D a[4], b[4], da[4], db[4];
  auto wt = [](D s, D *a, D *d) { a[0] = -s * (s - 1) * (s - 2) / 6; a[1] = (s + 1) * (s - 1) * (s - 2) / 2; a[2] = -(s + 1) * s * (s - 2) / 2; a[3] = (s + 1) * s * (s - 1) / 6; d[0] = -(3 * s * s - 6 * s + 2) / 6; d[1] = (3 * s * s - 4 * s - 1) / 2; d[2] = -(3 * s * s - 2 * s - 2) / 2; d[3] = (3 * s * s - 1) / 6; };
  wt(s, a, da); wt(t, b, db); v = gx = gy = 0; for (int m = 0; m < 4; m++) { D r = 0, q = 0; for (int k = 0; k < 4; k++) { D z = ph(f, i + k - 1, j + m - 1); r += a[k] * z; q += da[k] * z; } v += b[m] * r; gx += b[m] * q; gy += db[m] * r; }
}
static void reinit(int it) {
  /* back to a true distance: cells near the surface look for the closest point on it, the rest follow outward */
  vector<D> p0 = phi, q = phi; const D B = 9 * dx, h = .45 * dx; vector<char> fix(nr * nz, 0);
  #pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) {
    int c = C(i, j); if (sol[c] || fabs(p0[c]) > 3.2 * dx) continue; D x = i, y = j, v, gx, gy; bool ok = false;
    for (int k = 0; k < 25; k++) {
      cubic(p0, x, y, v, gx, gy); D m = gx * gx + gy * gy; if (m < .01 * dx * dx) break; D d1x = -v * gx / m, d1y = -v * gy / m, ex = i - x, ey = j - y, e = (ex * gx + ey * gy) / m; D d2x = ex - e * gx, d2y = ey - e * gy; D sx = d1x + d2x, sy = d1y + d2y, l = sqrt(sx * sx + sy * sy); if (l > .7) { sx *= .7 / l; sy *= .7 / l; } x += sx; y += sy;
      if (hypot(x - i, y - j) > 5) break; if (l < 1e-5) { ok = true; break; }
    }
    if (ok) { D d = hypot(x - i, y - j) * dx; if (d < 4.2 * dx && d > .3 * fabs(p0[c]) ) { phi[c] = p0[c] > 0 ? d : -d; fix[c] = 1; } }
    if (!ok && fabs(p0[c]) < 1.2 * dx && (p0[c] * ph(p0, i - 1, j) < 0 || p0[c] * ph(p0, i + 1, j) < 0 || p0[c] * ph(p0, i, j - 1) < 0 || p0[c] * ph(p0, i, j + 1) < 0)) fix[c] = 1;   /* a thin neck: leave it as it is */
  }
  auto mm = [](D x, D y) { return x * y <= 0 ? 0. : (fabs(x) < fabs(y) ? x : y); }; q = phi;
  for (int k = 0; k < it; k++) {
    #pragma omp parallel for schedule(static)
    for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) {
      int c = C(i, j); D c0 = p0[c]; if (fabs(c0) > B * 1.3) { q[c] = c0 > 0 ? B * 1.3 : -B * 1.3; continue; }
      if (fix[c]) { q[c] = phi[c]; continue; }
      D v = phi[c], l1 = ph(phi, i - 1, j), l2 = ph(phi, i - 2, j), r1 = ph(phi, i + 1, j), r2 = ph(phi, i + 2, j), b1 = ph(phi, i, j - 1), b2 = ph(phi, i, j - 2), t1 = ph(phi, i, j + 1), t2 = ph(phi, i, j + 2);
      D cx = l1 - 2 * v + r1, cl = l2 - 2 * l1 + v, cr = v - 2 * r1 + r2, cz = b1 - 2 * v + t1, cb = b2 - 2 * b1 + v, ct = v - 2 * t1 + t2;
      D am = (v - l1 + .5 * mm(cx, cl)) / dx, ap = (r1 - v - .5 * mm(cx, cr)) / dx, bm = (v - b1 + .5 * mm(cz, cb)) / dx, bp = (t1 - v - .5 * mm(cz, ct)) / dx; D gr;
      if (c0 > 0) gr = sqrt(max(pow(max(am, 0.), 2), pow(min(ap, 0.), 2)) + max(pow(max(bm, 0.), 2), pow(min(bp, 0.), 2))); else gr = sqrt(max(pow(min(am, 0.), 2), pow(max(ap, 0.), 2)) + max(pow(min(bm, 0.), 2), pow(max(bp, 0.), 2)));
      q[c] = v - h * (c0 > 0 ? 1 : -1) * (gr - 1);
    }
    phi.swap(q);
  }
  pin(phi);
}
static D kappa(int i, int j) {
  D c = phi[C(i, j)], l = ph(phi, i - 1, j), r = ph(phi, i + 1, j), b = ph(phi, i, j - 1), t = ph(phi, i, j + 1);
  D fr = (r - l) / (2 * dx), fz = (t - b) / (2 * dx), rr = (r - 2 * c + l) / (dx * dx), zz = (t - 2 * c + b) / (dx * dx), rz = (ph(phi, i + 1, j + 1) - ph(phi, i - 1, j + 1) - ph(phi, i + 1, j - 1) + ph(phi, i - 1, j - 1)) / (4 * dx * dx);
  D m = fr * fr + fz * fz + 1e-12, s = sqrt(m); D k = (rr * fz * fz - 2 * fr * fz * rz + zz * fr * fr) / (m * s) + fr / (s * (i + .5) * dx); return min(max(k, -1.6 / dx), 1.6 / dx);
}
static inline bool liq(int i, int j) { return !sol[C(i, j)] && phi[C(i, j)] < 0; }
static void extrap() {
  /* carry the velocity a few cells out into the air, along the way away from the surface */
  struct S { D f; int k; }; static vector<S> lst; const D B = 7 * dx;
  { vector<char> ok((nr + 1) * nz, 0); lst.clear();
    for (int j = 0; j < nz; j++) for (int i = 0; i <= nr; i++) { bool s = i == 0 || i == nr || (i > 0 && sol[C(i - 1, j)]) || (i < nr && sol[C(i, j)]); bool k = s || liq(i - 1, j) || liq(i, j); ok[U(i, j)] = k; if (!k) { D f = .5 * (phi[C(i - 1, j)] + phi[C(i, j)]); if (f < B) lst.push_back({f, U(i, j)}); else u[U(i, j)] = 0; } }
    std::sort(lst.begin(), lst.end(), [](const S &x, const S &y) { return x.f < y.f; });
    for (auto &s : lst) { int i = s.k % (nr + 1), j = s.k / (nr + 1); D sw = 0, sv = 0; for (int dj = -1; dj <= 1; dj++) for (int di = -1; di <= 1; di++) { int x = i + di, y = j + dj; if ((!di && !dj) || x < 1 || x > nr - 1 || y < 0 || y >= nz || !ok[U(x, y)] || sol[C(x - 1, y)] || sol[C(x, y)]) continue; D q = (di && dj) ? .5 : 1; sw += q; sv += q * u[U(x, y)]; } if (sw > 0) { u[s.k] = sv / sw; ok[s.k] = 1; } } }
  { vector<char> ok(nr * (nz + 1), 0); lst.clear();
    for (int j = 0; j <= nz; j++) for (int i = 0; i < nr; i++) { bool s = j == 0 || j == nz || sol[C(i, j - 1)] || sol[C(i, j)]; bool k = s || liq(i, j - 1) || liq(i, j); ok[W(i, j)] = k; if (!k) { D f = .5 * (phi[C(i, j - 1)] + phi[C(i, j)]); if (f < B) lst.push_back({f, W(i, j)}); else w[W(i, j)] = 0; } }
    std::sort(lst.begin(), lst.end(), [](const S &x, const S &y) { return x.f < y.f; });
    for (auto &s : lst) { int i = s.k % nr, j = s.k / nr; D sw = 0, sv = 0; for (int dj = -1; dj <= 1; dj++) for (int di = -1; di <= 1; di++) { int x = i + di, y = j + dj; if (x < 0) x = 0; if ((!di && !dj) || x >= nr || y < 1 || y > nz - 1 || !ok[W(x, y)] || sol[C(x, y - 1)] || sol[C(x, y)]) continue; D q = (di && dj) ? .5 : 1; sw += q; sv += q * w[W(x, y)]; } if (sw > 0) { w[s.k] = sv / sw; ok[s.k] = 1; } } }
}
static D inflow(int i) { D r = (i + .5) * dx / a; return -Uin * 2 * (1 - r * r); }
static void walls() {
  for (int j = 0; j < nz; j++) { u[U(0, j)] = 0; u[U(nr, j)] = 0; for (int i = 1; i < nr; i++) if (sol[C(i - 1, j)] || sol[C(i, j)]) u[U(i, j)] = 0; }
  for (int i = 0; i < nr; i++) { w[W(i, 0)] = 0; w[W(i, nz)] = 0; for (int j = 1; j < nz; j++) if (sol[C(i, j - 1)] || sol[C(i, j)]) w[W(i, j)] = (i < ia && j == jt) ? inflow(i) : 0; }
}
static void moveVel(D dt) {
  vector<D> u1 = u, w1 = w; const D B = 3 * dx;
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < nz; j++) for (int i = 1; i < nr; i++) {
    if (min(phi[C(i - 1, j)], phi[C(i, j)]) > B || sol[C(i - 1, j)] || sol[C(i, j)]) continue; D ur = u[U(i, j)], uz = .25 * (w[W(i - 1, j)] + w[W(i, j)] + w[W(i - 1, j + 1)] + w[W(i, j + 1)]); D q[7]; for (int k = 0; k < 7; k++) q[k] = uu(u, i + k - 3, j); D s = ur * up(q, ur); for (int k = 0; k < 7; k++) q[k] = uu(u, i, j + k - 3); s += uz * up(q, uz);
    D r = i * dx, c = ur, l = uu(u, i - 1, j), R = uu(u, i + 1, j), b = uu(u, i, j - 1), t = uu(u, i, j + 1); D lap = (l + R + b + t - 4 * c) / (dx * dx) + (R - l) / (2 * dx * r) - c / (r * r); u1[U(i, j)] = c + dt * (-s + nu * lap);
  }
  #pragma omp parallel for schedule(static)
  for (int j = 1; j < nz; j++) for (int i = 0; i < nr; i++) {
    if (min(phi[C(i, j - 1)], phi[C(i, j)]) > B || sol[C(i, j - 1)] || sol[C(i, j)]) continue; D uz = w[W(i, j)], ur = .25 * (u[U(i, j - 1)] + u[U(i + 1, j - 1)] + u[U(i, j)] + u[U(i + 1, j)]); D q[7]; for (int k = 0; k < 7; k++) q[k] = ww(w, i + k - 3, j); D s = ur * up(q, ur); for (int k = 0; k < 7; k++) q[k] = ww(w, i, j + k - 3); s += uz * up(q, uz);
    D r = (i + .5) * dx, c = uz, l = ww(w, i - 1, j), R = ww(w, i + 1, j), b = ww(w, i, j - 1), t = ww(w, i, j + 1); D lap = (l + R + b + t - 4 * c) / (dx * dx) + (R - l) / (2 * dx * r); w1[W(i, j)] = c + dt * (-s + nu * lap - g);
  }
  u.swap(u1); w.swap(w1);
  for (int j = 0; j < nz; j++) for (int i = 0; i <= nr; i++) { D r = i * dx; if (r > spongeR) { D k = 1 / (1 + dt * spongeK * pow((r - spongeR) / (nr * dx - spongeR), 2)); u[U(i, j)] *= k; if (i < nr) w[W(i, j)] *= k; } }
}
static int project(D dt) {
  static vector<D> Ad, Ar, Az, b, r, z, s, q, pre; int n = nr * nz; for (auto *v : {&Ad, &Ar, &Az, &b, &r, &z, &s, &q, &pre}) v->assign(n, 0); static vector<D> K; K.assign(n, 0);
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) if (fabs(phi[C(i, j)]) < 2.5 * dx) K[C(i, j)] = kappa(i, j);
  auto PI = [&](int c, int d, D th) { return sig * dt * ((1 - th) * K[c] + th * K[d]); }; auto TH = [&](int c, int d) { return max(phi[c] / (phi[c] - phi[d]), .02); };
  D bm = 0;
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) {
    int c = C(i, j); if (!liq(i, j)) continue; D rl = i * dx, rr = (i + 1) * dx, rc = (i + .5) * dx; D div = rr * u[U(i + 1, j)] - rl * u[U(i, j)] + rc * (w[W(i, j + 1)] - w[W(i, j)]); D dg = 0, rh = -div;
    auto face = [&](int x, int y, D A, vector<D> *off) { if (x < 0 || x >= nr || y < 0 || y >= nz) return; int e = C(x, y); if (sol[e]) return; if (phi[e] < 0) { dg += A / dx; if (off) (*off)[c] = -A / dx; } else { D th = TH(c, e); dg += A / (th * dx); rh += A * PI(c, e, th) / (th * dx); } };
    face(i - 1, j, rl, nullptr); face(i + 1, j, rr, &Ar); face(i, j - 1, rc, nullptr); face(i, j + 1, rc, &Az); Ad[c] = dg > 0 ? dg : 1; b[c] = rh; bm = max(bm, fabs(rh));
  }
  if (bm == 0) return 0;
  const D tau = .97, sg = .25;
  for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) if (liq(i, j)) { int c = C(i, j); D e = Ad[c]; if (i > 0 && liq(i - 1, j)) { int l = c - 1; D x = Ar[l] * pre[l]; e -= x * x + tau * Ar[l] * Az[l] * pre[l] * pre[l]; } if (j > 0 && liq(i, j - 1)) { int l = c - nr; D x = Az[l] * pre[l]; e -= x * x + tau * Az[l] * Ar[l] * pre[l] * pre[l]; } if (e < sg * Ad[c]) e = Ad[c]; pre[c] = 1 / sqrt(e); }
  auto apply = [&](const vector<D> &x, vector<D> &y) { for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) { int c = C(i, j); if (!liq(i, j)) { y[c] = 0; continue; } D v = Ad[c] * x[c]; if (i > 0) v += Ar[c - 1] * x[c - 1] * (liq(i - 1, j) ? 1 : 0); if (i < nr - 1) v += Ar[c] * x[c + 1]; if (j > 0) v += Az[c - nr] * x[c - nr] * (liq(i, j - 1) ? 1 : 0); if (j < nz - 1) v += Az[c] * x[c + nr]; y[c] = v; } };
  auto prec = [&](const vector<D> &x, vector<D> &y) { for (int c = 0; c < n; c++) if (pre[c] > 0) { D v = x[c]; if (c % nr > 0) v -= Ar[c - 1] * pre[c - 1] * q[c - 1]; if (c >= nr) v -= Az[c - nr] * pre[c - nr] * q[c - nr]; q[c] = v * pre[c]; } else q[c] = 0; for (int c = n - 1; c >= 0; c--) if (pre[c] > 0) { D v = q[c]; if (c % nr < nr - 1) v -= Ar[c] * pre[c] * y[c + 1]; if (c + nr < n) v -= Az[c] * pre[c] * y[c + nr]; y[c] = v * pre[c]; } else y[c] = 0; };
  for (int c = 0; c < n; c++) if (!(pre[c] > 0)) P[c] = 0;
  vector<D> Ax(n); apply(P, Ax); for (int c = 0; c < n; c++) r[c] = b[c] - Ax[c]; prec(r, z); s = z; D sz = 0; for (int c = 0; c < n; c++) sz += r[c] * z[c]; int it = 0; const D tol = 1e-7 * bm + 1e-13;
  for (; it < 400; it++) { D m = 0; for (int c = 0; c < n; c++) m = max(m, fabs(r[c])); if (m < tol) break; apply(s, Ax); D d = 0; for (int c = 0; c < n; c++) d += s[c] * Ax[c]; D al = sz / d; for (int c = 0; c < n; c++) { P[c] += al * s[c]; r[c] -= al * Ax[c]; } prec(r, z); D s2 = 0; for (int c = 0; c < n; c++) s2 += r[c] * z[c]; D be = s2 / sz; sz = s2; for (int c = 0; c < n; c++) s[c] = z[c] + be * s[c]; }
  auto upd = [&](int c, int d, D v) { bool x = phi[c] < 0, y = phi[d] < 0; if (x && y) return v - (P[d] - P[c]) / dx; if (x) { D th = TH(c, d); return v - (PI(c, d, th) - P[c]) / (th * dx); } if (y) { D th = TH(d, c); return v - (P[d] - PI(d, c, th)) / (th * dx); } return v; };
  for (int j = 0; j < nz; j++) for (int i = 1; i < nr; i++) if (!sol[C(i - 1, j)] && !sol[C(i, j)]) u[U(i, j)] = upd(C(i - 1, j), C(i, j), u[U(i, j)]);
  for (int j = 1; j < nz; j++) for (int i = 0; i < nr; i++) if (!sol[C(i, j - 1)] && !sol[C(i, j)]) w[W(i, j)] = upd(C(i, j - 1), C(i, j), w[W(i, j)]);
  return it;
}
/* volumes of the separate bodies of liquid; each is held to its own amount */
static vector<int> lab; static vector<D> vol;
static D cover(D f) { D x = f / dx; return x < -.75 ? 1 : x > .75 ? 0 : .5 - x / 1.5 - .0 * x; }
static void bodies() {
  lab.assign(nr * nz, -1); vol.clear(); vector<int> st;
  for (int c = 0; c < nr * nz; c++) if (lab[c] < 0 && !sol[c] && phi[c] < 0) { int id = vol.size(); D v = 0; st.push_back(c); lab[c] = id; while (!st.empty()) { int e = st.back(); st.pop_back(); int i = e % nr, j = e / nr; v += (i + .5); const int dx_[4] = {-1, 1, 0, 0}, dz_[4] = {0, 0, -1, 1}; for (int k = 0; k < 4; k++) { int x = i + dx_[k], y = j + dz_[k]; if (x < 0 || x >= nr || y < 0 || y >= nz) continue; int f = C(x, y); if (lab[f] < 0 && !sol[f] && phi[f] < 0) { lab[f] = id; st.push_back(f); } } } vol.push_back(v); }
}
static D volume(int id) { D v = 0; for (int j = 0; j < nz; j++) for (int i = 0; i < nr; i++) { int c = C(i, j); if (sol[c]) continue; int l = lab[c]; if (l < 0) { if (phi[c] > dx) continue; if (i > 0 && lab[c - 1] >= 0) l = lab[c - 1]; else if (i < nr - 1 && lab[c + 1] >= 0) l = lab[c + 1]; else if (j > 0 && lab[c - nr] >= 0) l = lab[c - nr]; else if (j < nz - 1 && lab[c + nr] >= 0) l = lab[c + nr]; } if (l == id) v += cover(phi[c]) * (i + .5); } return v * 2 * M_PI * dx * dx * dx; }
int main(int argc, char **argv) {
  FILE *f = fopen(argv[1], "r"); D rmax, zmax; if (fscanf(f, "%lf %lf %lf %lf %lf %lf %lf %lf %lf %lf %lf %lf %lf", &rmax, &zmax, &dx, &sig, &nu, &g, &a, &zt, &Uin, &tend, &dto, &spongeR, &spongeK) != 13) return 1; fclose(f);
  nr = (int)lround(rmax / dx); nz = (int)lround(zmax / dx); ia = (int)lround(a / dx); jt = (int)lround(zt / dx); int n = nr * nz; phi.resize(n); u.assign((nr + 1) * nz, 0); w.assign(nr * (nz + 1), 0); P.assign(n, 0); sol.assign(n, 0);
  for (int j = jt; j < nz; j++) for (int i = 0; i < ia; i++) sol[C(i, j)] = 1;
  { vector<float> q(n); f = fopen(argv[2], "rb"); if (fread(q.data(), 4, n, f) != (size_t)n) return 2; fclose(f); for (int c = 0; c < n; c++) phi[c] = q[c]; }
  FILE *o = fopen(argv[3], "wb"); int hd[4] = {nr, nz, 0, 0}; fwrite(hd, 4, 4, o); pin(phi); reinit(30); walls(); D t = 0, tn = 0; int st = 0, nf = 0, itm = 0; const D dc = .55 * sqrt(dx * dx * dx / (4 * M_PI * sig)) * 1.41421356; int parts = 0;
  while (t < tend + 1e-9) {
    if (t >= tn - 1e-9) {
      vector<float> q(n); for (int c = 0; c < n; c++) q[c] = phi[c]; float h[4] = {(float)t, 0, 0, 0}; fwrite(h, 4, 4, o); fwrite(q.data(), 4, n, o); vector<float> wa(nz); for (int j = 0; j < nz; j++) wa[j] = .5 * (w[W(0, j)] + w[W(0, j + 1)]); fwrite(wa.data(), 4, nz, o); nf++; tn += dto;
      if (nf % 20 == 1) { bodies(); printf("t %.2f steps %d its %d bodies %zu:", t, st, itm, vol.size()); for (size_t k = 0; k < vol.size() && k < 5; k++) printf(" %.2f", volume(k)); printf("\n"); fflush(stdout); } itm = 0;
    }
    D um = 1e-9; for (D v : u) um = max(um, fabs(v)); for (D v : w) um = max(um, fabs(v)); D dt = min(min(dc, .25 * dx / um), .2 * dx * dx / nu); dt = min(dt, max(tn - t, 1e-6));
    if (!(um < 1e3)) { printf("blew up at %.3f\n", t); break; }
    advectPhi(dt); st++; if (st % 24 == 0) reinit(10); extrap(); moveVel(dt); walls(); itm = max(itm, project(dt)); walls(); extrap(); t += dt; (void)parts;
  }
  fclose(o); printf("done %d frames %d steps\n", nf, st); return 0;
}
