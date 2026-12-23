# The lock (item `lock`): a lion's mask in gilt bronze that holds the bolt ring in its jaws; and the lion's paws the chest stands on (part of item `base`).
# Both are solids given as signed distances (../kit/sculpt.py), seen along rays, so that sculpt and game mesh are the same grid of rays on one chart.
import numpy as np
from common import *
from sculpt import chain, egg, ball, add, cut, march, Beast
from scipy.ndimage import gaussian_filter, gaussian_filter1d
import paint as Pt, chest
AT = np.array([0, .3860, .2560])             # the middle of the mask's back, on the keyhole plate
PIVOT = [0, .3860, .2840]

# ---------------------------------------------------------------- the lion in its own frame: x to the side, y up, z forward, back in the plane z = 0; BIG brings it to its size
BIG = np.diag([1.10, 1.10, 1.10, 1.]); PLACE = T(*AT) @ BIG
def _lock(pts, w, z, dip=.0075, strands=3.2): return dict(p=spline([(r * np.sin(np.radians(a)), r * np.cos(np.radians(a))) for r, a in pts]), w=w, z=z, dip=dip, n=strands)
# locks of one half as they lie on each other: way (radius, degrees from the crown), half widths from root to tip, heights over the back, depth of the furrows at their sides
W1, W2 = (.0100, .0128, .0088, .0004), (.0055, .0090, .0062, .0004)
OUTER = [_lock([(.036, 62), (.056, 52), (.075, 50), (.0880, 60)], W1, (.0190, .0185, .0130, .0070)), _lock([(.036, 92), (.056, 78), (.075, 77), (.0900, 88)], W1, (.0190, .0180, .0125, .0070)), _lock([(.036, 118), (.056, 107), (.076, 105), (.0910, 117)], W1, (.0185, .0175, .0120, .0070)), _lock([(.036, 146), (.056, 135), (.074, 134), (.0890, 147)], W1, (.0185, .0170, .0115, .0070)), _lock([(.034, 32), (.054, 24), (.073, 27), (.0850, 40)], W1, (.0200, .0190, .0130, .0070)),
    _lock([(.032, 16), (.054, 21), (.074, 21), (.0905, 32)], (.0092, .0120, .0092, .0004), (.0272, .0260, .0180, .0100)),
    _lock([(.028, 6), (.050, 8.5), (.069, 7), (.0868, 1)], (.0084, .0108, .0094, .0006), (.0300, .0284, .0200, .0112)),
    _lock([(.038, 50), (.058, 37), (.074, 39), (.0870, 53)], W1, (.0245, .0235, .0165, .0095)),
    _lock([(.040, 80), (.060, 65), (.077, 65), (.0910, 78)], W1, (.0235, .0225, .0160, .0090)),
    _lock([(.040, 108), (.060, 93), (.081, 91), (.0985, 104)], W1, (.0230, .0220, .0155, .0090)),
    _lock([(.040, 134), (.060, 121), (.080, 118), (.0980, 130)], W1, (.0225, .0215, .0150, .0090)),
    _lock([(.038, 164), (.058, 150), (.076, 146), (.0930, 156)], W1, (.0220, .0205, .0145, .0085)),
    _lock([(.036, 184), (.056, 176), (.075, 175), (.0965, 180)], (.0090, .0122, .0100, .0004), (.0225, .0220, .0165, .0085))]  # the last one meets its mirror image below the chin: one beard
INNER = [_lock([(.026, 12), (.042, 19), (.055, 26), (.0660, 42)], W2, (.0335, .0335, .0280, .0212), .0055, 2.), _lock([(.022, 5), (.038, 9), (.051, 9), (.0650, 18)], W2, (.0350, .0350, .0300, .0225), .0055, 2.),
    _lock([(.046, 58), (.054, 58), (.064, 61), (.0735, 72)], W2, (.0300, .0300, .0250, .0190), .0055, 2.),
    _lock([(.048, 86), (.057, 84), (.067, 86), (.0770, 97)], W2, (.0290, .0290, .0245, .0185), .0055, 2.),
    _lock([(.048, 113), (.057, 111), (.067, 113), (.0770, 124)], W2, (.0280, .0280, .0235, .0180), .0055, 2.),
    _lock([(.047, 141), (.056, 138), (.066, 140), (.0750, 151)], W2, (.0270, .0270, .0225, .0175), .0055, 2.),
    _lock([(.052, 170), (.060, 166), (.068, 166), (.0760, 173)], W2, (.0255, .0255, .0215, .0165), .0050, 2.)]
