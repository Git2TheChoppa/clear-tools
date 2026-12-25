// Draws every small animal in the valley with one multi-draw call. All species share one mesh; each animal owns a row in a "pose" texture that
// holds its bones (three texels each) and its colours. Behaviour code moves puppets about and never touches the graphics card.
import * as THREE from 'three';
import zoo from './zoo.js';
import { unpackAll } from '../../actors/meshpack.js';
import { noiseTexture } from '../../render/noisetex.js';
import { clamp, wrapPi } from '../../core/math.js';

const WIDE = 64, BONES = 20;                       // texels per row: 20 bones, then tint, then who
/** pattern: see COAT below. size: rough length in metres. sharp / far: metres at which detail drops and at which it is switched off. */
const KINDS = {
  loon: { pattern: 1, size: 0.9, sharp: 34, far: 260 }, duck: { pattern: 2, size: 0.6, sharp: 26, far: 200 }, goose: { pattern: 2, size: 1.2, sharp: 34, far: 420 }, raven: { pattern: 2, size: 0.8, sharp: 24, far: 280 },
  jay: { pattern: 6, size: 0.3, sharp: 14, far: 90 }, owl: { pattern: 3, size: 0.9, sharp: 26, far: 160 }, hare: { pattern: 4, size: 0.5, sharp: 18, far: 80 }, squirrel: { pattern: 4, size: 0.35, sharp: 13, far: 60 },
  fox: { pattern: 4, size: 1.2, sharp: 28, far: 170 }, beaver: { pattern: 4, size: 1, sharp: 22, far: 160 }, frog: { pattern: 0, size: 0.2, sharp: 6, far: 26 }, trout: { pattern: 0, size: 0.4, sharp: 10, far: 90 },
  bat: { pattern: 0, size: 0.3, sharp: 10, far: 70 }, finch: { pattern: 0, size: 0.2, sharp: 14, far: 130 }, butterfly: { pattern: 5, size: 0.1, sharp: 7, far: 40 }, dragonfly: { pattern: 7, size: 0.1, sharp: 9, far: 34 },
};

const POSE_VERT = /* glsl */`
  uniform highp sampler2D uPose; attribute vec4 skinIndex; attribute vec4 skinWeight;`;
const POSE_MAIN = /* glsl */`
  int poseRow = int(getIndirectIndex(gl_DrawID)); vec4 pA = vec4(0.0), pB = pA, pC = pA;
  for (int i = 0; i < 4; i++) { float w = skinWeight[i]; if (w <= 0.0) continue; int b = int(skinIndex[i]) * 3; pA += w * texelFetch(uPose, ivec2(b, poseRow), 0); pB += w * texelFetch(uPose, ivec2(b + 1, poseRow), 0); pC += w * texelFetch(uPose, ivec2(b + 2, poseRow), 0); }`;
const POSE_POINT = 'transformed = vec3(dot(pA, vec4(position, 1.0)), dot(pB, vec4(position, 1.0)), dot(pC, vec4(position, 1.0)));';

