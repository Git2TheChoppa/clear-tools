# The mane: locks of hair. Every lock is a strip that grows out of the skin, follows the flow of the coat, bends under its own weight and lies on the locks behind it.
# All locks wear the same few painted strands (strands() draws them as a relief of single hairs); their colour comes from the vertices: gold at the face, near black at the breast.
import numpy as np
from clay import nrm, ss, mix
import lion as L

# ---------------------------------------------------------------- the hair itself: a relief of single strands, seen from above. Rows run from root (0) to tip
def strands(seed, w, h, up=3, n=120, kind='long'):
    """-> dict(a coverage, n normal (x across, y towards the root, z out), h height 0..1, id brightness of the single hair), all h x w"""
    r = np.random.default_rng(seed); W, H = w * up, h * up; x = (np.arange(W) + .5) / W * 2 - 1; v = ((np.arange(H) + .5) / H)[:, None]; Z = np.full((H, W), -1.); I = np.zeros((H, W)); T = np.zeros((H, W))
    parts = 5 if kind == 'long' else 3; pc = np.linspace(-.62, .62, parts) + r.normal(0, .06, parts); pt = np.clip(.86 + r.normal(0, .10, parts), .66, .985); pt[r.integers(1, parts - 1)] = .985; bend = r.normal(0, .16, parts); wave = r.normal(0, .05, (parts, 2)); ph = r.random((parts, 2)) * 6.28; lean = r.normal(0, .10)
    for i in range(n + 14):
        fly = i >= n; r0 = max(0., r.random() ** 1.5 * .21 - .015); p = int(r.integers(parts)); o = r.uniform(-1, 1); tip = min(.995, pt[p] * (1 - .16 * abs(o) ** 1.5 - .10 * r.random() ** 2)); t = np.clip(v / tip, 0, 1); own = r.random()
        mid = pc[p] * (1 - .32 * v) + bend[p] * v ** 2 + lean * v ** 2 + wave[p, 0] * np.sin(v * 5 + ph[p, 0]) + wave[p, 1] * np.sin(v * 9 + ph[p, 1]); wide = .30 * (1 - ss(.35, 1., t) * .93) * (1 + .25 * ss(0, .3, v)); u = mid + o * wide + r.normal(0, .020) * np.sin(v * r.uniform(4, 11) + r.random() * 6.28)
        if fly: u = u + r.normal(0, .22) * v ** 1.6 * 1.3
        rad = ((.014 if fly else r.uniform(.018, .046)) * (1 - ss(.45, 1.02, t)) + .006) * (.35 + .65 * ss(0, .10, v - r0)); dome = .42 * np.sqrt(np.clip(1 - o * o, 0, 1)) * (1 - .4 * v) * (.45 + .55 * ss(0, .16, v)) + .30 * (1 - np.clip(np.abs(u), 0, 1) ** 2) + r.uniform(-.12, .16); q = (x[None] - u) / rad; z = dome + .16 * np.sqrt(np.clip(1 - q * q, 0, 1)); m = (np.abs(q) < 1) & (v < tip) & (v >= r0) & (z > Z); Z = np.where(m, z, Z); I = np.where(m, own, I); T = np.where(m, t, T)
    A = Z > -.5; from scipy.ndimage import gaussian_filter as G; low = Z[A].min(); Zf = np.where(A, Z, low - .1); k = W * .5; d = lambda q: np.tanh(q / 1.6) * 1.6; gx = d(np.gradient(G(Zf, .8), axis=1) * k * .27); gy = d(np.gradient(G(Zf, .7), axis=0) * k * .16); N = np.stack([-gx, gy, np.ones_like(gx)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    ao = 1 - np.clip((G(Zf, W * .020) - Zf) * 2.2, 0, .55) - np.clip((G(Zf, W * .07) - Zf) * 1.1, 0, .35); sh = lambda q: q.reshape(h, up, w, up, *q.shape[2:]).mean((1, 3)); a = sh(A.astype(float)); on = lambda q: sh(q * A.reshape(H, W, *[1] * (q.ndim - 2))) / np.maximum(a, 1e-3).reshape(h, w, *[1] * (q.ndim - 2))
    N = on(N); return dict(a=a, n=N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-6), ao=on(ao), h=on((Zf - low) / (Z.max() - low)), id=on(I), t=on(T))
def sheet(w, h, kinds=8, seed=5):  # the strip of the atlas with all kinds side by side
    q = [strands(seed + i, w, h) for i in range(kinds)]; return {k: np.concatenate([p[k] for p in q], 1) for k in q[0]}

# ---------------------------------------------------------------- where it grows and how it flows (bind pose, world space, both sides)
def face_axis(P): q = L.world2head(P); return q  # head space: z towards the nose
EAR = np.array([.112, .122, .056])
def hairline(q): return np.interp(np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 1] - .02)), [0, 25, 50, 75, 100, 125, 150, 180], [.172, .164, .136, .146, .168, .184, .192, .197])  # the line where the face ends: over the crown, before the ears, along the cheek to the throat
def by_ear(q): return np.linalg.norm((np.c_[np.abs(q[:, 0]), q[:, 1:]] - EAR) / np.array([.054, .062, .046]), axis=1)
def in_mouth(q): f = np.float32; p = np.c_[np.abs(q[:, 0]), q[:, 1:]]; j = (p - L.JAW_AT) @ L.JAW_M + L.JAW_AT; return np.minimum(L.PALATE(*p.T.astype(f)), L.HOLLOW(*j.T.astype(f)))  # < 0 inside
def region(P, N):  # -> weight of the mane at skin points (0 none .. 1), how far back from the face (0 face .. 1 shoulder)
    q = L.world2head(P); ax = np.abs(q[:, 0]); y, z = q[:, 1], q[:, 2]
    f = hairline(q) - z; ear = by_ear(q)  # f > 0 behind the line
    X, Y, Zw = np.abs(P[:, 0]), P[:, 1], P[:, 2]; back = np.interp(Y, [.46, .56, .66, .80, .95, 1.10], [.330, .250, .215, .165, .120, .060]); g = np.minimum(ss(-.004, .012, f), ss(-.060, .035, Zw - back)); g = g * ss(.47, .53, Y) * ss(.9, 1.15, ear - .32 * ss(.105, .135, y) * ss(.085, .105, ax)) * np.where((z > .05) & (z < .40) & (y < .06), ss(.008, .016, in_mouth(q)), 1); g = g * (1 - ss(.15, .19, X) * (Y < .62))
    d = np.clip(f / .55, 0, 1); return g, d
