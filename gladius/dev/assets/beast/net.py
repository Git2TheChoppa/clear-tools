# The game mesh: even triangles whose size follows a wish (fine at the face, the toes and the joints), kept on the sculpt all the time. Split long edges, collapse short ones,
# flip for even valences, relax along the surface; the rim (x = 0) stays in its plane.
import numpy as np
from clay import nrm
def edges(f):  # -> unique edges, index of the three edges of every face, faces per edge (-1 none)
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, i, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); i = i.ravel(); fe = i.reshape(3, -1).T; o = np.argsort(i, kind='stable'); st = np.r_[0, np.cumsum(c)][:-1]; fi = np.tile(np.arange(len(f)), 3)[o]; ef = np.full((len(u), 2), -1); ef[:, 0] = fi[st]; two = c > 1; ef[two, 1] = fi[st[two] + 1]; return u, fe, ef
def split(v, f, size, k=4 / 3):
    for _ in range(12):
        u, fe, ef = edges(f); L = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) / (size(v[u].mean(1)) * k); w = np.where(L > 1, L + np.arange(len(L)) * 1e-9, 0)
        if not (w > 0).any(): break
        best = w[fe].max(1); ok = w > 0
        for s in (0, 1): j = ef[:, s]; ok &= (j < 0) | (w >= best[np.maximum(j, 0)])
        ids = np.nonzero(ok)[0]; new = np.full(len(u), -1); new[ids] = len(v) + np.arange(len(ids)); v = np.concatenate([v, v[u[ids]].mean(1)]); hit = new[fe]; which = hit.max(1) >= 0; k_ = hit.argmax(1); g = f[which]; q = k_[which]; m = hit[which, q]; r = np.arange(len(g)); a, b, c = g[r, q], g[r, (q + 1) % 3], g[r, (q + 2) % 3]; f = np.concatenate([f[~which], np.stack([a, m, c], 1), np.stack([m, b, c], 1)])
    return v, f
def collapse(v, f, size, k=.8):
    u, fe, ef = edges(f); rim = np.zeros(len(v), bool); rim[u[ef[:, 1] < 0]] = True; s = size(v[u].mean(1)); L = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) / s; cand = np.nonzero(L < k)[0]; cand = cand[np.argsort(L[cand])]; nb = [set() for _ in v]; vf = [[] for _ in v]
    for a, b in u: nb[a].add(int(b)); nb[b].add(int(a))
    for i, q in enumerate(f): [vf[j].append(i) for j in q]
    lock = np.zeros(len(v), bool); to = np.arange(len(v)); v = v.copy(); sv = size(v)
    for e in cand:
        a, b = map(int, u[e])
        if lock[a] or lock[b]: continue
        edge_rim = ef[e, 1] < 0
        if rim[a] and rim[b] and not edge_rim: continue
        if len(nb[a] & nb[b]) != (1 if edge_rim else 2): continue
        if rim[b] and not rim[a]: a, b = b, a
        p = v[a] if rim[a] and not rim[b] else (v[a] + v[b]) / 2; ring = (nb[a] | nb[b]) - {a, b}
        if any(np.linalg.norm(v[j] - p) > 1.32 * sv[j] for j in ring): continue
        bad = False
        for c in (a, b):
            for t in vf[c]:
                q = f[t]
                if a in q and b in q: continue
                P = v[q]; n0 = np.cross(P[1] - P[0], P[2] - P[0]); P = P.copy(); P[list(q).index(c)] = p; n1 = np.cross(P[1] - P[0], P[2] - P[0])
                if n0 @ n1 < .2 * np.linalg.norm(n0) * np.linalg.norm(n1) or np.linalg.norm(n1) < 1e-12: bad = True; break
            if bad: break
        if bad: continue
        v[a] = p; to[b] = a; lock[a] = lock[b] = True
        for j in ring: lock[j] = True
    f = to[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]; k_, i = np.unique(f, return_inverse=True); return v[k_], i.reshape(-1, 3)
def flip(v, f):
    u, fe, ef = edges(f); rim = np.zeros(len(v), bool); rim[u[ef[:, 1] < 0]] = True; val = np.bincount(u.ravel(), minlength=len(v)); want = np.where(rim, 4, 6); f = f.copy(); busy = np.zeros(len(f), bool); have = {(int(a), int(b)) for a, b in u}; n = nrm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])); done = 0
    for (a, b), (p, q) in zip(u.tolist(), ef.tolist()):
        if q < 0 or busy[p] or busy[q] or n[p] @ n[q] < .3: continue
        c = int(f[p].sum() - a - b); d = int(f[q].sum() - a - b)
        if (min(c, d), max(c, d)) in have: continue
        dev = lambda x, y: (val[x] + y - want[x]) ** 2
        if dev(a, -1) + dev(b, -1) + dev(c, 1) + dev(d, 1) >= dev(a, 0) + dev(b, 0) + dev(c, 0) + dev(d, 0): continue
        i = list(f[p]).index(a); fw = f[p][(i + 1) % 3] == b; x, y = (a, b) if fw else (b, a); t1, t2 = (x, d, c), (d, y, c); m = n[p] + n[q]; ok = True  # (p runs x -> y -> c)
        for t in (t1, t2):
            w = np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]); l = np.linalg.norm(w)
            if l < 1e-12 or w @ m < .5 * l * np.linalg.norm(m): ok = False
        if not ok: continue
        f[p], f[q] = t1, t2; busy[p] = busy[q] = True; val[a] -= 1; val[b] -= 1; val[c] += 1; val[d] += 1; have.discard((min(a, b), max(a, b))); have.add((min(c, d), max(c, d))); done += 1
    return f, done
def relax(v, f, size, press, k=.5):
    u, fe, ef = edges(f); rim = np.zeros(len(v), bool); rb = ef[:, 1] < 0; rim[u[rb]] = True; s = np.zeros_like(v); w = np.zeros(len(v)); g = size(v)
    for a, b in ((0, 1), (1, 0)): m = ~rim[u[:, a]] | rb; i, j = u[m, a], u[m, b]; q = 1 / g[j]; np.add.at(s, i, v[j] * q[:, None]); np.add.at(w, i, q)
    c = s / np.maximum(w, 1e-9)[:, None]; n = np.zeros_like(v); N = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n, f[:, i], N) for i in range(3)]; n = nrm(n); d = (c - v) * k; d -= n * np.sum(d * n, 1, keepdims=True) * ~rim[:, None]; flat = np.abs(v[:, 0]) < 1e-9; v = v + d; v = press(v); v[flat, 0] = 0; return v
def net(v, f, size, press, rounds=9, log=''):
    import time; t = time.time()
    for i in range(rounds):
        v, f = split(v, f, size); v, f = collapse(v, f, size); f, a = flip(v, f); f, b = flip(v, f); v = relax(v, f, size, lambda p: p); v = relax(v, f, size, press)
        if log: print(log, i, len(v), len(f), 'flips', a, b, round(time.time() - t, 1), flush=True)
    if log: print(log, len(v), 'verts', len(f), 'tris', flush=True)
    return v, f