/** What a vertex colour cannot do: barbs, bars, checkers, fur, and wings the sun shines through. */
const COAT = /* glsl */`
  uniform sampler2D uNoise; varying vec3 vRest; varying vec4 vX; flat varying vec4 vTint; flat varying vec4 vWho; float coatRough; float coatBump;
  #ifndef USE_FOG
  uniform vec4 uSunDir, uSunCol;
  #endif
  vec3 coat(vec3 c) {
    vec3 p = vRest; int who = int(vWho.x + 0.5); float keep = vX.y, seed = vWho.y; coatRough = mix(0.86, 0.16, vX.x); coatBump = 0.0;
    vec3 grain = texture2D(uNoise, p.zy * 2.3 + p.x * 1.7 + seed).rgb - 0.5; bool under = !gl_FrontFacing;
    if (vX.z > 0.0 && under) c = mix(c, vec3(0.72, 0.7, 0.66) * vX.z, 0.85);
    c = mix(c, vTint.rgb * (0.55 + 0.9 * dot(c, vec3(0.6, 1.0, 0.4)) / (0.25 + dot(c, vec3(0.6, 1.0, 0.4)))), vTint.a * (1.0 - keep));
    if (who == 1) {                                        // loon: checkerboard back, striped collar
      if (vX.w < 0.01 && p.y > 0.0) {
        float th = atan(p.x, p.y + 0.06), back = step(-0.2, p.z) * smoothstep(0.3, 0.2, p.z); vec2 g = vec2(th * 7.0, p.z * 46.0); float big = smoothstep(0.2, 0.0, abs(p.z - 0.02)); vec2 f = abs(fract(g) - 0.5); float dot2 = step(f.x, 0.16 + 0.17 * big) * step(f.y, 0.1 + 0.2 * big), blur = smoothstep(0.35, 1.1, max(fwidth(g.x), fwidth(g.y)));
        c = mix(c, vec3(0.74), back * step(abs(th), 1.15) * mix(dot2, 0.2 * big, blur) * smoothstep(0.02, 0.05, p.y));
        float collar = smoothstep(0.118, 0.124, p.y) * smoothstep(0.166, 0.16, p.y) * smoothstep(0.018, 0.026, abs(p.x)) + smoothstep(0.196, 0.2, p.y) * smoothstep(0.212, 0.208, p.y) * smoothstep(0.016, 0.02, abs(p.x)); float s = p.z * 150.0 + p.y * 40.0; c = mix(c, vec3(0.74), collar * step(p.z, -0.2) * mix(step(0.45, fract(s)), 0.5, smoothstep(0.4, 1.0, fwidth(s))));
      }
    } else if (who == 2) c *= 1.0 + grain.r * 0.7 + grain.b * 0.25;
    else if (who == 3) {                                   // owl: smoky bars, and a face like two dinner plates
      if (p.y > 0.445 && p.z < -0.045 && keep < 0.5) {
        float d = length(vec2(abs(p.x) - 0.044, p.y - 0.53)), ring = 0.5 + 0.5 * sin(d * 520.0 + sin(atan(p.y - 0.53, abs(p.x) - 0.044) * 5.0) * 0.8); c = mix(vec3(0.105, 0.093, 0.08), vec3(0.19, 0.175, 0.15), mix(ring, 0.5, smoothstep(0.003, 0.009, fwidth(d)))) * smoothstep(0.012, 0.03, d);
        float brow = abs(abs(p.x) - 0.007 - max(0.0, p.y - 0.535) * 0.42 - max(0.0, 0.5 - p.y) * 0.5); c = mix(c, vec3(0.42, 0.4, 0.36), smoothstep(0.011, 0.005, brow) * smoothstep(0.585, 0.56, p.y) * smoothstep(0.46, 0.475, p.y)); c = mix(c, vec3(0.06, 0.052, 0.045), smoothstep(0.07, 0.078, d) * step(0.045, abs(p.x)));
      } else {
        float bars = sin(p.y * 210.0 + grain.r * 14.0 + sin(p.x * 40.0) * 1.2), streak = texture2D(uNoise, vec2(p.x * 9.0 + seed, p.y * 1.6)).r; c *= mix(0.66 + 0.15 * bars * smoothstep(0.3, 0.1, fwidth(p.y) * 33.0) - 0.34 * smoothstep(0.52, 0.72, streak), 1.0, keep);
        c = mix(c, vec3(0.4, 0.385, 0.35), smoothstep(0.445, 0.437, p.y) * smoothstep(0.418, 0.426, p.y) * smoothstep(0.062, 0.05, abs(p.x)) * smoothstep(0.01, 0.018, abs(p.x)) * step(p.z, -0.05));
      }
    } else if (who == 4) c *= mix(0.86 + 0.75 * texture2D(uNoise, vec2(p.y * 9.0 + p.x * 9.0, p.z * 2.4 + seed)).b * (0.8 + grain.r), 1.0, vX.x);
    else if (who == 5) {                                   // butterflies: tiger swallowtail, or white admiral when tinted
      float edge = max(abs(p.x) * 24.0 - 0.02, (p.z + 0.004) * 27.0); bool hind = p.z > 0.004; vec2 w = vec2(abs(p.x), p.z); float rim = hind ? smoothstep(0.022, 0.026, length(w - vec2(0.004, 0.0)) ) : smoothstep(0.034, 0.038, length(w - vec2(0.0, -0.008)));
      if (vTint.a > 0.5) { float band = smoothstep(0.003, 0.0015, abs(length(w - vec2(0.0, -0.012)) - 0.026)); c = mix(vec3(0.012, 0.012, 0.018), vec3(0.78), band * (1.0 - keep)); c = mix(c, vec3(0.02, 0.055, 0.17), hind ? smoothstep(0.024, 0.027, length(w)) * (1.0 - keep) : 0.0); }
      else { float t = hind ? 0.0 : step(0.55, fract((w.x * 0.8 - p.z * 0.35) * 95.0)) * step(p.z, -0.008) * step(0.008, w.x); c = mix(c, vec3(0.012), max(rim, t) * (1.0 - keep)); if (hind) c = mix(c, vec3(0.05, 0.12, 0.42), smoothstep(0.003, 0.001, abs(length(w) - 0.029)) * (1.0 - keep)); }
    } else if (who == 6) {                                 // jay: seen from very close, so every barb counts
      if (vX.w < 0.01 && keep < 0.5) { float along = p.z * 0.8 - p.y * 0.6, th = atan(p.x, p.y - 0.09 + p.z * 0.4); vec3 hair = texture2D(uNoise, vec2(th * 2.6, along * 4.0)).rgb, fine = texture2D(uNoise, vec2(th * 7.0, along * 9.0)).rgb; float k = (hair.b - 0.5) * 0.5 + (fine.b - 0.5) * 0.45 + (hair.r - 0.5) * 0.35; c *= 1.0 + k * (1.0 - vX.x); coatBump = k * 0.0011 * (1.0 - vX.x); }
      else c *= 0.8 + 0.4 * texture2D(uNoise, vec2(p.x * 3.0, p.z * 30.0 + p.x * 14.0)).b;
    } else if (who == 7 && vX.x > 0.9) {                   // dragonfly wings are mostly not there
      if (fract(sin(dot(floor(p.xz * 900.0), vec2(12.9, 78.2))) * 43758.5) > 0.42) discard; coatRough = 0.12;
    }
    return max(c, vec3(0.0));
  }`;

