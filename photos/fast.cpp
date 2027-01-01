// The small steps between the large multiplications, each in one pass over a row, so that they stay in the cache.
// A few channels are thousands of times louder than the rest. They are kept out of the eight bits (idx, c of them) and added exactly.
#include <cstdint>
#include <cstring>
#include <cmath>
#include <algorithm>
#include <immintrin.h>
#include <initializer_list>
typedef uint16_t bf;
typedef __m512 V;
static inline void down(const float* f, bf* o) { _mm256_storeu_si256((__m256i*)o, (__m256i)_mm512_cvtneps_pbh(_mm512_loadu_ps(f))); }
static inline V up(const bf* v) { return _mm512_castsi512_ps(_mm512_slli_epi32(_mm512_cvtepu16_epi32(_mm256_loadu_si256((const __m256i*)v)), 16)); }
static inline void pack(float* y, int D, uint8_t* q, float* k, const int* idx, const float* mo, int c, float* xo) {
  for (int j = 0; j < c; j++) { xo[j] = y[idx[j]] * mo[j]; y[idx[j]] = 0; }
  V t = _mm512_set1_ps(1e-9f); for (int j = 0; j < D; j += 16) t = _mm512_max_ps(t, _mm512_abs_ps(_mm512_loadu_ps(y + j)));
  const float top = _mm512_reduce_max_ps(t); const V r = _mm512_set1_ps(127.f / top); const __m512i h = _mm512_set1_epi32(128); *k = top / 127.f;
  for (int j = 0; j < D; j += 16) _mm_storeu_si128((__m128i*)(q + j), _mm512_cvtepi32_epi8(_mm512_add_epi32(_mm512_cvtps_epi32(_mm512_mul_ps(_mm512_loadu_ps(y + j), r)), h)));
  for (int j = 0; j < c; j++) xo[j] *= 127.f / top;
}
// a row of the result with its loud channels added: t = y + xo * W
static inline void full(float* t, const float* y, const float* xo, const float* W, int c, int D) {
  if (!c) { memcpy(t, y, D * 4); return; }
  for (int s = 0; s < D; s += 256) { const int e = std::min(D, s + 256);
    for (int j = s; j < e; j += 16) { V a = _mm512_loadu_ps(y + j); for (int i = 0; i < c; i++) a = _mm512_fmadd_ps(_mm512_set1_ps(xo[i]), _mm512_loadu_ps(W + (long)i * D + j), a); _mm512_storeu_ps(t + j, a); } }
}
static inline float rms(const float* a, int D, float eps) { V s = _mm512_setzero_ps(); for (int j = 0; j < D; j += 16) { V v = _mm512_loadu_ps(a + j); s = _mm512_fmadd_ps(v, v, s); } return 1.f / std::sqrt(_mm512_reduce_add_ps(s) / D + eps); }
static inline V expo(V x) {
  x = _mm512_max_ps(_mm512_min_ps(x, _mm512_set1_ps(87.f)), _mm512_set1_ps(-87.f)); V f = _mm512_roundscale_ps(_mm512_mul_ps(x, _mm512_set1_ps(1.44269504f)), 0), r = _mm512_fnmadd_ps(f, _mm512_set1_ps(.693147181f), x), y = _mm512_set1_ps(.00138888889f);
  for (float c : {.00833333333f, .0416666667f, .166666667f, .5f, 1.f, 1.f}) y = _mm512_fmadd_ps(y, r, _mm512_set1_ps(c)); return _mm512_scalef_ps(y, f);
}
#define ROWS _Pragma("omp parallel for schedule(static)") for (long i = 0; i < n; i++)
extern "C" {
// x / rms(x) * m, in eight bits with a scale for each row
void prep(const float* x, const float* m, long n, int D, uint8_t* q, float* k, const int* idx, const float* mo, int c, float* xo) {
  ROWS { const float* a = x + i * D; alignas(64) float y[10240]; const V g = _mm512_set1_ps(rms(a, D, 1e-5f));
    for (int j = 0; j < D; j += 16) _mm512_store_ps(y + j, _mm512_mul_ps(_mm512_mul_ps(_mm512_loadu_ps(a + j), g), _mm512_loadu_ps(m + j)));
    pack(y, D, q + i * D, k + i, idx, mo, c, xo + i * c); }
}
// queries and keys: each head to length one, then turned by its place. out: heads x n x 128
void turn(const float* y, const float* w, const float* cs, long n, int H, bf* out, const float* xo, const float* W, int c) {
  const int d = 128, D = H * d;
  ROWS { alignas(64) float z[10240], t[128], u[128]; full(z, y + i * D, xo + i * c, W, c, D); const float* k = cs + i * d;
    for (int h = 0; h < H; h++) { const float* a = z + h * d; bf* o = out + (h * n + i) * d; const float g = rms(a, d, 1e-9f);
      for (int j = 0; j < d; j++) t[j] = a[j] * g * w[j];
      for (int j = 0; j < d / 2; j++) { const float p = t[2 * j], q = t[2 * j + 1], co = k[2 * j], si = k[2 * j + 1]; u[2 * j] = p * co - q * si; u[2 * j + 1] = p * si + q * co; }
      for (int j = 0; j < d; j += 16) down(u + j, o + j); } }
}
void split(const float* y, const float* k, long n, int H, bf* out, const float* xo, const float* W, int c) {
  const int d = 128, D = H * d;
  ROWS { alignas(64) float z[10240], t[16]; full(z, y + i * D, xo + i * c, W, c, D); const V g = _mm512_set1_ps(k[i]);
    for (int h = 0; h < H; h++) for (int j = 0; j < d; j += 16) { _mm512_store_ps(t, _mm512_mul_ps(_mm512_load_ps(z + h * d + j), g)); down(t, out + (h * n + i) * d + j); } }
}
void join(const bf* v, const float* m, long n, int H, uint8_t* q, float* k, const int* idx, const float* mo, int c, float* xo) {
  const int d = 128, D = H * d;
  ROWS { alignas(64) float y[10240]; for (int h = 0; h < H; h++) for (int j = 0; j < d; j += 16) _mm512_store_ps(y + h * d + j, _mm512_mul_ps(up(v + (h * n + i) * d + j), _mm512_loadu_ps(m + h * d + j)));
    pack(y, D, q + i * D, k + i, idx, mo, c, xo + i * c); }
}
// x += y / rms(y) * m
void add(float* x, const float* y, const float* m, long n, int D, const float* k, const float* xo, const float* W, int c) {
  ROWS { alignas(64) float z[10240]; full(z, y + i * D, xo + i * c, W, c, D); float* a = x + i * D; const V g = _mm512_set1_ps(rms(z, D, 1e-5f / (k[i] * k[i] + 1e-30f)));
    for (int j = 0; j < D; j += 16) _mm512_storeu_ps(a + j, _mm512_fmadd_ps(_mm512_mul_ps(_mm512_load_ps(z + j), g), _mm512_loadu_ps(m + j), _mm512_loadu_ps(a + j))); }
}
// the same for a result with half the digits
void addb(float* x, const bf* y, const float* m, long n, int D) {
  ROWS { alignas(64) float z[10240]; for (int j = 0; j < D; j += 16) _mm512_store_ps(z + j, up(y + i * D + j)); float* a = x + i * D; const V g = _mm512_set1_ps(rms(z, D, 1e-5f));
    for (int j = 0; j < D; j += 16) _mm512_storeu_ps(a + j, _mm512_fmadd_ps(_mm512_mul_ps(_mm512_load_ps(z + j), g), _mm512_loadu_ps(m + j), _mm512_loadu_ps(a + j))); }
}
// silu(a) * b
void gate(const float* a, const float* b, const float* ka, long n, int D, bf* out, const float* xi, const float* Wa, const float* Wb, int ci) {
  ROWS { alignas(64) float A[10240], B[10240], t[16]; full(A, a + i * D, xi + i * ci, Wa, ci, D); full(B, b + i * D, xi + i * ci, Wb, ci, D); const V g = _mm512_set1_ps(ka[i]), one = _mm512_set1_ps(1.f);
    for (int j = 0; j < D; j += 16) { const V v = _mm512_mul_ps(_mm512_load_ps(A + j), g), e = expo(_mm512_sub_ps(_mm512_setzero_ps(), v)); _mm512_store_ps(t, _mm512_mul_ps(_mm512_div_ps(v, _mm512_add_ps(one, e)), _mm512_mul_ps(_mm512_load_ps(B + j), g))); down(t, out + i * D + j); } }
}
}