HR = .0004  # the mane is a landscape over the back: heights on a grid, so that every lock may bend and overlap as it likes
class Mane:
    def __init__(s, bare):
        s.x, s.y = np.arange(-6, 261) * HR, np.arange(-262, 263) * HR; X, Y = np.meshgrid(s.x, s.y, indexing='ij'); r = np.hypot(X, Y); s.H = np.where(r < .0700, .0065 + .012 * np.sqrt(np.clip(1 - (r / .074) ** 2, 0, 1)), -.02); s.e, s.u = np.zeros(X.shape), np.zeros(X.shape)
        for k in OUTER + INNER:
            t = np.linspace(0, 1, 60); c = k['p'](t); kn = np.linspace(0, 1, 4); W, Z = curve(kn, k['w'])(t), curve(kn, k['z'])(t); m = W.max() + .001; i = (X > c[:, 0].min() - m) & (X < c[:, 0].max() + m) & (Y > c[:, 1].min() - m) & (Y < c[:, 1].max() + m); px, py = X[i], Y[i]; best, at, side = np.full(px.shape, 9.), np.zeros(px.shape), np.zeros(px.shape)
            for a, b, w0, w1, t0, t1 in zip(c[:-1], c[1:], W[:-1], W[1:], t[:-1], t[1:]): e = b - a; q = np.clip(((px - a[0]) * e[0] + (py - a[1]) * e[1]) / (e @ e), 0, 1); dx, dy = px - a[0] - q * e[0], py - a[1] - q * e[1]; d = np.hypot(dx, dy) / (w0 + (w1 - w0) * q); n = d < best; best, at, side = np.where(n, d, best), np.where(n, t0 + (t1 - t0) * q, at), np.where(n, np.sign(e[0] * dy - e[1] * dx), side)
            v = best * side; h = np.interp(at, t, Z) - k['dip'] * (1 - np.sqrt(np.clip(1 - best ** 2, 0, 1))) * (1 - .35 * at); st = 0 if bare else -.0016 * np.abs(np.cos((v * .5 + .5) * np.pi * k['n'] + .4 * np.sin(at * 5))) ** 5 * sstep(1, .80, best) * sstep(1.02, .70, at); h = np.where(best < 1, h + st, -1); w = h > s.H[i]; s.H[i], s.e[i], s.u[i] = np.where(w, h, s.H[i]), np.where(w, 1 - best, s.e[i]), np.where(w, at, s.u[i])
        s.H = gaussian_filter(s.H, 1.6 if bare else 1.1)
    def at(s, A, x, y): from scipy.ndimage import map_coordinates; return map_coordinates(A, [((np.abs(x) - s.x[0]) / HR).ravel(), ((y - s.y[0]) / HR).ravel()], order=1, mode='nearest').reshape(np.shape(x))
    def reach(s, O, D, far=.125, n=300):  # outermost point of the landscape on the rays
        R = np.linspace(far, .012, n); out = np.zeros(D.shape[:-1]); live = np.ones(out.shape, bool); f = lambda r, d: O[2] + d[:, 2] * r - s.at(s.H, d[:, 0] * r, O[1] + d[:, 1] * r); last = np.full(out.shape, far)
        for a in R:
            i = np.nonzero(live); d = D[i]
            if not len(d): break
            q = f(a, d) <= 0; j = tuple(k[q] for k in i); hi_, lo_ = last[j], np.full(q.sum(), a); dq = d[q]
            for _ in range(9): m = (hi_ + lo_) / 2; c = f(m, dq) <= 0; lo_, hi_ = np.where(c, m, lo_), np.where(c, hi_, m)
            out[j] = lo_; live[j] = False; last[live] = a
        return out