export function createTroupe(G, slots = 96) {
  const data = new Float32Array(WIDE * slots * 4), pose = new THREE.DataTexture(data, WIDE, slots, THREE.RGBAFormat, THREE.FloatType); pose.needsUpdate = true;
  const kinds = {}, parts = []; let verts = 0, tris = 0;
  for (const [name, o] of Object.entries(KINDS)) {
    const pack = zoo[name], geo = unpackAll(pack), n = pack.bones.length, b = {}, parent = new Int8Array(n), pivot = new Float32Array(n * 3); pack.bones.forEach((q, i) => { b[q.name] = i; parent[i] = q.parent ? b[q.parent] : -1; pivot.set(q.pos, i * 3); });
    kinds[name] = { name, ...o, n, b, parent, pivot, geo, lods: [], tris: geo.map((g) => g.index.count / 3) }; for (const g of geo) { verts += g.attributes.position.count; tris += g.index.count; parts.push([name, g]); }
  }
  const material = makeMaterial(G, pose), mesh = new THREE.BatchedMesh(slots, verts, tris, material);
  mesh.perObjectFrustumCulled = mesh.sortObjects = mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthMaterial(pose); mesh.layers.enable(1); mesh.name = 'wildlife';
  for (const [name, g] of parts) kinds[name].lods.push(mesh.addGeometry(g)); for (let i = 0; i < slots; i++) mesh.setVisibleAt(mesh.addInstance(0), false); G.scene.add(mesh);
  const free = Array.from({ length: slots }, (_, i) => slots - 1 - i), cast = new Set(), W = new Float32Array(BONES * 12); let lodScale = 1;

  /** Bones to rows of the texture. Each bone turns about its rest position: yaw, then roll, then pitch. */
  function write(a) {
    const { n, parent, pivot } = a.kind, { rot, off, scl } = a, s0 = a.scale, base = a.slot * WIDE * 4;
    const cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), cp = Math.cos(a.pitch), sp = Math.sin(a.pitch), cr = Math.cos(a.roll + a.spin), sr = Math.sin(a.roll + a.spin);
    // yaw * pitch * roll of the whole animal
    const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp, r10 = cp * sr, r11 = cp * cr, r12 = -sp, r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp;
    for (let i = 0; i < n; i++) {
      const j = i * 3, q = i * 12, p = parent[i], X = rot[j], Y = rot[j + 1], Z = rot[j + 2], s = scl[i]; let a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3, dx = pivot[j] + off[j], dy = pivot[j + 1] + off[j + 1], dz = pivot[j + 2] + off[j + 2];
      if (p < 0) { a0 = r00 * s0; a1 = r01 * s0; a2 = r02 * s0; a3 = a.x; b0 = r10 * s0; b1 = r11 * s0; b2 = r12 * s0; b3 = a.y; c0 = r20 * s0; c1 = r21 * s0; c2 = r22 * s0; c3 = a.z; }
      else { const k = p * 12, m = p * 3; dx -= pivot[m]; dy -= pivot[m + 1]; dz -= pivot[m + 2]; a0 = W[k]; a1 = W[k + 1]; a2 = W[k + 2]; a3 = W[k + 3]; b0 = W[k + 4]; b1 = W[k + 5]; b2 = W[k + 6]; b3 = W[k + 7]; c0 = W[k + 8]; c1 = W[k + 9]; c2 = W[k + 10]; c3 = W[k + 11]; }
      const tx = a0 * dx + a1 * dy + a2 * dz + a3, ty = b0 * dx + b1 * dy + b2 * dz + b3, tz = c0 * dx + c1 * dy + c2 * dz + c3;
      const u = Math.cos(X), v = Math.sin(X), e = Math.cos(Y), f = Math.sin(Y), g = Math.cos(Z), h = Math.sin(Z);
      const m00 = e * g * s, m01 = (f * v - e * h * u) * s, m02 = (e * h * v + f * u) * s, m10 = h * s, m11 = g * u * s, m12 = -g * v * s, m20 = -f * g * s, m21 = (f * h * u + e * v) * s, m22 = (e * u - f * h * v) * s;
      const A0 = a0 * m00 + a1 * m10 + a2 * m20, A1 = a0 * m01 + a1 * m11 + a2 * m21, A2 = a0 * m02 + a1 * m12 + a2 * m22, B0 = b0 * m00 + b1 * m10 + b2 * m20, B1 = b0 * m01 + b1 * m11 + b2 * m21, B2 = b0 * m02 + b1 * m12 + b2 * m22, C0 = c0 * m00 + c1 * m10 + c2 * m20, C1 = c0 * m01 + c1 * m11 + c2 * m21, C2 = c0 * m02 + c1 * m12 + c2 * m22;
      W[q] = A0; W[q + 1] = A1; W[q + 2] = A2; W[q + 3] = tx; W[q + 4] = B0; W[q + 5] = B1; W[q + 6] = B2; W[q + 7] = ty; W[q + 8] = C0; W[q + 9] = C1; W[q + 10] = C2; W[q + 11] = tz;
      const px = pivot[j], py = pivot[j + 1], pz = pivot[j + 2], o = base + q;
      data[o] = A0; data[o + 1] = A1; data[o + 2] = A2; data[o + 3] = tx - A0 * px - A1 * py - A2 * pz; data[o + 4] = B0; data[o + 5] = B1; data[o + 6] = B2; data[o + 7] = ty - B0 * px - B1 * py - B2 * pz; data[o + 8] = C0; data[o + 9] = C1; data[o + 10] = C2; data[o + 11] = tz - C0 * px - C1 * py - C2 * pz;
    }
    const o = base + BONES * 12; data[o] = a.tint[0]; data[o + 1] = a.tint[1]; data[o + 2] = a.tint[2]; data[o + 3] = a.tint[3]; data[o + 4] = a.kind.pattern; data[o + 5] = a.seed;
  }

  return {
    kinds, mesh, material, write, get size() { return cast.size; },
    /** A puppet: put it somewhere (x, y, z, yaw, pitch, roll, scale), bend it (rot, off, scl per bone), and it is drawn until given back. */
    take(name) {
      const kind = kinds[name], slot = free.pop(); if (slot === undefined) return null;
      const a = { kind, slot, x: 0, y: -99, z: 0, yaw: 0, pitch: 0, roll: 0, spin: 0, scale: 1, rot: new Float32Array(kind.n * 3), off: new Float32Array(kind.n * 3), scl: new Float32Array(kind.n).fill(1), tint: [1, 1, 1, 0], seed: slot * 0.137 % 1, show: true, seen: false, dist: 0, lod: -1,
        /** Turn a bone: x pitch, y yaw, z roll. */
        turn(bone, x, y = 0, z = 0) { const i = bone * 3; a.rot[i] = x; a.rot[i + 1] = y; a.rot[i + 2] = z; }, move(bone, x, y, z) { const i = bone * 3; a.off[i] = x; a.off[i + 1] = y; a.off[i + 2] = z; } };
      cast.add(a); return a;
    },
    /** A second stage for one puppet: draws it in the view-model scene, close up and in full detail. It must be the first one taken. */
    closeUp(a) {
      const g = a.kind.geo[0], m = new THREE.BatchedMesh(1, g.attributes.position.count, g.index.count, makeMaterial(G, pose)); m.perObjectFrustumCulled = m.sortObjects = m.frustumCulled = false; m.addInstance(m.addGeometry(g)); m.setVisibleAt(0, false); m.name = 'visitor'; G.vm.scene.add(m);
      return { mesh: m, show(on) { m.visible = on; m.setVisibleAt(0, on); if (on) pose.needsUpdate = true; } };
    },
    give(a) { if (!a || !cast.delete(a)) return; mesh.setVisibleAt(a.slot, false); a.seen = false; free.push(a.slot); },
    /** Decides who is in the picture, before anybody spends time on posing them. */
    look(cam) {
      const e = cam.matrixWorld.elements, cx = e[12], cz = e[14], cy = e[13], yaw = Math.atan2(e[8], e[10]), level = Math.abs(e[9]) < 0.6, half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.12;
      for (const a of cast) { const dx = a.x - cx, dz = a.z - cz, d = (a.dist = Math.hypot(dx, dz, a.y - cy)); a.seen = a.show && d < a.kind.far * lodScale && (!level || d < 6 + a.kind.size * 4 || Math.abs(wrapPi(Math.atan2(-dx, -dz) - yaw)) < half + a.kind.size / d); }
    },
    draw() {
      let any = false; for (const a of cast) {
        const v = a.seen; if (v !== mesh.getVisibleAt(a.slot)) mesh.setVisibleAt(a.slot, v); if (!v) continue; any = true; write(a);
        const k = a.kind, n = k.lods.length, lod = a.dist < k.sharp * lodScale * (n > 2 ? 0.18 : 1) ? 0 : n > 2 && a.dist < k.sharp * lodScale ? 1 : n - 1; if (lod !== a.lod) { a.lod = lod; mesh.setGeometryIdAt(a.slot, k.lods[lod]); mesh.setVisibleAt(a.slot, false); mesh.setVisibleAt(a.slot, true); }
      }
      mesh.visible = any; if (any) pose.needsUpdate = true;
    },
    setDetail(k) { lodScale = clamp(k, 0.35, 1.5); for (const a of cast) a.lod = -1; },
    tris() { let t = 0; for (const a of cast) if (a.seen) t += a.kind.tris[Math.max(0, a.lod)]; return t; },
  };
}

