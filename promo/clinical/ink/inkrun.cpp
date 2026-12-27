#include <algorithm>
#include "ink_ispc.h"
extern "C" {
void ink_carry(const float *u, const float *v, const float *w, const float *f, const float *p1, const float *p0, float *o, const ispc::G *g, float dt, float ox, float oy, float oz, int mode) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < g->nz; k++) ispc::carry(u, v, w, f, p1, p0, o, *g, dt, ox, oy, oz, k, k + 1, mode); }
void ink_div(const float *u, const float *v, const float *w, float *o, const ispc::G *g) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < g->nz; k++) ispc::diverge(u, v, w, o, *g, k, k + 1); }
void ink_grad(float *u, float *v, float *w, const float *p, const ispc::G *g) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < g->nz; k++) ispc::subgrad(u, v, w, p, *g, k, k + 1); }
void ink_force(float *u, float *v, float *w, const float *u0, const float *v0, const float *w0, const float *c, const ispc::G *g, float dt, float grav, float nu, float fk, float bx, float by, float bz, float br) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < g->nz; k++) ispc::force(u, v, w, u0, v0, w0, c, *g, dt, grav, nu, fk, bx, by, bz, br, k, k + 1); }
void ink_visc(float *o, const float *a, const float *b, const ispc::G *g, float m, float n, float t) {
  #pragma omp parallel for schedule(static)
  for (int k = 0; k < g->nz; k++) ispc::visc(o, a, b, *g, m, n, t, k, k + 1); }
}