def flow(P, N, d):  # which way the hair wants to lie
    q = L.world2head(P); c = np.array([0, .02, 0]); rad = np.stack([q[:, 0], q[:, 1] - .015, 0 * q[:, 0]], 1); rad = nrm(rad) @ L.HEAD_M.T; back = -L.HEAD_M[:, 2]; s = np.sign(P[:, 0] + 1e-9)[:, None]; near = (1 - ss(.10, .42, d))[:, None]
    top = ss(.25, .80, N[:, 1])[:, None]; side = np.array([[.35, 0, 0]]) * s; fall = np.array([0, -1., -.42]) + side * .6; face = rad * 1.0 + back * .52 + np.array([0, -.10, 0]); crest = np.array([0, .16, -1.]) + side * 1.1; chest = np.array([0, -1., .10]) + side * .25
    e = by_ear(q); away = nrm(np.stack([(np.abs(q[:, 0]) - EAR[0]) * np.sign(q[:, 0] + 1e-9), q[:, 1] - EAR[1], q[:, 2] * 0 - .03], 1)) @ L.HEAD_M.T; face = face + away * (1.5 * ss(2.1, 1.1, e) * mix(.25, 1., ss(-.045, .010, q[:, 2] - EAR[2])))[:, None];  # (hair parts before an ear and lies down behind it)
    crown = (ss(.045, .10, q[:, 1]) * ss(.075, .03, np.abs(q[:, 0])))[:, None]; face = face * (1 - crown) + (back * 1.0 + rad * .30 + side * .25) * crown; f = face * near + (fall * (1 - top) + crest * top) * (1 - near); fr = (ss(.35, .85, N[:, 2]) * (P[:, 1] < .92))[:, None]; f = f * (1 - fr) + chest * fr; return nrm(f)