MANE = {}
def mane(bare): MANE[bare] = MANE.get(bare) or Mane(bare); return MANE[bare]
EYE = np.array([.0235, .0125, .0375]); ER = .0080; EZ = nrm(np.array([.26, -.03, .96])); EX = nrm(np.cross([-.30, .95, .08], EZ)); EY = np.cross(EZ, EX)  # eyeball; its frame: along the lids (the outer corner higher than the one at the nose), across them, the way it looks
def lids(x, y, k=1.): p = np.clip(1 - (x / (.0090 * k)) ** 2, -1, 1); return np.maximum(y - .0034 * k * p, -y - .0040 * k * np.sign(p) * np.abs(p) ** .8) * .85  # the opening between the lids, negative inside
def face(P, bare=False):  # bare: for the game mesh, without the small folds that only the texture can show
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); b = np.stack([np.sqrt(P[..., 0] ** 2 + .0045 ** 2), P[..., 1], P[..., 2]], -1); E = lambda c, r, q=q: egg(q, c, r); C_ = lambda pts, k=.004, q=q: chain(q, pts, k)  # b: without a crease in the middle
    f = E((0, .0040, .0060), (.0540, .0580, .0300)); f = add(f, E((0, .0330, .0200), (.0300, .0220, .0200)), .010)  # skull, forehead
    f = add(f, E((.0350, -.0060, .0220), (.0170, .0190, .0190)), .010)  # cheekbones
    f = add(f, C_([(.0050, .0340, .0350, .0100), (.0055, .0150, .0450, .0088), (.0060, .0000, .0530, .0084), (.0060, -.0080, .0565, .0080)], .005, b), .006)  # broad bridge of the nose
    f = add(f, C_([(.0062, .0205, .0465, .0060), (.0170, .0268, .0442, .0088), (.0310, .0312, .0345, .0080), (.0430, .0275, .0215, .0048)], .005), .0045)  # heavy brows, drawn down to the nose
    f = add(f, E((.0130, -.0215, .0480), (.0172, .0142, .0190)), .005); f = add(f, C_([(.0220, -.0240, .0430, .0100), (.0330, -.0300, .0310, .0085), (.0400, -.0360, .0190, .0060)], .006), .006)  # muzzle, lips running back
    f = cut(f, E(EYE + [.0005, .0005, .0085], (.0125, .0072, .0100)), .0035); f = cut(f, C_([(.0145, .0040, .0530, .0020), (.0200, -.0040, .0520, .0024), (.0270, -.0130, .0480, .0018)], .003), .0050); f = add(add(f, E((.0148, .0075, .0405), (.0050, .0060, .0060)), .004), E((.0160, -.0030, .0430), (.0050, .0070, .0055)), .004)  # sockets, the crease beside the nose
    w = q - EYE; ex, ey, ez = w @ EX, w @ EY, w @ EZ; f = add(f, ball(q, EYE, ER + .0008), .0030) if bare else np.minimum(add(f, cut(ball(q, EYE, ER + .0017), np.maximum(lids(ex, ey), -ez), .0007), .0022), ball(q, EYE, ER))  # eyes between heavy lids
    f = add(f, add(E((.0080, -.0052, .0632), (.0086, .0050, .0072), b), E((0, -.0112, .0650), (.0058, .0066, .0068)), .003), .0018); f = f if bare else cut(f, C_([(.0062, -.0098, .0722, .0016), (.0104, -.0078, .0700, .0022), (.0140, -.0052, .0650, .0014)], .001), .0014)  # nose: broad above, narrow below, nostrils like commas
    f = f if bare else cut(cut(f, C_([(0, -.0175, .0705, .0012), (0, -.0300, .0690, .0016)], 0), .0025), C_([(0, .0480, .0400, .0026), (0, .0300, .0500, .0018)], 0), .0060)  # cleft of the lip, furrow between the brows
    jaw = add(E((0, -.0560, .0270), (.0205, .0110, .0170)), C_([(.0180, -.0540, .0260, .0070), (.0330, -.0460, .0130, .0070)], .005), .006); f = add(f, jaw, .004)
    f = cut(f, E((0, -.0405, .0480), (.0235, .0078, .0250)), .0030)  # the open mouth
    f = f if bare else np.minimum(f, C_([(.0112, -.0520, .0400, .0030), (.0110, -.0460, .0420, .0006)], 0))  # the lower fangs; the upper ones are bodies of their own
    ear = cut(E((.0425, .0440, .0270), (.0115, .0130, .0090)), E((.0425, .0425, .0360), (.0072, .0088, .0085)), .0020); return add(f, ear, .0025)
