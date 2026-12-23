// Arm poses from intent: give the hand's place and the weapon's direction, get the joint angles of the real rig.
// node posefit.js [style ...]   reads dev/poses.js, writes the table between the `poses:start` / `poses:end` lines of index.html
// Coordinates: metres and unit vectors in the gladiator's own space: x < 0 is his right hand side, y up, z ahead; standing upright, feet at y = 0.
const H = require('./harness.js'), fs = require('fs'), path = require('path'), SRC = require('./poses.js'), PAGE = path.join(__dirname, '..', 'index.html');
(async () => {
  const only = process.argv.slice(2), G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, quiet: true })).boot(); await G.ui('title');
  const res = await G.ev(({ SRC, only }) => {
    const g = window.__G, T = THREE, J = g.Rig.J, RAD = Math.PI / 180, V = (a) => new T.Vector3().fromArray(a), log = [];
    const rig = new g.Rig.Rig({ team: 0, cos: {}, skin: g.Rig.SKIN[0], name: 'fit' }), B = rig.bones; rig.root.position.set(0, 0, 0); rig.root.rotation.set(0, 0, 0); rig.root.updateMatrixWorld(true); rig.animate(1 / 60, { vel: V([0, 0, 0]), ground: true, st: 'idle', stT: 0, pos: V([0, 0, 0]) });
    const dirOf = (d) => (d.length === 2 ? new T.Vector3(Math.sin(-d[0] * RAD) * Math.cos(d[1] * RAD), Math.sin(d[1] * RAD), Math.cos(d[0] * RAD) * Math.cos(d[1] * RAD)) : V(d).normalize()); // [yaw to his right, elevation] in degrees, or a vector
    const p = new T.Vector3(), q = new T.Quaternion(), d = new T.Vector3(), e = new T.Vector3(), s = new T.Vector3(), over = (x, a, b) => Math.max(0, a - x, x - b);
    // x = [shoulder x y z, elbow, wrist x y z] of the RIGHT arm; the left arm is solved as its mirror image
    const place = (o, x) => { B[J.body].rotation.set(0, 0, 0); B[J.spine].rotation.fromArray(o.spine); B[J.chest].rotation.fromArray(o.chest); B[J.shR].rotation.set(x[0], x[1], x[2]); B[J.elR].rotation.set(x[3], 0, 0); B[J.hR].rotation.set(x[4], x[5], x[6]); rig.spin.quaternion.identity(); rig.follow(0, 0, 1, 0); B[0].updateWorldMatrix(true, true); };
    const cost = (o, x, near, full) => {
      place(o, x); B[J.gpR].getWorldPosition(p); B[J.gpR].getWorldQuaternion(q); d.set(0, o.face ? 0 : 1, o.face ? 1 : 0).applyQuaternion(q); B[J.elR].getWorldPosition(e); B[J.shR].getWorldPosition(s);
      const dp = p.distanceTo(o.hand), dd = 1 - d.dot(o.dir); if (full) return [dp, Math.acos(Math.min(1, 1 - dd)) / RAD];
      let c = 60 * dp * dp + 2.2 * dd; if (o.face) { d.set(0, 1, 0).applyQuaternion(q); c += 0.25 * (1 - d.y); }
      const lim = [[x[0], -3.05, 1.15], [x[1], -1.65, 1.2], [x[2], -1.2, 0.35], [x[3], -2.35, -0.04], [x[4], -0.45, o.wrist || 1.75], [x[5], -0.55, 0.55], [x[6], -0.4, 0.4]]; for (const [v, a, b] of lim) { const k = over(v, a, b); c += 4 * k * k + 0.3 * k; }
      c += 0.02 * x[2] * x[2] + 0.02 * (x[5] * x[5] + x[6] * x[6]) + 0.05 * Math.max(0, e.y - s.y + 0.05) + 0.6 * Math.max(0, e.x + 0.17) ** 2; // the elbow hangs down and outside
      if (near) for (let i = 0; i < 7; i++) c += 0.003 * (x[i] - near[i]) ** 2; return c;
    };
    const simplex = (f, x0, step, n) => { const N = x0.length, P = [[f(x0), x0.slice()]]; for (let i = 0; i < N; i++) { const x = x0.slice(); x[i] += step; P.push([f(x), x]); }
      for (let it = 0; it < n; it++) { P.sort((a, b) => a[0] - b[0]); const c = Array(N).fill(0); for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) c[k] += P[i][1][k] / N; const mix = (t) => c.map((v, k) => v + t * (P[N][1][k] - v)), r = mix(-1), fr = f(r);
        if (fr < P[0][0]) { const x = mix(-2), fx = f(x); P[N] = fx < fr ? [fx, x] : [fr, r]; } else if (fr < P[N - 1][0]) P[N] = [fr, r]; else { const x = mix(fr < P[N][0] ? -0.5 : 0.5), fx = f(x); if (fx < Math.min(fr, P[N][0])) P[N] = [fx, x]; else for (let i = 1; i <= N; i++) { P[i][1] = P[i][1].map((v, k) => (v + P[0][1][k]) / 2); P[i][0] = f(P[i][1]); } } }
      P.sort((a, b) => a[0] - b[0]); return P[0]; };
    const SEEDS = [[-0.3, -0.3, -0.1, -1.4, 0.6, 0, 0], [-1.4, -0.2, 0, -0.5, 1.2, 0, 0], [-2.6, -0.3, 0, -1.1, 0.8, 0, 0], [0.7, -0.3, -0.2, -1.6, 0.9, 0, 0], [-1.2, 0.7, 0, -0.7, 1.2, 0, 0], [-1.3, -1.2, 0, -0.7, 1.0, 0, 0]];
    const solve = (o, near) => { let best = null; for (const s0 of near ? [near, ...SEEDS] : SEEDS) { const r = simplex((x) => cost(o, x, near), s0, 0.25, 220); if (!best || r[0] < best[0]) best = r; } best = simplex((x) => cost(o, x, near), best[1], 0.08, 400); return best[1]; };
    const flip = (v) => [v[0], -v[1], -v[2]], R3 = (a) => a.map((v) => +(Math.round(v * 100) / 100).toFixed(2) + 0), out = {};
    let wrist = 0; const pose = (name, o, near) => { // one key pose; near = { R, L } solution to stay close to
      const spine = o.spine || [0.06, -0.05, 0], chest = o.chest || [0, 0, 0], r = {}, sol = {};
      if (o.R) { const t = { hand: V(o.R.hand), dir: dirOf(o.R.dir || o.R.face), face: !!o.R.face, spine, chest, wrist: o.wrist || wrist }, x = (sol.R = solve(t, near && near.R)), c = cost(t, x, null, true); log.push(name + ' R ' + (c[0] * 100).toFixed(1) + ' cm ' + c[1].toFixed(0) + '°'); r.shR = R3(x.slice(0, 3)); r.elR = R3([x[3], 0, 0]); r.hR = R3(x.slice(4)); }
      if (o.L) { const m = (v) => new T.Vector3(-v.x, v.y, v.z), t = { hand: m(V(o.L.hand)), dir: m(dirOf(o.L.dir || o.L.face)), face: !!o.L.face, spine: flip(spine), chest: flip(chest), wrist: o.wrist }, x = (sol.L = solve(t, near && near.L)), c = cost(t, x, null, true); log.push(name + ' L ' + (c[0] * 100).toFixed(1) + ' cm ' + c[1].toFixed(0) + '°'); r.shL = R3(flip(x.slice(0, 3))); r.elL = R3([x[3], 0, 0]); r.hL = R3(flip(x.slice(4))); }
      if (o.chest) r.chest = o.chest; if (o.spine) r.spine = o.spine; return [r, sol];
    };
    for (const id in SRC) { if (only.length && !only.includes(id.slice(3))) continue; const S = SRC[id], O = (out[id] = {}); wrist = S.wrist; for (const k in S) if (k !== 'ap' && k !== 'wrist' && (typeof S[k] !== 'object')) O[k] = S[k]; for (const k in S) if (k !== 'ap' && typeof S[k] === 'object') { O[k] = pose(id + ' ' + k, S[k])[0]; if (S[k].two) O[k].two = S[k].two; } O.ap = {}; for (const k in S.ap) { const w = pose(id + ' ' + k + '.w', S.ap[k].w), s1 = pose(id + ' ' + k + '.s', S.ap[k].s, w[1]); O.ap[k] = { w: w[0], s: s1[0] }; } }
    return { out, log };
  }, { SRC, only });
  for (const l of res.log) console.log(l); G.report(); await G.close();
  const page = fs.readFileSync(PAGE, 'utf8'), a = '  // poses:start\n', b = '  // poses:end\n', i = page.indexOf(a), j = page.indexOf(b); if (i < 0 || j < 0) throw new Error('markers missing');
  const old = only.length ? new Function(page.slice(i, j) + 'return POSE;')() : {}, P = Object.assign({}, old, res.out), v = (x) => (Array.isArray(x) ? '[' + x.join(', ') + ']' : typeof x === 'object' ? '{ ' + Object.entries(x).map(([k, y]) => k + ': ' + v(y)).join(', ') + ' }' : String(x));
  let t = '  const POSE = {\n'; for (const id in P) { t += '    ' + id + ': {\n'; for (const k in P[id]) if (k !== 'ap') t += '      ' + k + ': ' + v(P[id][k]) + ',\n'; t += '      ap: {\n'; for (const k in P[id].ap) t += '        ' + k + ': ' + v(P[id].ap[k]) + ',\n'; t += '      },\n    },\n'; } t += '  };\n';
  fs.writeFileSync(PAGE, page.slice(0, i) + a + t + page.slice(j)); process.exit(0);
})().catch((e) => { console.error('POSEFIT FAILED', e); process.exit(1); });
