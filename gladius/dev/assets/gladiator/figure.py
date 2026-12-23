# The sculpted gladiator body: morphed from CC0 data (see ../mh.py), hands closed into fists, expressed for the game's own skeleton.
# figure(shape) -> dict: v (verts, metres, feet at 0, +Z front), f (quads), uv, uvloops, W (verts x game bones), bind (4x4 per bone), offs (bone offsets), eyes ...
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, mh, functools
Y = 'macrodetails/'
SIDES = 'lr'
def arms(up, sh, lo, th, kn): return {**{'armslegs/%s-upperarm-muscle-incr' % s: up for s in SIDES}, **{'armslegs/%s-upperarm-shoulder-muscle-incr' % s: sh for s in SIDES}, **{'armslegs/%s-lowerarm-muscle-incr' % s: lo for s in SIDES}, **{'armslegs/%s-upperleg-muscle-incr' % s: th for s in SIDES}, **{'armslegs/%s-lowerleg-muscle-incr' % s: kn for s in SIDES}}
def limb(t, k): return {'armslegs/%s-%s' % (s, t): k for s in SIDES}
HERO = {Y + 'caucasian-male-young': 1, Y + 'proportions/male-young-maxmuscle-averageweight-idealproportions': 1, Y + 'universal-male-young-maxmuscle-averageweight': 1.1,
        **arms(1.1, 1.0, 1.1, .55, .6), 'torso/torso-vshape-incr': .85, 'torso/torso-muscle-dorsi-incr': .9, 'torso/torso-muscle-pectoral-incr': .9, 'torso/torso-scale-horiz-incr': .3, 'stomach/stomach-tone-incr': 1.1,
        'neck/neck-scale-horiz-incr': .9, 'neck/neck-scale-depth-incr': .7, 'head/head-square': .55, **limb('hand-scale-incr', 1.3), **limb('lowerarm-scale-depth-incr', .75), **limb('lowerarm-scale-horiz-incr', .75), **limb('upperarm-scale-depth-incr', .45), **limb('upperarm-scale-horiz-incr', .45),
        **limb('lowerleg-scale-depth-incr', .3), **limb('lowerleg-scale-horiz-incr', .3), **limb('foot-scale-incr', .5)}
SHAPES = {'hero': HERO}
BODY = 'body_male_muscle_13290'
# clR / clL (collar bones) lift the shoulder when the arm goes up; the arms keep hanging off the chest in the hierarchy and are moved by the same amount.
# game bones: name, parent. fistR / fistL follow a part of the hand rotation (the grip slips, a wrist does not bend 80 degrees)
GB = [('body', -1), ('spine', 0), ('chest', 1), ('head', 2), ('shR', 2), ('elR', 4), ('hR', 5), ('shL', 2), ('elL', 7), ('hL', 8), ('thR', 0), ('knR', 10), ('ftR', 11), ('thL', 0), ('knL', 13), ('ftL', 14), ('fistR', 5), ('fistL', 8), ('clR', 2), ('clL', 2), ('pdR', 2), ('pdL', 2), ('kF', 0), ('kB', 0)]
GI = {n: i for i, (n, _) in enumerate(GB)}
def bone_map(name):
    b, side = (name[:-2], name[-1]) if name[-2:] in ('.L', '.R') else (name, '')
    if b in ('root', 'pelvis', 'spine05') or b.startswith('special0') and False: return {'body': 1}
    t = {'spine04': {'body': .55, 'spine': .45}, 'spine03': {'spine': 1}, 'spine02': {'spine': .65, 'chest': .35}, 'spine01': {'chest': 1}, 'breast': {'chest': 1}, 'clavicle': {'chest': .35, 'cl' + side: .65}, 'shoulder01': {'cl' + side: .75, 'sh' + side: .25},
         'neck01': {'chest': .8, 'head': .2}, 'neck02': {'chest': .4, 'head': .6}, 'neck03': {'head': 1}, 'upperarm01': {'sh' + side: 1}, 'upperarm02': {'sh' + side: 1}, 'lowerarm01': {'el' + side: 1}, 'lowerarm02': {'el' + side: 1}, 'wrist': {'fist' + side: 1},
         'upperleg01': {'th' + side: 1}, 'upperleg02': {'th' + side: 1}, 'lowerleg01': {'kn' + side: 1}, 'lowerleg02': {'kn' + side: 1}, 'foot': {'ft' + side: 1}}
    if b in t: return t[b]
    if b.startswith(('metacarpal', 'finger')): return {'fist' + side: 1}
    if b.startswith('toe'): return {'ft' + side: 1}
    return {'head': 1}
def nrm(v): return v / np.linalg.norm(v)
def rot(axis, a):
    x, y, z = nrm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def about(p, R): M = np.eye(4); M[:3, :3] = R; M[:3, 3] = p - R @ p; return M
