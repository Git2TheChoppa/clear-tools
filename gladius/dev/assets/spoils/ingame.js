// The packed chest in the game's own renderer, light and tone curve (the page itself is not changed):
//   GLADIUS=<index.html> node ingame.js <folder with spoils.bin and sp_*.webp> <out prefix> [view ...] [--open deg] [--w css px] [--dpr n] [--preset id] [--q n]
//   views: front left right open top lock coin (default: front left open)
//   view reveal: the chest where players see it, in a copy of the page that carries this pack: a rare prize and a golden chest, waiting, just open and at rest
//   HARNESS=<harness.js>: judge metal only with one that really draws while a preset bakes its light. An older one leaves the first preset (dusk) without reflections: gold turns brown and the sand violet, which no player sees
const path = require('path'), fs = require('fs'), H = require(process.env.HARNESS || path.join(__dirname, '..', '..', 'harness.js'));
async function reveal(dir, out, o) {
  let h = fs.readFileSync(process.env.GLADIUS || H.GAME, 'utf8'); for (const [k, f] of [['spoils', 'spoils.bin'], ['sp_a', 'sp_a.webp'], ['sp_n', 'sp_n.webp'], ['sp_m', 'sp_m.webp']]) { const n = h.length, t = `id="as-${k}"`; if (!h.includes(t)) throw new Error('the page has no asset ' + k); h = h.replace(new RegExp(`(${t}[^>]*>)[^<]*`), (_, a) => a + fs.readFileSync(path.join(dir, f)).toString('base64')); if (h.length === n) console.log(k, 'has the size it had before'); }
  const page = out + '-page.html'; fs.writeFileSync(page, h); let G;
  try {
    G = await (await H.open({ q: o.q, w: o.w, h: 844, touch: true, dsf: o.dpr, file: page, quiet: true })).boot(); await G.ui('title'); if (o.preset) await G.js(`__G.Arena.setPreset(${JSON.stringify(o.preset)})`);
    for (const [name, r, gold] of [['rare', 2, false], ['golden', 3, true]]) {
      await G.ev(({ r, gold }) => { const g = window.__G, P = g.Prog, id = Object.keys(P.BY).find((k) => P.BY[k].r === r); P.S.tut = Object.assign(P.S.tut || {}, { asked: true }); P.S.pending = [{ id, gold }]; P.S.own[id] = 1; g.UI.reveal('title'); }, { r, gold }); const shot = async (n) => { await G.page.screenshot({ path: `${out}-${name}-${n}.png` }); console.log(`${out}-${name}-${n}.png`); };
      await G.step(1.65); await shot('waits'); for (let i = 0; i < 400 && !(await G.ev(() => window.__G.Spoils.st === 'open')); i++) await G.step(1 / 30, 'none'); await G.step(0.12); await shot('opens'); await G.step(1.95); await shot('open'); await G.ev(() => window.__G.UI.show('title')); await G.step(0.5, 'none');
    }
    G.report();
  } finally { fs.unlinkSync(page); }
  process.exit(await G.close() ? 1 : 0);
}
(async () => {
  const a = process.argv.slice(2), dir = a.shift(), out = a.shift(), o = { open: 105, w: 390, h: 420, dpr: 2, preset: '', q: 2 }, views = [];
  while (a.length) { const x = a.shift(); if (x.startsWith('--')) o[x.slice(2)] = isNaN(+a[0]) ? a.shift() : +a.shift(); else views.push(x); }
  if (!views.length) views.push('front', 'left', 'open'); if (views[0] === 'reveal') return reveal(dir, out, o);
  const F = {}; for (const f of ['spoils.bin', 'sp_a.webp', 'sp_n.webp', 'sp_m.webp']) F[f] = fs.readFileSync(path.join(dir, f)).toString('base64');
  const G = await (await H.open({ q: o.q, w: o.w, h: o.h, dsf: o.dpr, quiet: true })).boot(); await G.ui('title'); if (o.preset) await G.js(`__G.Arena.setPreset(${JSON.stringify(o.preset)})`);
  await G.ev(async ({ F }) => {
    const g = window.__G, T = THREE, st = document.createElement('style'); st.textContent = 'body>*:not(canvas):not(#gl):not(script){opacity:0!important} canvas{opacity:1!important}'; document.head.append(st); for (let e = g.renderer.domElement; e && e !== document.body; e = e.parentElement) e.style.setProperty('opacity', '1', 'important'); g.UI.display.root.visible = false;
    const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), tex = async (n, srgb) => { const t = new T.Texture(await createImageBitmap(new Blob([bytes(F[n])], { type: 'image/webp' }), { imageOrientation: 'flipY' })); t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
    const [A, N, M] = [await tex('sp_a.webp', true), await tex('sp_n.webp'), await tex('sp_m.webp')], b = bytes(F['spoils.bin']), hl = new DataView(b.buffer).getUint32(4, true), Hd = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + hl))), at = (K, off, n) => new K(b.buffer.slice(8 + hl + off, 8 + hl + off + n * K.BYTES_PER_ELEMENT));
    const mat = new T.MeshStandardMaterial({ map: A, normalMap: N, roughness: 1, metalness: 1 }); mat.onBeforeCompile = (s) => { // the same reading of the maps as in the game: occlusion, roughness, metal; the four masks tint cloth, wood, treasure and jewels
      s.uniforms.uOrm = { value: M }; s.uniforms.uRed = { value: new T.Color('#a3141c').multiplyScalar(1.5) }; s.uniforms.uGem = { value: new T.Color('#2b8cff').multiplyScalar(1.2) }; s.vertexShader = 'attribute vec4 aMk; varying vec4 vMk;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk = aMk;');
      s.fragmentShader = 'varying vec4 vMk; uniform sampler2D uOrm; uniform vec3 uRed, uGem; vec3 gOrm; float gMetal;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ngOrm = texture2D( uOrm, vMapUv ).rgb; gMetal = smoothstep( 0.16, 0.36, gOrm.b ); diffuseColor.rgb *= mix( vec3( 1.0 ), uRed, vMk.r ) * mix( vec3( 1.0 ), uGem, vMk.a );').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gOrm.g;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gOrm.r; reflectedLight.directDiffuse *= 0.55 + 0.45 * gOrm.r;\n#ifdef USE_ENVMAP\nreflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), gOrm.r, material.roughness );\n#endif'); };
    const p0 = new T.Vector3(-8, 0, 9), root = new T.Group(), P = {}; root.position.copy(p0); g.scene.add(root);
    for (const m of Hd.meshes) { const n = m.vc, p = at(Uint16Array, m.p, n * 3), q = at(Int8Array, m.nr, n * 3), v = new Float32Array(n * 3), e = new T.BufferGeometry(); for (let i = 0; i < n * 3; i++) v[i] = m.min[i % 3] + p[i] / 65535 * m.ext[i % 3]; e.setAttribute('position', new T.BufferAttribute(v, 3)); e.setAttribute('normal', new T.BufferAttribute(Float32Array.from(q, (x) => x / 127), 3)); e.setAttribute('uv', new T.BufferAttribute(at(Uint16Array, m.uv, n * 2), 2, true)); e.setAttribute('aMk', new T.BufferAttribute(at(Uint8Array, m.mk, n * 4), 4, true)); e.setIndex(new T.BufferAttribute(at(Uint16Array, m.i, m.ic), 1)); const o = (P[m.n] = new T.Mesh(e, mat)); o.castShadow = o.receiveShadow = true; o.userData = m.info || {}; }
    const hinge = new T.Group(), [hy, hz] = P.lid.userData.hinge; hinge.position.set(0, hy, hz); P.lid.position.set(0, -hy, -hz); hinge.add(P.lid); root.add(P.base, hinge, P.lock, P.coin); P.coin.visible = false;
    let sun = null; g.scene.traverse((l) => { if (l.isDirectionalLight && (!sun || l.intensity > sun.intensity)) sun = l; }); const d = new T.Vector3().subVectors(sun.position, sun.target.position), az = Math.atan2(d.x, d.z); root.rotation.y = az + 0.72; // the sun stands to the left of whoever looks at the front
    window.__chest = { P, hinge, root, V: { yaw: 0, h: 0.9, d: 2.3, y: 0.33, fov: 25 } }; g.Cam.update = () => { const c = g.camera, v = window.__chest.V, r = root.rotation.y + v.yaw * Math.PI / 180; c.position.set(p0.x + Math.sin(r) * v.d, v.h, p0.z + Math.cos(r) * v.d); c.fov = v.fov * (c.aspect < 1 ? 1 / c.aspect : 1); c.updateProjectionMatrix(); c.lookAt(p0.x, v.y, p0.z); };
  }, { F });
  const V = { front: { yaw: 0, y: 0.31, fov: 27 }, left: { yaw: -30, y: 0.31, fov: 28.5 }, right: { yaw: 30, y: 0.31, fov: 28.5 }, open: { yaw: 0, y: 0.47, fov: 27, open: 1 }, openleft: { yaw: -25, y: 0.47, fov: 28, open: 1 }, top: { yaw: 0, h: 1.75, d: 1.25, y: 0.42, fov: 28, open: 1 }, lock: { yaw: 0, h: 0.42, d: 1.4, y: 0.36, fov: 9.5 }, coin: { yaw: 0, h: 0.115, d: 0.6, y: 0.1, fov: 5.5, coin: 1 } };
  for (const n of views) {
    await G.ev(({ v, deg }) => { const c = window.__chest; Object.assign(c.V, { yaw: 0, h: 0.9, d: 2.3, y: 0.33, fov: 25 }, v); c.hinge.rotation.x = v.open ? -deg * Math.PI / 180 : 0; c.P.lock.visible = !v.open && !v.coin; c.P.base.visible = c.hinge.visible = !v.coin; c.P.coin.visible = !!v.coin; c.P.coin.position.set(0, 0.1, 0); c.P.coin.rotation.x = Math.PI / 2; }, { v: V[n], deg: o.open });
    await G.step(0.05); await G.page.screenshot({ path: `${out}-${n}.png` }); console.log(`${out}-${n}.png`);
  }
  G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('INGAME FAILED', e); process.exit(1); });
