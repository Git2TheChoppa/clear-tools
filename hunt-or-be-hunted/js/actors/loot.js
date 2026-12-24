// The junk on your antlers, as models. Ids match content/loot.js. First version: coloured lumps with the right API. The viewmodel owner replaces the inside.
import * as THREE from 'three';
const C = { cap: 0xff6a13, lights: 0x2f6a3a, chair: 0x2f6fb0, pan: 0x1c1c1e, net: 0x55603a, cowbell: 0xb08a3a, tire: 0x161616, cone: 0xff5a10, nest: 0x6b5232, phone: 0x111318, ring: 0xffd21f, cooler: 0xc23a2e, hammock: 0xc9b58a, sign: 0xf2c21a, disco: 0xcfd4da, trap: 0x4a4a48, wreath: 0x24542c, pants: 0x3f5a82 };
/** One item as a Group. Origin = the point that hooks over a tine, the thing hangs toward -Y. Real size in metres. detail: 0 third person, 1 first person.
 *  userData: {swing: 0 rigid .. 1 loose, length: m from hook to centre of mass, light?: {color, intensity}} */
export function buildLoot(id, { detail = 1 } = {}) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshStandardMaterial({ color: C[id] ?? 0x888888, roughness: 0.7 })); m.position.y = -0.12; m.castShadow = true; g.add(m); g.userData = { swing: 0.6, length: 0.12 }; g.name = 'loot:' + id; return g; }
export const LOOT_IDS = Object.keys(C);