O_ = np.array([0, -.0020, -.0060])
def aim(u, a, th=np.radians(86.)):  # rays from the middle of the back: u = 0 straight ahead (the nose), 1 = sideways to the outline
    t = u * th; D = np.stack([-np.sin(t) * np.sin(a), np.sin(t) * np.cos(a) - .06 * np.cos(t), np.cos(t)], -1); D = nrm(D); D[np.abs(np.sin(a)) < 1e-9, 0] = 0; return D
def lion_pos(u, a, bare=False): u, a = np.broadcast_arrays(np.asarray(u, float), np.asarray(a, float)); D = aim(u, a); P = O_ + D * np.maximum(march(lambda P: face(P, bare), np.broadcast_to(O_, D.shape), D, .135, .004, n=70), mane(bare).reach(O_, D))[..., None]; P[..., 2] = np.maximum(P[..., 2], .0004); return P
_a = np.linspace(0, np.pi, 721); _u = np.linspace(.60, 1, 101); _P = lion_pos(*np.meshgrid(_u, _a[::4], indexing='ij')); _r = np.hypot(_P[..., 0], _P[..., 1])
RIMU = gaussian_filter1d(np.interp(_a, _a[::4], _u[np.argmax(_r + 1e-3 * _u[:, None], 0)]), 6, mode='nearest')  # where the rays touch the outline of the mane
def spread(s, a): e = np.interp(a, _a, RIMU); return np.where(s < 1, s * e, e + (s - 1) * .6)  # rows of the mesh: 1 is the outline; the sculpt goes on a little way down behind it
MASK_N, PAW_N, BACK_N = 149, 96, 54  # triangles of half a mask, half a front paw, half a back paw
def mask(hi):
    u, a = axis(hi, 330, 70, 0, 1.06 if hi else 1.), axis(hi, 460, 271, 0, np.pi); U, A = mesh2(u, a); U = np.minimum(spread(U, A), 1.02); P = lion_pos(U, A, not hi); r = Relief(U)
    if hi:
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); eye = np.linalg.norm(q - EYE, axis=-1)
        dark = sstep(-.0010, -.0050, egg(q, (0, -.0405, .0480), (.0235, .0090, .0400))) * sstep(.050, .036, q[..., 2]); r.k = np.maximum(r.k, .9 * dark)
        for i in range(4): w_ = np.hypot(q[..., 0] - (.0110 + .0052 * (i % 2 + (i > 1))), q[..., 1] + (.0200 + .0044 * (i > 1) - .0012 * (i % 2))); r.add(-.0009 * np.exp(-(w_ / .0009) ** 2) * (q[..., 2] > .045))
        r.add(.00012 * wear(P, 3, .012)); out_ = P[..., 2] - gaussian_filter(P[..., 2], (20 * hi, 16 * hi), mode='nearest'); r.paint(np.clip(.5 + out_ / .0060, 0, 1))  # what stands out of its surroundings is rubbed bright
    L = .35 * parts.dn_len(P) + .65 * np.hypot(P[..., 0], P[..., 1] - P[0, 0, 1]); L = np.maximum.accumulate(L, 0); uv = np.stack([-np.sin(A) * L, np.cos(A) * L], -1)
    if hi: return sheet(P, r, uv, (0, 0, -.02), ishi=hi).moved(PLACE)
    g = net_shape(*NET()); return g.moved(PLACE)
