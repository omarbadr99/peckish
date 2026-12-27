/* Ripples: a plain wave equation on a disc with a reflecting glass wall. */
export void wave_rows(uniform const float a[], uniform const float b[], uniform float c[], uniform const float mask[], uniform int N, uniform int y0, uniform int y1, uniform float cc, uniform float damp, uniform float visc) {
  for (uniform int y = y0; y < y1; y++) foreach (x = 1 ... N - 1) {
    uniform int i0 = y * N; int i = i0 + x;
    float m = mask[i], h = b[i], p = a[i];
    float l = mask[i - 1] * (b[i - 1] - h) + mask[i + 1] * (b[i + 1] - h) + mask[i - N] * (b[i - N] - h) + mask[i + N] * (b[i + N] - h);
    float lp = mask[i - 1] * (a[i - 1] - p) + mask[i + 1] * (a[i + 1] - p) + mask[i - N] * (a[i - N] - p) + mask[i + N] * (a[i + N] - p);
    c[i] = m * (h + (h - p) * (1.0f - damp) + cc * l + visc * (l - lp));
  }
}
export void wave_push(uniform float b[], uniform int N, uniform float x, uniform float y, uniform float r, uniform float amt) {
  uniform float s = N / 2.0f, px = (x + 1) * s - 0.5f, py = (y + 1) * s - 0.5f, R = r * s; uniform int k = (uniform int)(R * 3.2f) + 2;
  foreach (j = max((uniform int)py - k, 1) ... min((uniform int)py + k + 1, N - 1), i = max((uniform int)px - k, 1) ... min((uniform int)px + k + 1, N - 1)) {
    float d2 = ((i - px) * (i - px) + (j - py) * (j - py)) / (R * R); float g = exp(-d2) * (1.0f - d2);
    #pragma ignore warning(perf)
    b[j * N + i] += amt * g;
  }
}
export void wave_out(uniform const float b[], uniform float o[], uniform const float mask[], uniform int N, uniform int y0, uniform int y1) {
  uniform float s = N / 2.0f;
  for (uniform int y = y0; y < y1; y++) foreach (x = 1 ... N - 1) {
    int i = y * N + x; float h = b[i];
    float l = mask[i - 1] > 0 ? b[i - 1] : h, r = mask[i + 1] > 0 ? b[i + 1] : h, u = mask[i - N] > 0 ? b[i - N] : h, d = mask[i + N] > 0 ? b[i + N] : h;
    #pragma ignore warning(perf)
    o[i * 4] = (r - l) * 0.5f * s;
    #pragma ignore warning(perf)
    o[i * 4 + 1] = (d - u) * 0.5f * s;
    #pragma ignore warning(perf)
    o[i * 4 + 2] = (l + r + u + d - 4 * h) * s * s;
    #pragma ignore warning(perf)
    o[i * 4 + 3] = h;
  }
}