def length(P, N, d):
    q = L.world2head(P); a = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 1] - .02)); near = 1 - ss(.02, .30, d); face = np.interp(a, [0, 30, 60, 90, 120, 150, 180], [.170, .175, .200, .225, .250, .260, .255]); low = ss(1.0, .62, P[:, 1]); far = .235 + .070 * low; far = far - .085 * ss(.42, .20, P[:, 2]) * ss(.70, .95, P[:, 1]); top = ss(.55, .95, N[:, 1]); far = far * (1 - top) + .165 * top; f = hairline(q) - q[:, 2]; short = mix(.30, 1., ss(.0, .075, f)) * mix(.40, 1., np.maximum(ss(1.0, 2.0, by_ear(q)), ss(.02, -.04, q[:, 2] - EAR[2]) * ss(1.10, 1.55, by_ear(q)) * ss(.16, .10, q[:, 1]))); return (face * near + far * (1 - near)) * short
def tones(q, V):  # per point: a lock starts in the colour of its root and takes on that of the place it falls over, so that gold runs into brown and brown into black
    n, R = V.shape[:2]; p = V.reshape(-1, 3); there = tone(p, region(p, None)[1]).reshape(V.shape[:3]); k = np.where(q['d'] == .6, 0, .70)[:, None, None] * RINGS[None, :, None] ** .8; return (q['tone'][:, None, None] * (1 - k) + there * k).reshape(-1)
def tone(P, d):  # 0 gold .. 1 black
    y = P[:, 1]; t = .02 + .62 * ss(.11, .48, d) + .30 * ss(.95, .66, y) * ss(.12, .36, d); return np.clip(t, 0, 1)

class Skin:  # the body as the hair sees it: a mesh to root in, a field to lie on
    def __init__(s, clay, h=.007, file=None):
        import os
        if file and os.path.exists(file): q = np.load(file); s.v, s.f = q['v'], q['f']
        else:
            s.v, s.f = clay.mesh((0, .40, -.10), (.36, 1.32, 1.00), h)
            if file: np.savez(file, v=s.v, f=s.f)
        s.c = clay; a, b, c = [s.v[s.f[:, i]] for i in range(3)]; n = np.cross(b - a, c - a); s.area = np.linalg.norm(n, axis=1) / 2; s.n = nrm(n)
    def scatter(s, n, seed):  # points on both sides with their normals
        r = np.random.default_rng(seed); i = r.choice(len(s.f), n, p=s.area / s.area.sum()); a, b = np.sqrt(r.random(n)), r.random(n); P = s.v[s.f[i, 0]] * (1 - a)[:, None] + s.v[s.f[i, 1]] * (a * (1 - b))[:, None] + s.v[s.f[i, 2]] * (a * b)[:, None]; N = s.n[i].copy(); m = r.random(n) < .5; P[m, 0] *= -1; N[m, 0] *= -1; return P, N
def thin(P, rad, seed, first=None):  # dart throwing: keeps points at least rad apart
    from scipy.spatial import cKDTree; o = np.random.default_rng(seed).permutation(len(P)); keep = []; t = cKDTree(P); dead = np.zeros(len(P), bool)
    for i in o:
        if dead[i]: continue
        keep.append(i); dead[t.query_ball_point(P[i], rad[i])] = True
    return np.array(keep)
