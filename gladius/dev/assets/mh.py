# Reader for the CC0 character data in the npm package `ara3d-data` (base mesh, morph targets, fitted proxies, bone weights; derived from MakeHuman).
# Set MHDATA to <package>/assets. Everything is returned as numpy arrays in metres, +Y up, +Z forward (the way the figure faces).
import os, gzip, json, struct, functools
import numpy as np
ROOT = os.environ.get('MHDATA', os.path.expanduser('~/.cache/gladius-dev/ara3d-data/package/assets'))
DT = {'Uint32Array': np.uint32, 'Uint16Array': np.uint16, 'Uint8Array': np.uint8, 'Int8Array': np.int8, 'Int16Array': np.int16, 'Float32Array': np.float32, 'Int32Array': np.int32}

@functools.lru_cache(None)
def pack(name):
    b = gzip.decompress(open(os.path.join(ROOT, name), 'rb').read())
    assert b[:4] == b'MHP1', name
    n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); base = 8 + n; out = {}
    for a in h['arrays']:
        out[a['name']] = np.frombuffer(b, DT[a['type']], a['length'], base + a['offset'])
    return h['meta'], out

@functools.lru_cache(None)
def _targets():
    m, a = pack('targets.pack'); return m['targets'], a

def target(name):
    T, a = _targets(); o, n, sc = T[name]; s = slice(o, o + n)
    # each axis is split into byte planes and stored as running differences (mod 2^16), like the vertex indices
    d = np.stack([np.cumsum(a[c + 'lo'][s].astype(np.uint32) | (a[c + 'hi'][s].astype(np.uint32) << 8)).astype(np.uint16).astype(np.int16).astype(np.float32) for c in 'xyz'], 1) * sc
    return np.cumsum(a['idx'][s].astype(np.int64)), d  # vertex indices are stored as gaps

def names(sub=''): return [k for k in _targets()[0] if sub in k]
def info(name): m, a = pack(name); return {k: (v.dtype, v.shape) for k, v in a.items()}, m

# ---- a human from morph weights, on any of the body topologies. Returns verts (m, feet at y=0), faces (list of quads), uv-corners, uvs
def base_verts(mods):
    m, a = pack('base.pack'); v = a['positions'].reshape(-1, 3).astype(np.float64).copy()
    for k, w in mods.items():
        if w: i, d = target(k); np.add.at(v, i, d * w)
    return v

def fit(name, v):  # a proxy (body topology, hair, clothes) fitted to the morphed base
    m, a = pack('proxies/%s.pack' % name); r = a['refs'].reshape(-1, 3).astype(np.int64); w = a['weights'].reshape(-1, 3).astype(np.float64); o = a['offsets'].reshape(-1, 3).astype(np.float64)
    sc = np.array([abs(v[int(p), ax] - v[int(q), ax]) / ref for ax, (p, q, ref) in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    return np.einsum('ij,ijk->ik', w, v[r]) + o * sc

def mesh_of(name):  # faces as vertex loops, uv loops, uv coordinates
    m, a = pack('base.pack' if name == 'base' else 'proxies/%s.pack' % name)
    fv, fu = a['faceVerts'].astype(np.int64), a['faceUVs'].astype(np.int64); sizes = a['faceSizes'].astype(np.int64) if 'faceSizes' in a else np.full(len(fv) // 4, 4)
    st = np.concatenate([[0], np.cumsum(sizes)]); return [fv[st[i]:st[i + 1]] for i in range(len(sizes))], [fu[st[i]:st[i + 1]] for i in range(len(sizes))], a['uvs'].reshape(-1, 2)

def weights():  # per base vertex: list of (bone, w); bone names, parents, joint positions helper
    m, a = pack('base.pack'); return m['bones'], m['joints'], a['wOff'], a['wBone'], a['wVal']

def proxy_weights(name):  # dense [verts x bones] weights carried from the base through the proxy fit
    bones, _, off, wb, wv = weights(); n = len(off) - 1; W = np.zeros((n, len(bones)))
    for i in range(n): W[i, wb[off[i]:off[i + 1]]] = wv[off[i]:off[i + 1]]
    if name == 'base': return W
    m, a = pack('proxies/%s.pack' % name); r = a['refs'].reshape(-1, 3).astype(np.int64); w = a['weights'].reshape(-1, 3)
    P = np.einsum('ij,ijk->ik', np.clip(w, 0, None), W[r]); return P / np.maximum(P.sum(1, keepdims=True), 1e-9)

def joint(v, name):
    _, J, *_ = weights(); return v[np.array(J[name])].mean(0)
