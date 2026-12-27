#include <cstdint>
#include <cstring>
#include <cmath>
#include <vector>
#include <algorithm>
#include <omp.h>
#include "pigment_ispc.h"
#include "trace_ispc.h"
#include "wave_ispc.h"
extern "C" {
void api_pigment(const ispc::Pig *G, float *out, int N, float cx, float cy, float hw, int maps) {
  #pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < N; y += 8) ispc::pigment_rows(*G, out, N, cx, cy, hw, y, std::min(N, y + 8), maps);
}
void api_relief(float *o, int N, int maps, float hw, float amt) {
  std::vector<float> h((size_t)N * N);
  for (int st = 0; st < 2; st++) {
    #pragma omp parallel for schedule(static)
    for (int y = 0; y < N; y += 32) ispc::relief_rows(o, N, maps, hw, y, std::min(N, y + 32), h.data(), amt, st);
  }
}
/* three box passes make a soft blur */
static void blur(std::vector<float> &h, int N, int r) {
  std::vector<float> t(h.size());
  for (int pass = 0; pass < 3; pass++) {
    #pragma omp parallel for schedule(static)
    for (int y = 0; y < N; y++) { const float *a = &h[(size_t)y * N]; float *b = &t[(size_t)y * N], s = 0; for (int x = -r; x <= r; x++) s += a[std::min(std::max(x, 0), N - 1)]; for (int x = 0; x < N; x++) { b[x] = s / (2 * r + 1); s += a[std::min(x + r + 1, N - 1)] - a[std::max(x - r, 0)]; } }
    #pragma omp parallel for schedule(static)
    for (int c = 0; c < N; c += 64) { int w = std::min(64, N - c); float s[64] = {0}; for (int y = -r; y <= r; y++) for (int x = 0; x < w; x++) s[x] += t[(size_t)std::min(std::max(y, 0), N - 1) * N + c + x];
      for (int y = 0; y < N; y++) for (int x = 0; x < w; x++) { h[(size_t)y * N + c + x] = s[x] / (2 * r + 1); s[x] += t[(size_t)std::min(y + r + 1, N - 1) * N + c + x] - t[(size_t)std::max(y - r, 0) * N + c + x]; } }
  }
}
void api_film(float *o, int N, int maps, float hw, const float *rad, const float *lo, const float *hi) {
  for (int m = 1; m < maps; m++) {
    std::vector<float> h((size_t)N * N); float *q = o + (size_t)m * N * N * 8;
    #pragma omp parallel for schedule(static)
    for (int y = 0; y < N; y += 32) ispc::film_cov(q, h.data(), N, y, std::min(N, y + 32));
    blur(h, N, std::max(1, (int)(rad[m - 1] * N / (2 * hw))));
    #pragma omp parallel for schedule(static)
    for (int y = 0; y < N; y += 32) ispc::film_body(q, h.data(), N, y, std::min(N, y + 32), lo[m - 1], hi[m - 1]);
  }
}
void api_wave(float *a, float *b, float *c, const float *mask, int N, float cc, float damp, float visc) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < 4; k++) { int y0 = std::max(1, N * k / 4), y1 = std::min(N - 1, N * (k + 1) / 4); ispc::wave_rows(a, b, c, mask, N, y0, y1, cc, damp, visc); }
}
void api_push(float *b, int N, float x, float y, float r, float amt) { ispc::wave_push(b, N, x, y, r, amt); }
void api_waveout(const float *b, float *o, const float *mask, int N) {
  memset(o, 0, sizeof(float) * 4 * (size_t)N * N);
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < 4; k++) { int y0 = std::max(1, N * k / 4), y1 = std::min(N - 1, N * (k + 1) / 4); ispc::wave_out(b, o, mask, N, y0, y1); }
}
/* pack one moment of the dye: amount and hue as stored, light from above and from below added up on the way */
void api_dye(const uint8_t *c, const uint8_t *h, int nx, int ny, int nz, float k, uint32_t *o) {
  const int A = nx * ny; float lut[256]; for (int i = 0; i < 256; i++) lut[i] = (i / 255.f) * (i / 255.f) * k;
  #pragma omp parallel for schedule(static)
  for (int y = 0; y < ny; y++) {
    std::vector<float> s(nx, 0.f);
    for (int z = nz - 1; z >= 0; z--) { const uint8_t *cc = c + (size_t)z * A + (size_t)y * nx, *hh = h + (size_t)z * A + (size_t)y * nx; uint32_t *q = o + (size_t)z * A + (size_t)y * nx; for (int x = 0; x < nx; x++) { float a = lut[cc[x]]; q[x] = cc[x] | (uint32_t)hh[x] << 8 | (uint32_t)(255.f * expf(-s[x] - .5f * a) + .5f) << 16; s[x] += a; } }
    std::fill(s.begin(), s.end(), 0.f);
    for (int z = 0; z < nz; z++) { const uint8_t *cc = c + (size_t)z * A + (size_t)y * nx; uint32_t *q = o + (size_t)z * A + (size_t)y * nx; for (int x = 0; x < nx; x++) { float a = lut[cc[x]]; q[x] |= (uint32_t)(255.f * expf(-s[x] - .5f * a) + .5f) << 24; s[x] += a; } }
  }
}
/* cull dishes per tile by projecting a generous bounding ball, then trace */
void api_trace(const ispc::Frame *F, const ispc::DishU *D, int nd, float *out) {
  const int TW = 64, TH = 32; int W = F->W, H = F->H, nx = (W + TW - 1) / TW, ny = (H + TH - 1) / TH;
  struct B { float x0, x1, y0, y1; }; std::vector<B> bb(nd);
  for (int i = 0; i < nd; i++) {
    B b{1e9f, -1e9f, 1e9f, -1e9f}; bool behind = false; float top = F->H0 * D[i].s; for (int k = 0; k < D[i].nf; k++) top = std::max(top, D[i].film[k].z + D[i].film[k].h + 0.12f);
    for (const ispc::Cam *c : {&F->c0, &F->c1}) for (int k = 0; k < 24; k++) for (int zi = 0; zi < 2; zi++) for (int m = 0; m < 2; m++) {
      float a = k / 24.f * 6.2831853f, rad = D[i].s * 1.75f, px = (m ? D[i].x1 : D[i].x0) + cosf(a) * rad, py = (m ? D[i].y1 : D[i].y0) + sinf(a) * rad, pz = zi ? top : 0.f;
      float vx = px - c->o[0], vy = py - c->o[1], vz = pz - c->o[2];
      float zf = vx * c->f[0] + vy * c->f[1] + vz * c->f[2]; if (zf < 0.05f) { behind = true; continue; }
      float sx = (vx * c->r[0] + vy * c->r[1] + vz * c->r[2]) / (zf * c->th), sy = (vx * c->u[0] + vy * c->u[1] + vz * c->u[2]) / (zf * c->th);
      float X = (sx * H / W + 1) * 0.5f * W, Y = (1 - sy) * 0.5f * H, blur = 4 + F->lens * fabsf(1 / zf - 1 / F->focus) / c->th * H * 0.5f;
      b.x0 = std::min(b.x0, X - blur); b.x1 = std::max(b.x1, X + blur); b.y0 = std::min(b.y0, Y - blur); b.y1 = std::max(b.y1, Y + blur);
    }
    if (behind) b = B{-1e9f, 1e9f, -1e9f, 1e9f};
    bb[i] = b;
  }
  #pragma omp parallel for schedule(dynamic, 1)
  for (int t = 0; t < nx * ny; t++) {
    int x0 = (t % nx) * TW, y0 = (t / nx) * TH, x1 = std::min(W, x0 + TW), y1 = std::min(H, y0 + TH); int cand[256], nc = 0;
    for (int i = 0; i < nd && nc < 256; i++) if (bb[i].x0 < x1 && bb[i].x1 > x0 && bb[i].y0 < y1 && bb[i].y1 > y0) cand[nc++] = i;
    ispc::trace_tile(*F, D, cand, nc, out, x0, x1, y0, y1);
  }
}
}