RINGS = np.array([0, .30, .64, 1.])
def grow(skin, P, N, F_, Len, W, lift, seed, K=12, pile=.055, weight=1., own_way=None):  # -> centre lines (n, K + 1, 3) and the outward direction along them
    r = np.random.default_rng(seed); n = len(P); d = nrm(F_ - N * np.sum(F_ * N, 1, keepdims=True) * .8 + N * lift[:, None] + r.normal(0, .10, (n, 3))); X = [P - N * .006]; O = [N]; p = X[0]; ds = (Len / K)[:, None]; curl = r.normal(0, 1., (n, 3)) * .55
    for k in range(K):
        t = (k + 1) / K; p = p + d * ds; c = np.asarray(pile) * np.minimum(Len / .22, 1.3) * (np.sin(min(t * 1.35, 1.57)) ** 1.1) * (.55 + .75 * r.random(n) if k == 0 else 1); c = c if k else c * .5
        if k == 0: own = .55 + .75 * r.random(n)
        c = np.where(own > 0, c * own, c); q = p.copy(); q[:, 0] = np.abs(q[:, 0]); dist = skin.c.at(q); g = skin.c.normal(q, .004); g[:, 0] *= np.where(p[:, 0] < 0, -1, 1); lost = ~(np.linalg.norm(g, axis=1) > .5); g[lost] = O[-1][lost]; push = np.clip(c - dist, 0, .05); p = p + g * push[:, None]
        X.append(p); O.append(g); new = nrm(p - X[-2]); F2 = flow_at(p, g) if own_way is None else own_way; d = nrm(new + (np.array([0, -1., 0]) * .9 * weight + F2 * .5) * ds * 6 * (.4 + t) + curl * ds * 2.2 - g * np.sum(new * g, 1, keepdims=True) * .30)
    return np.stack(X, 1), np.stack(O, 1)
def flow_at(p, g): d = region(p, g)[1]; return flow(p, g, d)
def strip(X, O, W, kind, seed, puff=.55, rings=RINGS, roll=None):
    """Low mesh of the locks: 3 points a ring. -> v (n, R, 3, 3), normal, u across (0 .. 1), t along (0 .. 1)"""
    r = np.random.default_rng(seed); n, K = X.shape[0], X.shape[1] - 1; at = rings * K; i = np.minimum(at.astype(int), K - 1); f = (at - i)[None, :, None]; C = X[:, i] * (1 - f) + X[:, i + 1] * f; T = nrm(np.gradient(X, axis=1)); T = nrm(T[:, i] * (1 - f) + T[:, i + 1] * f); Q = nrm(O[:, i] * (1 - f) + O[:, i + 1] * f); Q = nrm(Q - T * np.sum(Q * T, -1, keepdims=True)); S = nrm(np.cross(T, Q))
    a = (r.normal(0, .22, n) if roll is None else roll)[:, None, None]; S, Q = S * np.cos(a) + Q * np.sin(a), Q * np.cos(a) - S * np.sin(a); w = np.interp(rings, [0, .2, .55, 1.], [.72, 1., .98, .66])[None, :, None] * W[:, None, None] / 2; h = w * np.interp(rings, [0, .3, 1.], [.62, .62, .40])[None, :, None]
    V = np.stack([C - S * w - Q * h * .35, C + Q * h * .65, C + S * w - Q * h * .35], 2); Nn = np.stack([nrm(Q * .75 - S * .66), Q, nrm(Q * .75 + S * .66)], 2); G = O[:, i] * (1 - f) + O[:, i + 1] * f; Nn = nrm(Nn * (1 - puff) + nrm(G)[:, :, None] * puff); return V, Nn
def mane(skin, seed=3, spacing=1.03, log=True):
    P, N = skin.scatter(60000, seed); g, d = region(P, N); r = np.random.default_rng(seed + 1); keep = r.random(len(P)) < g; P, N, d = P[keep], N[keep], d[keep]; f = hairline(L.world2head(P)) - L.world2head(P)[:, 2]; edge = ss(.0, .055, f); rad = spacing * (.0235 + .0220 * ss(.08, .46, d)) * mix(.74, 1., edge); i = thin(P, rad, seed + 2); P, N, d, edge = P[i], N[i], d[i], edge[i]
    Fl = flow(P, N, d); Ln = length(P, N, d) * r.uniform(.82, 1.18, len(P)); W = (.046 + .024 * ss(.05, .4, d)) * r.uniform(.85, 1.2, len(P)) * mix(.66, 1., edge); q = L.world2head(P); up = ss(.05, .10, q[:, 1]) * ss(.10, .05, np.abs(q[:, 0])) * ss(.4, .1, d); lift = mix(1.0, .42, ss(.02, .35, d)) * (1 - .55 * up) * mix(.22, 1., edge) * mix(.35, 1., ss(1.1, 1.9, by_ear(q)));  # (the first ones lie flat on the cheek, the next rise over them)
    X, O = grow(skin, P, N, Fl, Ln, W, lift, seed + 3, pile=mix(.100, .062, ss(.02, .40, d)) * (1 - .55 * up)); tn = np.clip(tone(P, d) + r.normal(0, .07, len(P)), 0, 1)
    if log: print('locks', len(P), 'near the face', int((d < .15).sum()), flush=True)
    out = dict(P=P, N=N, d=d, X=X, O=O, W=W, L=Ln, tone=tn, kind=r.integers(0, 8, len(P))); tip = X[:, -1]; w = (region(P, N)[0] > .06) & ~((tip[:, 1] < .43) & (np.abs(tip[:, 0]) > .15) & (tip[:, 2] < .15)); h = L.world2head(tip); w &= ~((h[:, 1] > .09) & (np.abs(h[:, 0]) > .165)); return {k: a[w] for k, a in out.items()}  # (a single lock behind the edge, below the belly or beside an ear looks like a mistake)
