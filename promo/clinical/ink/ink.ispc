/* Heavy dye sinking and spreading in a shallow dish. Velocities sit on cell faces; everything is carried along the flow with a corrected backward trace. */
static inline float sq(float x) { return x * x; }
struct G { int nx, ny, nz; float dx; };
static inline float rd(uniform const float * uniform f, uniform const G &g, float x, float y, float z, float &lo, float &hi) {
  x = clamp(x, 0.0f, g.nx - 1.001f); y = clamp(y, 0.0f, g.ny - 1.001f); z = clamp(z, 0.0f, g.nz - 1.001f); int i = (int)x, j = (int)y, k = (int)z; float a = x - i, b = y - j, c = z - k; int p = (k * g.ny + j) * g.nx + i;
  #pragma ignore warning(perf)
  float v0 = f[p], v1 = f[p + 1], v2 = f[p + g.nx], v3 = f[p + g.nx + 1];
  int q = p + g.nx * g.ny;
  #pragma ignore warning(perf)
  float v4 = f[q], v5 = f[q + 1], v6 = f[q + g.nx], v7 = f[q + g.nx + 1];
  lo = min(min(min(v0, v1), min(v2, v3)), min(min(v4, v5), min(v6, v7))); hi = max(max(max(v0, v1), max(v2, v3)), max(max(v4, v5), max(v6, v7)));
  return ((v0 * (1 - a) + v1 * a) * (1 - b) + (v2 * (1 - a) + v3 * a) * b) * (1 - c) + ((v4 * (1 - a) + v5 * a) * (1 - b) + (v6 * (1 - a) + v7 * a) * b) * c;
}
static inline float r1(uniform const float * uniform f, uniform const G &g, float x, float y, float z) { float a, b; return rd(f, g, x, y, z, a, b); }
/* flow at a point given in cells, cell centres at whole numbers; u sits half a cell lower in x, and so on */
static inline void vel(uniform const float * uniform u, uniform const float * uniform v, uniform const float * uniform w, uniform const G &g, float x, float y, float z, float &a, float &b, float &c) { a = r1(u, g, x + 0.5f, y, z); b = r1(v, g, x, y + 0.5f, z); c = r1(w, g, x, y, z + 0.5f); }
/* mode 0: plain trace into out. mode 1: corrected, using the plain result p1 and its trace back p0 */
export void carry(uniform const float u[], uniform const float v[], uniform const float w[], uniform const float f[], uniform const float p1[], uniform const float p0[], uniform float out[], uniform const G &g, uniform float dt, uniform float ox, uniform float oy, uniform float oz, uniform int k0, uniform int k1, uniform int mode) {
  uniform float s = dt / g.dx;
  for (uniform int k = k0; k < k1; k++) for (uniform int j = 0; j < g.ny; j++) foreach (i = 0 ... g.nx) {
    float x = i - ox, y = j - oy, z = k - oz, a, b, c; vel(u, v, w, g, x, y, z, a, b, c); float xm = x - 0.5f * s * a, ym = y - 0.5f * s * b, zm = z - 0.5f * s * c; vel(u, v, w, g, xm, ym, zm, a, b, c);
    float X = i - s * a, Y = j - s * b, Z = k - s * c, lo, hi; float r = rd(f, g, X, Y, Z, lo, hi); uniform int64 row = ((uniform int64)k * g.ny + j) * g.nx;
    if (mode == 1) r = clamp(p1[row + i] + 0.5f * (f[row + i] - p0[row + i]), lo, hi);
    out[row + i] = r;
  }
}
export void diverge(uniform const float u[], uniform const float v[], uniform const float w[], uniform float out[], uniform const G &g, uniform int k0, uniform int k1) {
  uniform int64 A = g.nx, B = (uniform int64)g.nx * g.ny;
  for (uniform int k = k0; k < k1; k++) for (uniform int j = 0; j < g.ny; j++) { uniform int64 r = ((uniform int64)k * g.ny + j) * g.nx; foreach (i = 0 ... g.nx) {
    float a = i + 1 < g.nx ? u[r + i + 1] : 0.0f, b = j + 1 < g.ny ? v[r + A + i] : 0.0f, c = k + 1 < g.nz ? w[r + B + i] : 0.0f; out[r + i] = (a - u[r + i] + b - v[r + i] + c - w[r + i]); } }
}
export void subgrad(uniform float u[], uniform float v[], uniform float w[], uniform const float p[], uniform const G &g, uniform int k0, uniform int k1) {
  uniform int64 A = g.nx, B = (uniform int64)g.nx * g.ny;
  for (uniform int k = k0; k < k1; k++) for (uniform int j = 0; j < g.ny; j++) { uniform int64 r = ((uniform int64)k * g.ny + j) * g.nx; foreach (i = 0 ... g.nx) {
    if (i > 0) u[r + i] -= p[r + i] - p[r + i - 1]; else u[r + i] = 0; if (j > 0) v[r + i] -= p[r + i] - p[r - A + i]; else v[r + i] = 0; if (k > 0) w[r + i] -= p[r + i] - p[r - B + i]; else w[r + i] = 0; } }
}
/* weight of the dye, friction at the floor, a little stickiness everywhere, and the solid pearl */
export void force(uniform float u[], uniform float v[], uniform float w[], uniform const float u0[], uniform const float v0[], uniform const float w0[], uniform const float c[], uniform const G &g, uniform float dt, uniform float grav, uniform float nu, uniform float floorK, uniform float bx, uniform float by, uniform float bz, uniform float br, uniform int k0, uniform int k1) {
  uniform int64 A = g.nx, B = (uniform int64)g.nx * g.ny; uniform float n = nu * dt / (g.dx * g.dx);
  for (uniform int k = k0; k < k1; k++) for (uniform int j = 0; j < g.ny; j++) { uniform int64 r = ((uniform int64)k * g.ny + j) * g.nx, jm = j > 0 ? -A : 0, jp = j + 1 < g.ny ? A : 0, km = k > 0 ? -B : 0, kp = k + 1 < g.nz ? B : 0; uniform float fr = 1.0f / (1.0f + dt * floorK * exp(-(uniform float)k * 0.8f));
    foreach (i = 0 ... g.nx) { int64 q = r + i; int im = i > 0 ? -1 : 0, ip = i + 1 < g.nx ? 1 : 0;
      #pragma ignore warning(perf)
      float a = u0[q] + n * (u0[q + im] + u0[q + ip] + u0[q + jm] + u0[q + jp] + u0[q + km] + u0[q + kp] - 6 * u0[q]);
      #pragma ignore warning(perf)
      float b = v0[q] + n * (v0[q + im] + v0[q + ip] + v0[q + jm] + v0[q + jp] + v0[q + km] + v0[q + kp] - 6 * v0[q]);
      #pragma ignore warning(perf)
      float d = w0[q] + n * (w0[q + im] + w0[q + ip] + w0[q + jm] + w0[q + jp] + w0[q + km] + w0[q + kp] - 6 * w0[q]);
      #pragma ignore warning(perf)
      float cc = 0.5f * (c[q] + c[q + km]); d -= grav * cc * dt; a *= fr; b *= fr;
      float x = i - bx, y = j - by, z = k - bz; float yz = y * y + z * z, xz = x * x + z * z, xy = x * x + y * y;
      float su = clamp((sqrt(sq(x - 0.5f) + yz) - br) * 0.6f + 0.5f, 0.0f, 1.0f), sv = clamp((sqrt(sq(y - 0.5f) + xz) - br) * 0.6f + 0.5f, 0.0f, 1.0f), sw = clamp((sqrt(sq(z - 0.5f) + xy) - br) * 0.6f + 0.5f, 0.0f, 1.0f);
      u[q] = i > 0 ? a * su : 0.0f; v[q] = j > 0 ? b * sv : 0.0f; w[q] = k > 0 ? d * sw : 0.0f;
    } }
}

/* one stage of the many-stage viscosity step: out = m a + n b + t lap(a) */
export void visc(uniform float out[], uniform const float a[], uniform const float b[], uniform const G &g, uniform float m, uniform float n, uniform float t, uniform int k0, uniform int k1) {
  uniform int64 A = g.nx, B = (uniform int64)g.nx * g.ny;
  for (uniform int k = k0; k < k1; k++) for (uniform int j = 0; j < g.ny; j++) { uniform int64 r = ((uniform int64)k * g.ny + j) * g.nx, jm = j > 0 ? -A : 0, jp = j + 1 < g.ny ? A : 0, km = k > 0 ? -B : 0, kp = k + 1 < g.nz ? B : 0;
    foreach (i = 0 ... g.nx) { int64 q = r + i; int im = i > 0 ? -1 : 0, ip = i + 1 < g.nx ? 1 : 0;
      #pragma ignore warning(perf)
      float l = a[q + im] + a[q + ip] + a[r + jm + i] + a[r + jp + i] + a[r + km + i] + a[r + kp + i] - 6 * a[r + i];
      out[r + i] = m * a[r + i] + n * b[r + i] + t * l; } }
}