def lbs(v, W, T): h = np.c_[v, np.ones(len(v))]; return np.einsum('ij,jkl,il->ik', W, T, h)[:, :3]

def fist_pose(j, names):  # finger curls + forearm untwist, as world matrices per source bone
    T = {n: np.eye(4) for n in names}
    for S, sg in (('R', 1), ('L', -1)):
        H = lambda b: j(b + '.' + S + '____head'); f = nrm(H('finger3-1') - H('wrist')); t = nrm(H('finger2-1') - H('finger5-1')); t = nrm(t - f * (t @ f)); pn = nrm(np.cross(t, f)) * sg  # palm normal
        up, el, wr = H('upperarm01'), H('lowerarm01'), H('wrist'); hinge = nrm(np.cross(wr - el, el - up)) * 1.0; ax = nrm(wr - el)
        # neutral grip: palm normal along the elbow hinge, pointing at the body's middle
        want = hinge * (1 if hinge[0] * sg > 0 else -1); want = nrm(want - ax * (want @ ax)); cur = nrm(pn - ax * (pn @ ax)); a = np.arctan2(np.cross(cur, want) @ ax, cur @ want)
        T_half, T_full = about(el, rot(ax, a * .5)), about(el, rot(ax, a)); T['lowerarm02.' + S] = T_half
        hand = [n for n in names if n.endswith('.' + S) and n.startswith(('wrist', 'metacarpal', 'finger'))]
        for n in hand: T[n] = T_full
        R = T_full[:3, :3]; P = lambda b: (T_full @ np.r_[H(b), 1])[:3]; f2, pn2, t2 = R @ f, R @ pn, R @ t
        for k in (2, 3, 4, 5):
            M = T_full.copy(); spread = {2: -.02, 3: .0, 4: .0, 5: .02}[k] * sg
            for q, ang in ((1, 1.12), (2, 1.62), (3, 1.0)):
                p0 = (M @ np.r_[H('finger%d-%d' % (k, q)), 1])[:3]; d = nrm((M @ np.r_[j('finger%d-%d.%s____tail' % (k, q, S)), 1])[:3] - p0); axis = np.cross(f2, pn2)
                Rq = rot(axis, ang) if q > 1 else rot(axis, ang) @ rot(pn2, spread); M = about(p0, Rq) @ M; T['finger%d-%d.%s' % (k, q, S)] = M
        M = T_full.copy()  # thumb: over the front of the grip, across the first two fingers
        for q, rv in ((1, (f2, -1.0 * sg)), (2, (t2, -.7 * sg)), (3, (t2, -.75 * sg))):
            p0 = (M @ np.r_[H('finger1-%d' % q), 1])[:3]; M = about(p0, rot(rv[0], rv[1])) @ M; T['finger1-%d.%s' % (q, S)] = M
    return T