def NET(back=False):  # points, chart and triangles of the game mesh; back: of the flat lid that closes it behind, with the same outline
    if not _net:
        u, a = axis(0, 0, 70), axis(0, 0, 271, 0, np.pi); U, A = mesh2(u, a); P = lion_pos(np.minimum(spread(U, A), 1.02), A, True); L = np.maximum.accumulate(.35 * parts.dn_len(P) + .65 * np.hypot(P[..., 0], P[..., 1] - P[0, 0, 1]), 0); uv = np.stack([-np.sin(A) * L, np.cos(A) * L], -1); m, n = P.shape[:2]; k = np.arange(m * n).reshape(m, n); V, W = P.reshape(-1, 3), uv.reshape(-1, 2)
        rim = thin(P[-1] * [1, 1, .5], 24); top, low = thin(P[:, 0], 6), thin(P[:, -1], 9); keep = [int(np.argmin(np.linalg.norm(V * [-1, 1, 1] - p, axis=1))) for p in on_eye(np.array([-.0104, 0, .0104, 0]), np.array([0, .0044, 0, -.0050]), ER + .0008)]
        while True:  # a triangle between three points of the outline lies flat on the back of the mask: such a tip gets a point on its crest or, if it is tiny, goes
            at, f = tight(V, W, [k[-1][rim], k[low, -1][::-1], [k[0, 0], *k[top, 0][1:]]], MASK_N, w=np.where(np.hypot(V[:, 0], V[:, 1]) < .055, 1.3, 1.), keep=keep); t = at[f]; flaps = t[(t >= k[-1, 0]).all(1)]
            if not len(flaps): break
            for q in flaps:
                a, b, c = np.sort(q); e, g = V[b] - V[a], V[c] - V[a]; e2, g2, d = W[b] - W[a], W[c] - W[a], W - W[a]; D = e2[0] * g2[1] - e2[1] * g2[0]; x, y = (d[:, 0] * g2[1] - d[:, 1] * g2[0]) / D, (e2[0] * d[:, 1] - e2[1] * d[:, 0]) / D
                if abs(e[0] * g[1] - e[1] * g[0]) / 2 < 6e-5: rim = [i for i in rim if i != b - k[-1, 0]]
                else: keep.append(int(np.argmax(np.where(np.minimum(np.minimum(x, y), 1 - x - y) > .12, V[:, 2], -1))))
        if np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]])[:, 2].sum() < 0: f = f[:, ::-1]
        from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector; R = V[k[-1][rim]]; q = delaunay_2d_cdt([Vector(p[:2].tolist()) for p in R], [(i, i + 1) for i in range(len(R) - 1)] + [(len(R) - 1, 0)], [], 1, 1e-9); o = [i[0] for i in q[3]]; b = np.array([[o[i] for i in t] for t in q[2]]); c = np.cross(R[b[:, 1]] - R[b[:, 0]], R[b[:, 2]] - R[b[:, 0]])[:, 2]; b[c > 0] = b[c > 0][:, ::-1]; _net.update(front=(V, W, at, f), back=(R, R[:, :2], np.arange(len(R)), b))
    return _net['back' if back else 'front']
def on_eye(x, y, r): return EYE + np.outer(x, EX) + np.outer(y, EY) + np.outer(np.sqrt(np.maximum(r * r - np.asarray(x) ** 2 - np.asarray(y) ** 2, 0)), EZ)  # places on the eyeball
_net = {}  # places round the eyes that the game mesh must have, so that the stones sit between their lids
def lion_paint(D, mat):  # gilt that many hands have touched: brow, nose and muzzle are polished, the backs of the locks have a broader sheen, so that their waves show and not the reflections in them; the furrows between them keep their dirt
    c, r, e = Pt.metal('lion', .4, 1.)(D, mat); p = np.clip(D['ext'], 0, 1); a, b = sstep(.44, .80, p)[:, None], sstep(.40, .14, p)[:, None]; c = c + (S(250, 212, 142) - c) * .82 * a; c = c + (S(46, 26, 13) - c) * .72 * b; q = D['pos'] - AT; m = sstep(.048, .062, np.hypot(q[:, 0], q[:, 1] * .94)); return c, np.clip(r + (.25 + .15 * m - r) * .8 * a[:, 0] + .25 * b[:, 0], .2, .9), e
