// Moose antlers, grown from a few numbers. First version: right API, simple shape. The viewmodel owner replaces the inside.
// Frame: origin at the pedicle (where the antler meets the skull), +Y up, -Z forward, side +1 = the animal's right (+X outward), -1 = left.
import * as THREE from 'three';
import { RNG, clamp, lerp } from '../core/math.js';

/** Reach of one antler sideways from its pedicle, in metres. size 0.6 yearling, 1 prime bull, 1.5 legend. */
export const antlerReach = (size) => 0.12 + 0.62 * size;
/** Geometry in metres with position, normal, uv, color. opts: {size, points (both sides together), seed, velvet 0..1, side, detail 0 far | 1 mid | 2 first person}. */
export function buildAntler({ size = 1, points = 12, seed = 1, velvet = 0, side = 1, detail = 1 } = {}) {
  const r = new RNG(seed * 7919 + (side > 0 ? 3 : 5)), R = antlerReach(size), parts = []; const seg = [5, 8, 12][detail]; const add = (g, m) => { g.applyMatrix4(m); parts.push(g); };
  const tube = (a, b, ra, rb) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(rb, ra, d.length(), seg, 1).translate(0, d.length() / 2, 0); add(g, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const V = (x, y, z) => new THREE.Vector3(x * side, y, z), beam = V(R * 0.38, R * 0.12, R * 0.02); tube(V(0, 0, 0), beam, 0.034 * (0.5 + 0.5 * size), 0.028 * (0.5 + 0.5 * size));
  const n = Math.max(1, Math.round(points / 2)), brow = n > 3 ? Math.min(3, Math.floor(n / 3)) : n > 1 ? 1 : 0, top = n - brow; if (size > 0.45) { const g = new THREE.SphereGeometry(1, seg * 2, seg).scale(R * 0.36, 0.018 * (0.5 + size * 0.5), R * 0.24); add(g, new THREE.Matrix4().compose(V(R * 0.66, R * 0.36, R * 0.08), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0.72 * side)), new THREE.Vector3(1, 1, 1))); }
  for (let i = 0; i < top; i++) { const t = top > 1 ? i / (top - 1) : 0.5, a = lerp(-0.9, 0.75, t); const s = V(R * (0.62 + 0.24 * Math.cos(a)), R * (0.42 + 0.12 * Math.cos(a)), R * (0.08 + 0.26 * Math.sin(a))), L = R * r.range(0.2, 0.34); tube(s, s.clone().add(V(L * 0.5 * Math.cos(a), L * 0.85, L * 0.45 * Math.sin(a))), 0.017 * size + 0.006, 0.004); }
  for (let i = 0; i < brow; i++) { const s = V(R * (0.3 + 0.1 * i), R * 0.14, 0); tube(s, s.clone().add(V(R * (0.05 + 0.12 * i), R * r.range(0.16, 0.28), -R * r.range(0.34, 0.46))), 0.017 * size + 0.006, 0.004); }
  const pos = [], nor = [], uv = [], col = [], idx = []; for (const g of parts) { const o = pos.length / 3, p = g.attributes.position; g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); uv.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); const tip = clamp((p.getY(i) / R - 0.35) * 1.4); const c = velvet > 0.5 ? [0.16, 0.1, 0.065] : [lerp(0.2, 0.55, tip), lerp(0.12, 0.43, tip), lerp(0.065, 0.29, tip)]; col.push(...c); } for (let i = 0; i < g.index.count; i += 3) idx.push(o + g.index.getX(i), o + g.index.getX(i + 1), o + g.index.getX(i + 2)); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** Places junk can hang from, in the same frame as buildAntler: [{pos:[x,y,z], dir:[x,y,z] outward, r: thickness there}], best (outermost, most visible from the eyes) first. */
export function snagPoints({ size = 1, points = 12, seed = 1, side = 1 } = {}) { const R = antlerReach(size); return [[0.78, 0.4, -0.12], [0.6, 0.34, -0.2], [0.42, 0.16, -0.3], [0.92, 0.62, 0.05], [0.7, 0.6, 0.2]].map(([x, y, z]) => ({ pos: [x * R * side, y * R, z * R], dir: [side * 0.5, 0.6, -0.4], r: 0.02 })); }
const mats = {}; /** Shared material. velvet 0..1. */
export function antlerMaterial(G, { velvet = 0 } = {}) { const k = velvet > 0.5 ? 'v' : 'b'; return (mats[k] ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: velvet > 0.5 ? 0.95 : 0.62, metalness: 0 })); }
