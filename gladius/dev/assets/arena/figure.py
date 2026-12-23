# Posed, dressed human figures from the CC0 body data (see ../mh.py). Everything is numpy in metres, +Y up, +Z the way the figure faces, feet at y = 0.
#   F = Figure(mods, body='body_female_generic'); F.pose({...directions...}); parts = F.parts() -> [dict(v, f, uv, uvloops, kind)]
# Posing works by aiming: each limb bone is given the world direction it should point in; bones without a target follow their parent.
import os, sys, functools
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import mh
Y = 'macrodetails/'
def macro(sex='male', age='young', race='caucasian', muscle='averagemuscle', weight='averageweight', mix=None):
    m = {Y + '%s-%s-%s' % (race, sex, age): 1, Y + 'universal-%s-%s-%s-%s' % (sex, age, muscle, weight): 1}
    if age != 'child': m[Y + 'proportions/%s-%s-%s-%s-idealproportions' % (sex, age, muscle, weight)] = .6
    if mix: m.update(mix)
    return {k: w for k, w in m.items() if k in mh._targets()[0]}

def rot_between(a, b):  # smallest rotation taking direction a to direction b
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = float(a @ b)
    if c < -.9999: p = np.cross(a, [1, 0, 0]); p = p if np.linalg.norm(p) > .1 else np.cross(a, [0, 0, 1]); p /= np.linalg.norm(p); return 2 * np.outer(p, p) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def axis_angle(ax, a): ax = np.asarray(ax, float); ax /= np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K

@functools.lru_cache(None)
def pw(name): return mh.proxy_weights(name)

class Figure:
    def __init__(s, mods, body='body_male_generic', scale=1.0):
        s.b = mh.base_verts(mods); s.body = body; s.scale = scale * .1
        s.bones = mh.weights()[0]; s.ix = {b['name']: i for i, b in enumerate(s.bones)}
        s.head = np.array([mh.joint(s.b, b['head']) for b in s.bones]); s.tail = np.array([mh.joint(s.b, b['tail']) for b in s.bones])
        s.order = []; seen = set()
        def visit(i):
            if i in seen: return
            p = s.bones[i]['parent']
            if p is not None: visit(s.ix[p])
            seen.add(i); s.order.append(i)
        for i in range(len(s.bones)): visit(i)
        s.y0 = s.b[:, 1].min(); s.pose({})
    def j(s, n, tail=False): return (s.tail if tail else s.head)[s.ix[n]]
    # aims: {bone: direction}; turns: {bone: 3x3 rotation applied on top of the parent's}; aimed chains share the direction measured from first head to last tail
    def pose(s, aims, turns=None, lift=0.0):
        turns = turns or {}; n = len(s.bones); R = np.zeros((n, 3, 3)); H = np.zeros((n, 3))
        for i in s.order:
            b = s.bones[i]; p = b['parent']; pi = s.ix[p] if p is not None else -1
            Rp = R[pi] if pi >= 0 else np.eye(3); H[i] = H[pi] + Rp @ (s.head[i] - s.head[pi]) if pi >= 0 else s.head[i]
            nm = b['name']; Rl = Rp
            if nm in turns: Rl = Rp @ turns[nm]
            if nm in aims:
                a = aims[nm]; tw = 0
                if isinstance(a, tuple) and len(a) == 2 and np.ndim(a[0]): a, tw = a
                rest = s.tail[i] - s.head[i]; a = np.asarray(a, float); Rl = rot_between(Rl @ rest, a) @ Rl
                if tw: Rl = axis_angle(a, tw) @ Rl
            R[i] = Rl
        s.R, s.H = R, H; s.lift = lift; return s
    def skin(s, W, v):  # linear blend skinning
        A = np.einsum('vb,bij->vij', W, s.R); t = np.einsum('vb,bi->vi', W, s.H - np.einsum('bij,bj->bi', s.R, s.head)); return np.einsum('vij,vj->vi', A, v) + t
    def out(s, v): o = v * s.scale; o[:, 1] += s.lift - s.y0 * s.scale; return o
    def mesh(s, name):  # a proxy (body, hair, clothes) fitted, posed and in metres
        v = s.out(s.skin(pw(name), mh.fit(name, s.b))); f, fu, uv = mh.mesh_of(name); return v, f, fu, uv
    def at(s, bone, tail=False):  # posed joint position in metres
        i = s.ix[bone]; p = s.H[i] + (s.R[i] @ (s.tail[i] - s.head[i]) if tail else 0); return s.out(p[None].copy())[0]

def drop_hidden(f, fu, name, body):  # faces of the body that a garment covers (the garment's own list of hidden base vertices, carried over by the fit)
    m, a = mh.pack('proxies/%s.pack' % name); dv = a['deleteVerts']; hid = np.zeros(20000, bool); hid[dv[dv < 20000]] = True
    r = mh.pack('proxies/%s.pack' % body)[1]['refs'].reshape(-1, 3); vh = hid[r].all(1); keep = [i for i, q in enumerate(f) if not vh[q].all()]
    return [f[i] for i in keep], [fu[i] for i in keep]

def tris(f): return np.array([t for q in f for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]])[:len(q) - 2]], np.int64)