def bunch(skin, C, D, Len, W, tone, seed, spread=.35, lift=.3, pile=.02, weight=1., n_rows=12):  # locks from given roots (the tuft at the tail, the curtain)
    r = np.random.default_rng(seed); n = len(C); s = np.array(C, float); m = s[:, 0] < 0; a = s.copy(); a[:, 0] = np.abs(a[:, 0]); N = skin.c.normal(a, .004); N[m, 0] *= -1; a = skin.c.press(a, 3, .002); a[m, 0] *= -1; D = nrm(np.asarray(D, float) + r.normal(0, spread, (n, 3)) * .35); X, O = grow(skin, a, N, D, np.asarray(Len, float), np.asarray(W, float), np.full(n, lift), seed + 1, pile=pile, weight=weight, own_way=D); return dict(P=a, N=N, d=np.full(n, .6), X=X, O=O, W=np.asarray(W, float), L=np.asarray(Len, float), tone=np.clip(np.asarray(tone, float) + r.normal(0, .05, n), 0, 1), kind=r.integers(0, 8, n))
def coat(skin, seed=3):  # the mane, the curtain under the chest, the tuft at the end of the tail
    a = mane(skin, seed); r = np.random.default_rng(seed + 50); out = [a]
    n = 12; z = np.linspace(.205, .140, n) + r.normal(0, .006, n); x = np.where(np.arange(n) % 2, 1, -1) * r.uniform(.008, .062, n); b = bunch(skin, np.stack([x, np.full(n, .55), z], 1), np.stack([r.normal(0, .10, n), np.full(n, -1.25), np.full(n, -.22)], 1), np.interp(z, [.140, .19], [.13, .24]) * r.uniform(.8, 1.2, n), np.interp(z, [.140, .17], [.034, .054]) * r.uniform(.85, 1.15, n), np.interp(z, [.140, .19], [.74, .92]), seed + 60, pile=.004, lift=1.0, weight=1.)
    b['O'] = np.repeat(nrm(np.stack([np.sign(x), np.full(n, -.15), r.normal(.15, .45, n)], 1))[:, None], b['X'].shape[1], 1); b['X'][:, :4, 1] += np.array([.034, .022, .010, .002]); out.append(b)  # (it hangs free: the flat of these locks looks to the side, not down)
    n = 15; an = np.arange(n) * 2.4; y = np.linspace(.34, .185, n); C = np.stack([np.cos(an) * .015, y, -1.012 + np.sin(an) * .015], 1); out.append(bunch(skin, C, np.stack([np.cos(an) * .40, np.full(n, -1.), np.sin(an) * .40 + .10], 1), np.linspace(.13, .17, n), np.full(n, .052), np.full(n, .93), seed + 80, pile=.012, lift=.25))
    q = {k: np.concatenate([b[k] for b in out]) for k in out[0]}; o = np.argsort(q['d'], kind='stable'); q = {k: a[o] for k, a in q.items()}  # those at the face lie on top of the ones behind: drawn first, they hide the rest before it is shaded
    q['flip'] = r.random(len(q['P'])) < .5; print('locks in all', len(q['P']), flush=True); return q