def S(*q): return np.array(q) / 255.
def back(hi): return net_shape(*NET(True)).moved(PLACE)  # closes the mask behind
def eye(hi, pupil=False):  # a stone between the lids that takes the colour of the reward; before it a dark pupil, for the game adds its light flat to the whole stone
    if pupil: V, F = on_eye(np.array([-.0020, 0, .0020, 0]) - .0004, np.array([0, .0031, 0, -.0034]) + .0002, ER + .0019), [[0, 1, 2, 3]]
    else: x = np.array([-.0092, -.0050, 0, .0050, .0092, .0050, 0, -.0050]); p = 1 - (x / .0092) ** 2; y = np.where(np.arange(8) < 4, .0037 * p, -.0043 * p ** .8); V = np.r_[on_eye(0, 0, ER + .0014), on_eye(x, y, ER + .0010)]; k = np.arange(8); F = np.c_[0 * k, k + 1, (k + 1) % 8 + 1, 0 * k - 1]
    m = Shape(V * [-1, 1, 1], F, (V - EYE) @ np.stack([EX, EY], 1) * .35); g = np.cross(m.v[m.f[0, 1]] - m.v[m.f[0, 0]], m.v[m.f[0, 2]] - m.v[m.f[0, 0]]); return (m if g[2] > 0 else m.flip()).moved(PLACE)
def fang(hi):  # hangs from the lip before the ring; ivory, for it wears a pearl: its root lies in the shadow at the edge of that chart, its tip half way to the light middle
    V = np.array([(-.0044, -.0285, .0508), (0, -.0285, .0568), (.0044, -.0285, .0508), (-.0006, -.0505, .0516)]); m = Shape(V * [-1, 1, 1] - [.0152, 0, 0], [[0, 1, 3, -1], [1, 2, 3, -1], [2, 0, 3, -1]], np.array([(.0094, -.0026), (.0096, 0), (.0094, .0026), (.0048, 0)])); g = np.cross(m.v[1] - m.v[0], m.v[3] - m.v[0]); return (m if g[2] > 0 else m.flip()).moved(PLACE)
RR, RT = .0450, .0080; RC = np.array([0, -.0405 * BIG[1, 1] - RR, .0420 * BIG[2, 2]])
def bolt_ring(hi):
    def emb(r, a, b, P): k = np.abs(a - np.pi); r.add(.0016 * line(k, .085)); [r.add(.0013 * line(np.abs(k) - q, .045)) for q in (.22, .95, 1.15)]; r.add(.0009 * np.abs(np.cos(a * 22)) * sstep(.25, .32, k) * sstep(.92, .86, k)); r.add(.00012 * wear(P, 9, .015))
    return chest.ring(RR, RT, hi, n=(320, 64), lo=(18, 5), emb=emb).moved(T(*(AT + RC)) @ Rot((1, 0, 0), np.radians(12), (0, RR, 0)))

# ---------------------------------------------------------------- paws: a leg that hugs the corner of the plinth and stands on four toes
TOES = ((.0118, .0040, 1.02), (.0338, -.0125, .94))  # inner and outer toe of one half: place across, how far it reaches, size
def paw(P, bare=False):  # bare: for the game mesh, without the leaves' ribs and the wrinkles
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); E = lambda c, r: egg(q, c, r); C_ = lambda pts, k=.004: chain(q, pts, k)
    f = C_([(0, .1180, -.0060, .0150), (0, .1000, .0000, .0225), (0, .0700, .0020, .0235), (0, .0420, .0020, .0265)], .010); f = add(f, E((0, .0290, .0130), (.0400, .0265, .0330)), .012); toes = 9.
    for x, z, s in TOES: g = C_([(x * .86, .0300, .0260 + z, .0110 * s), (x * .98, .0335, .0470 + z, .0128 * s), (x * 1.07, .0225, .0632 + z, .0118 * s), (x * 1.10, .0118, .0690 + z, .0108 * s)], .003); toes = np.minimum(toes, g) if bare else add(toes, g, .0010)  # every toe rises to its knuckle and bends down to the ground
    f = add(f, toes, .0050); f = f if bare else cut(f, C_([(0, .0480, .0420, .0010), (0, .0360, .0640, .0024), (0, .0100, .0800, .0030)], 0), .0040); f = f if bare else cut(f, C_([(.0190, .0470, .0360, .0010), (.0225, .0340, .0560, .0024), (.0245, .0100, .0700, .0030)], 0), .0040)
    f = add(add(f, E((0, .0120, -.0140), (.0290, .0140, .0220)), .008), E((0, .0095, .0180), (.0385, .0110, .0380)), .006); leaf = np.minimum(C_([(0, .0560, .0250, .0060), (0, .0800, .0290, .0090), (0, .1040, .0240, .0080), (0, .1160, .0190, .0050)], .004), C_([(.0170, .0570, .0170, .0050), (.0215, .0790, .0190, .0078), (.0200, .1000, .0150, .0066), (.0160, .1130, .0110, .0036)], .004)); f = add(f, leaf, .0060)  # leaves round the ankle
    return np.maximum(add(f, C_([(0, .0520, .0270, .0036), (.0180, .0520, .0180, .0036), (.0270, .0520, .0000, .0036)], .003), .0018), .0002 - P[..., 1])
