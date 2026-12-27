"""128 x 128 blue noise by void-and-cluster (toroidal gaussian energy)."""
import numpy as np, time
N = 128; s = 1.9; t0 = time.time(); r = np.random.RandomState(5)
yy, xx = np.mgrid[0:N, 0:N]; dx, dy = np.minimum(xx, N - xx), np.minimum(yy, N - yy); G = np.exp(-(dx ** 2 + dy ** 2) / (2 * s * s)).astype(np.float64)
R = 9; ii = np.arange(-R, R + 1); K = G[np.ix_(ii % N, ii % N)]
def add(E, p, sg): y, x = divmod(p, N); E[np.ix_((y + ii) % N, (x + ii) % N)] += sg * K
on = np.zeros(N * N, bool); on[r.choice(N * N, N * N // 10, False)] = True; E = np.zeros((N, N))
for p in np.flatnonzero(on): add(E, p, 1)
while True:
    e = E.ravel(); a = int(np.argmax(np.where(on, e, -1))); on[a] = False; add(E, a, -1); b = int(np.argmin(np.where(on, 1e9, E.ravel()))); on[b] = True; add(E, b, 1)
    if a == b: break
rank = np.zeros(N * N, int); n1 = int(on.sum()); o2, E2 = on.copy(), E.copy()
for k in range(n1 - 1, -1, -1): a = int(np.argmax(np.where(o2, E2.ravel(), -1))); o2[a] = False; add(E2, a, -1); rank[a] = k
o2, E2 = on.copy(), E.copy()
for k in range(n1, N * N): b = int(np.argmin(np.where(o2, 1e9, E2.ravel()))); o2[b] = True; add(E2, b, 1); rank[b] = k
np.save('bn.npy', ((rank.reshape(N, N) + 0.5) / (N * N)).astype(np.float32)); print('blue noise', round(time.time() - t0, 1), 's')
