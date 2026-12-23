# Quantised mesh container read by Assets.meshes() in the game. Little endian: 'GMSH', u32 header bytes, JSON header (padded to 4), then the arrays.
# Per mesh: positions int16 x3 over its own box, normals int8 x3, uv uint16 x2, mask uint8 x4 (skin, team, rim mute, spare), optional skin index / weight uint8 x4, indices uint16; optional second index list (i1, ic1) on the same vertices for distant views.
import json, struct, numpy as np
def split_loops(v, f, uvl, extra=()):  # one vertex per (position, uv) pair; triangulates. uvl: uv per face loop
    tri, key, out, k = [], {}, [], 0; q = np.round(np.asarray(uvl) * 16384).astype(int)
    for face in f:
        ids = []
        for j, vi in enumerate(face):
            t = (int(vi), int(q[k + j, 0]), int(q[k + j, 1]))
            if t not in key: key[t] = len(out); out.append((int(vi), k + j))
            ids.append(key[t])
        k += len(face)
        for j in range(1, len(ids) - 1): tri.append((ids[0], ids[j], ids[j + 1]))
    a = np.array(out); return a[:, 0], np.asarray(uvl)[a[:, 1]], np.array(tri)
def normals(v, f):  # area-weighted smooth normals on the welded mesh
    n = np.zeros_like(v)
    for face in f:
        p = v[list(face)]; c = np.zeros(3)
        for i in range(1, len(face) - 1): c += np.cross(p[i] - p[0], p[i + 1] - p[0])
        for i in face: n[i] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def welded(v, f, eps=1e-5):  # smooth normals that ignore uv seams: points at the same place share one normal
    _, i = np.unique(np.round(np.asarray(v) / eps).astype(np.int64), axis=0, return_inverse=True); i = i.ravel(); n = np.zeros((i.max() + 1, 3))
    for q in f:
        p = v[list(q)]; c = sum(np.cross(p[j] - p[0], p[j + 1] - p[0]) for j in range(1, len(q) - 1))
        for a in q: n[i[a]] += c
    n = n[i]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def write(path, meshes, meta=None):
    """meshes: [dict(name, v, n, uv, tri, mask (nx4 0..1), W=None (idx, w), lod=None (tri))]"""
    heads, blobs, off = [], [], 0
    def put(a):
        nonlocal off; b = a.tobytes(); pad = -len(b) % 4; blobs.append(b + b'\0' * pad); o = off; off += len(b) + pad; return o
    for m in meshes:
        v = np.asarray(m['v'], float); lo, hi = v.min(0), v.max(0); ext = np.maximum(hi - lo, 1e-6); h = dict(n=m['name'], vc=len(v), ic=int(m['tri'].size), min=[round(float(x), 6) for x in lo], ext=[round(float(x), 6) for x in ext]); assert len(v) < 65536
        h['p'] = put(np.round((v - lo) / ext * 65535).astype(np.uint16)); h['nr'] = put(np.round(np.clip(m['n'], -1, 1) * 127).astype(np.int8)); uv = np.asarray(m['uv']); assert uv.min() > -1e-3 and uv.max() < 1.001, (m['name'], uv.min(), uv.max()); h['uv'] = put(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)); h['mk'] = put(np.round(np.clip(m['mask'], 0, 1) * 255).astype(np.uint8))
        if m.get('W') is not None:
            ix, wt = m['W']; q = np.round(wt * 255).astype(int); q[:, 0] += 255 - q.sum(1); h['si'] = put(ix.astype(np.uint8)); h['sw'] = put(q.astype(np.uint8))
        h['i'] = put(np.asarray(m['tri']).astype(np.uint16))
        if m.get('lod') is not None and len(m['lod']) < len(m['tri']): h['ic1'] = int(m['lod'].size); h['i1'] = put(np.asarray(m['lod']).astype(np.uint16))
        if m.get('info'): h['info'] = m['info']
        heads.append(h)
    j = json.dumps(dict(meshes=heads, **(meta or {})), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as fh: fh.write(b'GMSH' + struct.pack('<I', len(j)) + j + b''.join(blobs))
    return off + len(j) + 8