FOOT, FOOT0 = (Beast(f_, [(.1250, -.0060), (.1000, -.0010), (.0700, .0010), (.0480, .0060), (.0330, .0210), (.0230, .0400), (.0170, .0580)], tilt=lambda t: np.pi / 2 * (sstep(.78, 1., t) ** 1.2 - sstep(.20, 0., t) ** 1.2), far=.085) for f_ in (paw, lambda P: paw(P, True)))
_t = np.linspace(0, 1, 121); _q = FOOT0.pos(*np.meshgrid(_t, np.linspace(0, 1.8, 60), indexing='ij')); FOOT_L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(_q, axis=0), axis=2).mean(1))]; FOOT_W = gaussian_filter1d(np.interp(_t, (0, .1, .55, .65, .87, .94, 1), (.018, .026, .030, .040, .042, .026, .014)), 3, mode='nearest')  # the chart: as long as the skin over the toes is, narrow where the rays meet
PAW_AT = parts.place((-.3985, 0, .2275), (0, 1, 0), (-np.sin(np.radians(38)), 0, np.cos(np.radians(38)))) @ np.diag([1.10, 1.06, 1.10, 1.])
def foot(hi, n=PAW_N):
    t, a = axis(hi, 300, 61), axis(hi, 190, 81, 0, np.pi); Tt, A = mesh2(t, a); P = (FOOT if hi else FOOT0).pos(Tt, A); r = Relief(Tt); uv = np.stack([(A - np.pi / 2) * np.interp(Tt, _t, FOOT_W), -np.interp(Tt, _t, FOOT_L)], -1)
    if hi:
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); lf = sstep(.0550, .0600, q[..., 1]); d = np.minimum(np.abs(q[..., 0]), np.abs(q[..., 0] - .0205)); r.add(-.0014 * np.exp(-(d / .0011) ** 2) * lf); ph = (q[..., 1] - .9 * d) / .0088; r.add(.0005 * np.cos(ph * TAU) * lf * sstep(.001, .003, d)); hair = sstep(.0500, .0440, q[..., 1]) * sstep(.0230, .0330, q[..., 1]) * sstep(.034, .020, q[..., 2]); r.add(.0008 * hair * np.cos(A * 9 + 1.2 * np.sin(q[..., 1] * 160))); r.add(.00015 * wear(P, 6, .016))
        for x, z, s_ in TOES: w = q - [x * 1.03, 0, .0555 + z]; r.add(-.0007 * np.exp(-((w[..., 2] + .10 * (q[..., 1] - .03)) / .0011) ** 2) * (np.abs(w[..., 0]) < .009) * (q[..., 1] > .026)); r.add(.0009 * np.exp(-(((np.linalg.norm(q - [x * 1.10, .0205, .0775 + z], axis=-1)) - .0062) / .0012) ** 2) * (q[..., 2] > .06 + z))  # a wrinkle over each knuckle, a cuff round each claw
        return sheet(P, r, uv, np.stack([0 * Tt, FOOT.c(Tt)[..., 0], FOOT.c(Tt)[..., 1]], -1), ishi=hi).moved(PAW_AT)
    return coarse(sheet(P, r, uv, np.stack([0 * Tt, FOOT.c(Tt)[..., 0], FOOT.c(Tt)[..., 1]], -1), ishi=False), n, .6).moved(PAW_AT)
