"""The image model made smaller and quicker, for a computer without a graphics card: python photos/make.py --fast

Its large multiplications count with eight bits instead of sixteen, and the small steps between them run in one pass each,
written in C++ (fast.cpp). The pictures look just as good. Needs Linux, g++ and a recent server processor that has AVX-512 with
bf16; it is quickest on one that has AMX too. The first run also listens to the model for a few minutes (loud) and notes what it
heard in the working folder.
"""
import ctypes, subprocess, sys
from pathlib import Path

import torch, torch.nn as nn, torch.nn.functional as F

HERE = Path(__file__).resolve().parent
HEADS = 30    # of the model's attention
LOUD = 16     # so many channels of each layer are kept out of the eight bits, because they are thousands of times louder than the rest
EVEN = .5     # how much of the loudness is moved from the channels into their weights
ROWS = 1856   # the usual number of rows in a multiplication at 640 px; the weights are laid out for it
Ptr, Long, Int = ctypes.c_void_p, ctypes.c_long, ctypes.c_int
STEPS = dict(prep=[Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Ptr, Int, Ptr], turn=[Ptr, Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Int], split=[Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Int], join=[Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Ptr, Int, Ptr],
             add=[Ptr, Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Int], addb=[Ptr, Ptr, Ptr, Long, Int], gate=[Ptr, Ptr, Ptr, Long, Int, Ptr, Ptr, Ptr, Ptr, Int])
at = lambda t: t.data_ptr()
steps = None  # fast.cpp, once it is built


def build(work):
    """fast.cpp, made for this processor the first time it is needed."""
    global steps
    so, src = Path(work) / "fast.so", HERE / "fast.cpp"
    if not so.exists() or so.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["g++", "-O3", "-march=native", "-mprefer-vector-width=512", "-ffast-math", "-fopenmp", "-shared", "-fPIC", "-o", str(so), str(src), f"-Wl,-rpath,{sys.prefix}/lib"], check=True)
    steps = ctypes.CDLL(str(so))
    for name, kinds in STEPS.items(): getattr(steps, name).argtypes = kinds; getattr(steps, name).restype = None


class Matrix:
    """A matrix in eight bits. even: what each input channel is divided by beforehand. idx: the loud channels, which stay as they are."""
    def __init__(s, w, even, idx):
        w = w.float(); s.loud = w[:, idx].T.contiguous(); w = w * even; w[:, idx] = 0; s.rows, s.cols = w.shape
        s.scale = (w.abs().amax(1) / 127).clamp(min=1e-9); s.zero = torch.zeros(s.rows, dtype=torch.int64)
        s.packed = torch.ops.onednn.qlinear_prepack((w / s.scale[:, None]).round_().clamp_(-127, 127).to(torch.int8), [ROWS, s.cols])
    def __call__(s, q): return torch.ops.onednn.qlinear_pointwise(q, 1.0, 128, s.packed, s.scale, s.zero, None, 1.0, 0, torch.float32, "none", [], "")


def balance(heard, weights):
    """Divides loud channels and multiplies their weights instead, so that the quiet ones keep their digits. Says which ones are the loudest."""
    w = torch.stack([x.float().abs().amax(0) for x in weights]).amax(0).clamp(min=1e-5); heard = heard.clamp(min=1e-5)
    idx = (heard * w).topk(LOUD).indices.sort().values; g = (heard / heard.median()) ** EVEN / (w / w.median()) ** (1 - EVEN)
    return (g / g.median()).clamp(1e-3, 1e3), idx