function patch(s, pose) { s.uniforms.uPose = { value: pose }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + POSE_VERT).replace('#include <batching_vertex>', '#include <batching_vertex>' + POSE_MAIN).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + POSE_POINT); }
function depthMaterial(pose) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => patch(s, pose); return m; }
function makeMaterial(G, pose) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    patch(s, pose); s.uniforms.uNoise = { value: noiseTexture(G) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aExtra; varying vec3 vRest; varying vec4 vX; flat varying vec4 vTint; flat varying vec4 vWho;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(vec3(dot(pA.xyz, objectNormal), dot(pB.xyz, objectNormal), dot(pC.xyz, objectNormal)));')
      .replace(POSE_POINT, POSE_POINT + `\nvRest = position; vX = aExtra; vTint = texelFetch(uPose, ivec2(${BONES * 3}, poseRow), 0); vWho = texelFetch(uPose, ivec2(${BONES * 3 + 1}, poseRow), 0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = coat(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = coatRough;')
      .replace('#include <normal_fragment_maps>', 'if (coatBump != 0.0) { vec3 bx = dFdx(-vViewPosition), by = dFdy(-vViewPosition), r1 = cross(by, normal), r2 = cross(normal, bx); float bd = dot(bx, r1); normal = normalize(abs(bd) * normal - sign(bd) * (dFdx(coatBump) * r1 + dFdy(coatBump) * r2)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (vX.w > 0.0) { float through = max(-dot(inverseTransformDirection(normal, viewMatrix), uSunDir.xyz), 0.0); reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol.rgb * (uSunCol.w * through * vX.w * 0.2); }');
  };
  return m;
}