def claws(hi):  # two claws of one half: a ridge above, two sides, bent down to the sand; nobody sees them from below
    V, F = [], []
    for i, (x, z, s) in enumerate(TOES):
        for (y, zz), w, h in (((.0185, .0742), .0044, .0048), ((.0125, .0822), .0030, .0034)): V += [(x * 1.10 - w * s, y - h * .5, zz + z), (x * 1.10, y + h, zz + z), (x * 1.10 + w * s, y - h * .5, zz + z)]
        V.append((x * 1.12, .0012, .0868 + z)); k = 7 * i; F += [[k + 0, k + 3, k + 4, k + 1], [k + 1, k + 4, k + 5, k + 2], [k + 3, k + 6, k + 4, -1], [k + 4, k + 6, k + 5, -1]]
    V = np.array(V) * [-1, 1, 1]; L = np.array([0, 0, 0, .0100, .0100, .0100, .0215] * 2); m = Shape(V, F, np.stack([V[:, 0], -L], -1)); return (m if np.cross(m.v[3] - m.v[0], m.v[4] - m.v[0])[1] > 0 else m.flip()).moved(PAW_AT)
def claw_paint(D, mat): c, r, e = Pt.metal('lion', .3, .5)(D, mat); q = (D['pos'] - PAW_AT[:3, 3]) @ np.linalg.inv(PAW_AT[:3, :3]).T; z = np.where(np.abs(q[:, 0]) > .025, TOES[1][1], TOES[0][1]); u = np.clip((q[:, 2] - z - .0742) / .0130, 0, 1)[:, None]; k = S(66, 34, 14) + (S(250, 222, 160) - S(66, 34, 14)) * sstep(.12, .62, u); return k, .50 - .26 * u[:, 0], e  # dark where they leave the toe, polished at the tip
def grounded(p, ao): return ao * (.30 + .70 * sstep(-.004, .055, p[:, 1]))  # the ground they stand on takes light away from below
def paw_parts():  # the back paws are seen from one side only: a lighter mesh that wears the texture of the front ones
    own = PAW_AT @ MX @ np.linalg.inv(PAW_AT); half = lambda *Ms: [M @ N for M in Ms for N in (ID, own)]; back_ = foot(False, BACK_N); turned = [chest.C2 @ M @ chest.C2 for M in half(ID, MX)]
    return [Part('paw', foot, 'gilt', inst=half(ID, MX), paint=Pt.metal('lion', .5, .7), scale=1.10, cage=.009, ang=110, slim=1e-7, shade=grounded), Part('paw2', lambda hi: back_.moved(chest.C2), 'gilt', inst=turned, void=1, wears='paw', ang=110, slim=1e-7),
        Part('claw', claws, 'gilt', inst=half(ID, MX) + [M @ chest.C2 @ T(*(-.0045 * PAW_AT[:3, 2] / 1.10)) for M in (ID, MX)], paint=claw_paint, scale=1.4, cage=.003, ang=70, slim=1e-7, shade=grounded)]
def build():
    ITEMS['base']['parts'] += paw_parts()
    item('lock', [Part('mask', mask, 'gilt', inst=HALF, paint=lion_paint, scale=1.35, cage=.014, ang=120, slim=1e-7, dull=lambda p: sstep(.0052, .0016, (p[:, 2] - AT[2]) / BIG[2, 2]), soil=(62, 56, 64), deep=.45), Part('back', back, 'aged', inst=HALF, scale=.22, cage=.004), Part('eye', eye, 'stone', inst=HALF, void=1, wears='lid.gem', mask=(0, 0, 0, .78), slim=1e-7, ang=120), Part('pupil', lambda hi: eye(hi, True), 'void', inst=HALF, void=1, slim=1e-7), Part('fang', fang, 'gilt', inst=HALF, void=1, wears='base.pearl', slim=1e-7, ang=70), Part('ring', bolt_ring, 'gilt', inst=[ID], paint=Pt.metal('lion', .4, .8), scale=.95, cage=.004, ang=120)], pivot=PIVOT)
build()