@functools.lru_cache(None)
def figure(shape='hero', body=BODY, fist=True):
    base = mh.base_verts(SHAPES[shape]) * .1; b = mh.fit(body, base * 10) * .1; y0 = b[:, 1].min(); base[:, 1] -= y0; b[:, 1] -= y0
    bones = [x['name'] for x in mh.weights()[0]]; j = lambda n: mh.joint(base, n); W = mh.proxy_weights(body)
    T = fist_pose(j, bones) if fist else {n: np.eye(4) for n in bones}; TT = np.stack([T[n] for n in bones]); v = lbs(b, W, TT)
    jt = lambda b_, S, e='head': (T[b_ + '.' + S] @ np.r_[j('%s.%s____%s' % (b_, S, e)), 1])[:3]
    # game weights
    G = np.zeros((len(v), len(GB)))
    for i, n in enumerate(bones):
        for g, k in bone_map(n).items(): G[:, GI[g]] += W[:, i] * k
    # bind frames: position = joint, -Y along the limb, X along the hinge
    pos, R = np.zeros((len(GB), 3)), [np.eye(3)] * len(GB)
    pos[GI['body']] = (0, 1.0, 0); pos[GI['spine']] = (0, 1.085, 0); pos[GI['chest']] = (0, 1.3, 0); pos[GI['head']] = (0, j('head____head')[1] - .02, .012)
    def frame(d, hinge): y = -nrm(d); x = nrm(hinge - y * (hinge @ y)); return np.stack([x, y, np.cross(x, y)], 1)
    for S, sg in (('R', 1), ('L', -1)):
        up, el, wr = jt('upperarm01', S), jt('lowerarm01', S), jt('wrist', S); kn = jt('finger3-1', S)
        h = nrm(np.cross(wr - el, el - up)); h = h if h[0] > 0 else -h
        pos[GI['sh' + S]], pos[GI['el' + S]], pos[GI['h' + S]] = up, el, wr; R[GI['sh' + S]] = frame(el - up, h); R[GI['el' + S]] = frame(wr - el, h); R[GI['h' + S]] = frame(kn - wr, h); pos[GI['fist' + S]] = wr; R[GI['fist' + S]] = R[GI['h' + S]]
        hp, k, an = jt('upperleg01', S), jt('lowerleg01', S), jt('foot', S); X = np.array([1., 0, 0]); toe = j('toe2-1.%s____head' % S) - an; yaw = np.arctan2(toe[0], toe[2]) * .55
        pos[GI['th' + S]], pos[GI['kn' + S]], pos[GI['ft' + S]] = hp, k, an; R[GI['th' + S]] = frame(k - hp, rot(np.array([0., 1, 0]), yaw * .5) @ X); R[GI['kn' + S]] = frame(an - k, rot(np.array([0., 1, 0]), yaw * .7) @ X); R[GI['ft' + S]] = rot(np.array([0., 1, 0]), yaw)
        cl = jt('clavicle', S); pos[GI['cl' + S]] = cl; pos[GI['pd' + S]] = up  # pd = shoulder plate: turns with part of the arm's rotation
    pos[GI['kF']] = (0, 1.0, .12); pos[GI['kB']] = (0, 1.0, -.10)  # hinges of the loincloth, front and back
    bind = np.stack([np.vstack([np.c_[R[i], pos[i]], [0, 0, 0, 1]]) for i in range(len(GB))])
    # offsets of the runtime skeleton (every rotation zero = limbs hanging straight down); legs are exactly 0.44 + 0.44 as the animation expects
    off = np.zeros((len(GB), 3))
    for i, (n, p) in enumerate(GB):
        if p < 0: continue
        d = pos[i] - pos[p]; L = np.linalg.norm(d)
        if n[:2] in ('el', 'kn', 'ft') or n in ('hR', 'hL', 'fistR', 'fistL'): off[i] = (0, -(0.44 if n[:2] in ('kn', 'ft') else L), 0)
        else: off[i] = d
    off[GI['fistR']] = off[GI['hR']]; off[GI['fistL']] = off[GI['hL']]
    f, fu, uv = mh.mesh_of(body)
    return dict(v=v, f=np.array(f), uv=uv, uvloops=np.array(fu), W=G, bind=bind, off=off, base=base, T=T, bones=bones, j=j, jt=jt)

def fitted(fig, name):
    """Another proxy (low-poly body, eyes, hair) on the same figure and in the same bind pose: verts, game weights, faces, uv loops, uvs."""
    v = mh.fit(name, fig['base'] * 10) * .1; W = mh.proxy_weights(name); G = np.zeros((len(v), len(GB)))
    for i, n in enumerate(fig['bones']):
        for g, k in bone_map(n).items(): G[:, GI[g]] += W[:, i] * k
    f, fu, uv = mh.mesh_of(name); return lbs(v, W, np.stack([fig['T'][n] for n in fig['bones']])), G, f, fu, uv

def euler(x, y, z, order='XYZ'):  # three.js conventions
    X, Yy, Z = rot(np.array([1., 0, 0]), x), rot(np.array([0., 1, 0]), y), rot(np.array([0., 0, 1]), z); return {'XYZ': X @ Yy @ Z, 'YXZ': Yy @ X @ Z}[order]
def collar(a, sg):  # collar-bone rotation for a shoulder rotation: how far the arm points up / out / forward drives the lift
    d = euler(*a, 'YXZ') @ np.array([0., -1, 0]); up = np.clip((d[1] + .55) / 1.55, 0, 1); up = up * up * (3 - 2 * up); fw = d[2] * (1 - up)
    return euler(0, -sg * .16 * fw, -sg * .62 * up)  # sg +1 = right side (at -x): lifting turns about -z
def pose_mats(fig, ang, body=(0, 1.0, 0), grip=.35, lift=True):  # runtime skin matrices for a dict bone -> (x, y, z)
    M = [None] * len(GB); ang = dict(ang); C = {S: collar(ang.get('sh' + S, (0, 0, 0)), 1 if S == 'R' else -1) if lift else np.eye(3) for S in 'RL'}
    for S in 'RL': h = ang.get('h' + S, (0, 0, 0)); ang['fist' + S] = tuple(q * grip for q in h)
    for i, (n, p) in enumerate(GB):
        L = np.eye(4); L[:3, :3] = euler(*ang.get(n, (0, 0, 0)), 'YXZ' if n[:2] == 'sh' else 'XYZ'); L[:3, 3] = body if p < 0 else fig['off'][i]
        if n[:2] == 'cl': L[:3, :3] = C[n[2]]
        if n[:2] == 'sh': c0 = fig['off'][GI['cl' + n[2]]]; L[:3, 3] = c0 + C[n[2]] @ (fig['off'][i] - c0)
        M[i] = L if p < 0 else M[p] @ L
    M = np.stack(M); return M, np.einsum('ijk,ikl->ijl', M, np.linalg.inv(fig['bind']))
def top4(W): o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); return o, w / w.sum(1, keepdims=True)