class Block(nn.Module):
    """One layer of the model: attention, then the feed-forward part. Gives the same as the original but for rounding."""
    def __init__(s, b, heard, last):
        super().__init__(); a, f = b.attention, b.feed_forward; W = lambda m: m.weight.data; s.last = last; s.mod = b.adaLN_modulation if b.modulation else None
        E = [balance(h, ws) for h, ws in zip(heard, ([W(a.to_q), W(a.to_k), W(a.to_v)], [W(a.to_out[0])], [W(f.w1), W(f.w3)]))]
        s.Q, s.K, s.V, s.O, s.w1, s.w3 = Matrix(W(a.to_q), *E[0]), Matrix(W(a.to_k), *E[0]), Matrix(W(a.to_v), *E[0]), Matrix(W(a.to_out[0]), *E[1]), Matrix(W(f.w1), *E[2]), Matrix(W(f.w3), *E[2])
        s.w2 = W(f.w2).clone()  # the last one stays in sixteen bits: what goes in there is too uneven
        s.idx = [e[1].to(torch.int32).contiguous() for e in E]; s.back = [e[0][e[1]].contiguous() for e in E]
        s.m1, s.m3, s.io = W(b.attention_norm1).float() / E[0][0], W(b.ffn_norm1).float() / E[2][0], 1 / E[1][0]
        s.n1, s.n2, s.nq, s.nk = (W(m).float().contiguous() for m in (b.attention_norm2, b.ffn_norm2, a.norm_q, a.norm_k))

    def forward(s, x, attn_mask=None, freqs=None, adaln=None, *rest):
        x = x[0].float().clone().contiguous(); n, D = x.shape; turn = torch.view_as_real(freqs[0]).float().reshape(n, -1).contiguous(); m1, m3, n1, n2, c, E = s.m1, s.m3, s.n1, s.n2, LOUD, s.w1.rows
        if s.mod is not None: a, ga, f, gf = s.mod(adaln).float()[0].chunk(4); m1, m3, n1, n2 = m1 * (1 + a), m3 * (1 + f), n1 * ga.tanh(), n2 * gf.tanh()
        q, k, o = torch.empty(n, D, dtype=torch.uint8), torch.empty(n), torch.empty(n, c); loud = lambda i: (at(s.idx[i]), at(s.back[i]), c, at(o)); Q, K, V = (torch.empty(1, HEADS, n, D // HEADS, dtype=torch.bfloat16) for _ in range(3))
        steps.prep(at(x), at(m1), n, D, at(q), at(k), *loud(0))
        y = s.Q(q); steps.turn(at(y), at(s.nq), at(turn), n, HEADS, at(Q), at(o), at(s.Q.loud), c)
        y = s.K(q); steps.turn(at(y), at(s.nk), at(turn), n, HEADS, at(K), at(o), at(s.K.loud), c)
        y = s.V(q); steps.split(at(y), at(k), n, HEADS, at(V), at(o), at(s.V.loud), c)
        v = F.scaled_dot_product_attention(Q, K, V).contiguous(); steps.join(at(v), at(s.io), n, HEADS, at(q), at(k), *loud(1))
        y = s.O(q); steps.add(at(x), at(y), at(n1), n, D, at(k), at(o), at(s.O.loud), c)
        steps.prep(at(x), at(m3), n, D, at(q), at(k), *loud(2)); u, w = s.w1(q), s.w3(q); z = torch.empty(n, E, dtype=torch.bfloat16)
        steps.gate(at(u), at(w), at(k), n, E, at(z), at(o), at(s.w1.loud), at(s.w3.loud), c)
        y = F.linear(z, s.w2).contiguous(); steps.addb(at(x), at(y), at(n2), n, D)
        return (x.to(torch.bfloat16) if s.last else x)[None]


PARTS = ("noise_refiner", "context_refiner", "layers")


def loud(net, scheduler, read, size=384):
    """Listens to the original model while it draws a few small pictures: how loud does each channel get before each matrix?"""
    out, hooks = {p: [[None] * 3 for _ in getattr(net, p)] for p in PARTS}, []
    def listen(m, place, j):
        def hook(_, x): top = x[0].reshape(-1, x[0].shape[-1]).float().abs().amax(0); place[j] = top if place[j] is None else torch.maximum(place[j], top)
        hooks.append(m.register_forward_pre_hook(hook))
    for p in PARTS:
        for b, place in zip(getattr(net, p), out[p]):
            for j, m in enumerate((b.attention.to_q, b.attention.to_out[0], b.feed_forward.w1)): listen(m, place, j)
    for n, e in enumerate(read):
        x = torch.randn(16, 1, size // 8, size // 8, generator=torch.Generator().manual_seed(n)); scheduler.set_timesteps(3)
        for t in scheduler.timesteps: y = net([x.to(torch.bfloat16)], (1000 - t[None]) / 1000, [e], return_dict=False)[0][0]; x = scheduler.step(-y.float(), t, x, return_dict=False)[0]
        print("listening", n + 1, "of", len(read), flush=True)
    for h in hooks: h.remove()
    return out


def fast(net, scheduler, work):
    """Changes the layers of the model in place. If nobody has listened to it yet, it draws a few of the descriptions in the working folder first."""
    work = Path(work); build(work); note = work / "loud.pt"
    if not note.exists(): torch.save(loud(net, scheduler, [torch.load(f)["e"] for f in sorted((work / "words").glob("*.pt"))[:6]]), note)
    heard = torch.load(note)
    for p in PARTS:
        part = getattr(net, p)
        for i in range(len(part)): part[i] = Block(part[i], heard[p][i], i == len(part) - 1)
    return net
