// Plays whole Gauntlet runs with scripted players and prints how far they got: the balance tool of the run mode (dev only).
//
//   node run-play.js --skill 0 --runs 10 --seed 3 [--max 20] [--daily] [--altar] [--fresh] [--q 0] [--json out.json] [--verbose] [--full] [--hands '{"see":0.9}'] [--book '{"best":24,"runs":1,"stake":1}']
//
// skill 0 = somebody's first evening (mashes, sees a third of the red shapes), 1 = knows the buttons, 2 = good (dodges, parries, drafts for pairs),
// 3 = quick thumbs: always on the run, strikes in passing, hardly ever a shield, fetches fury from the pads, drafts for damage. (With the numbers of the first Gauntlet these hands
//     won twenty bouts and more on their first run: they are what the difficulty is measured by. grace is a fudge: the share of blows which a real thumb sees coming and a script does not.)
// Nothing is looked at here, so poses, plates, crowd and sparks are skipped (--full plays with all of it; the sim does not know the difference).
// The players use the real input path (Input.move / down / pressed), so everything a finger can do is what they can do, and nothing else.
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1] === undefined || A[i + 1].startsWith('--') ? true : A[i + 1]; };

// ---- installed in the page: window.__play(options) → { runs: [...] }
function player() {
  const G = window.__G, V = window.__V, SK = [
    { see: 0.35, react: 0.5, dodge: 0.08, block: 0.05, parry: 0, combo: 2.4, rest: 0.55, heavy: 0.06, boost: 0.3, hop: 0.2, pick: 0, flee: 0, mash: 0.24 },
    { see: 0.72, react: 0.34, dodge: 0.4, block: 0.3, parry: 0.08, combo: 3, rest: 0.3, heavy: 0.18, boost: 0.7, hop: 0.75, pick: 1, flee: 0.25, mash: 0.17 },
    { see: 0.94, react: 0.23, dodge: 0.8, block: 0.45, parry: 0.4, combo: 3, rest: 0.16, heavy: 0.3, boost: 1, hop: 0.95, pick: 2, flee: 0.5, mash: 0.13 },
    { see: 0.9, react: 0.25, dodge: 0.7, block: 0.015, parry: 0.005, combo: 3, rest: 0.1, heavy: 0.1, boost: 1, hop: 0.95, pick: 3, flee: 0.5, dash: true, wary: 2, out: 0.5, grace: 0.6, mash: 0.12 }];
  const hyp = Math.hypot, R = (a, b) => a + Math.random() * (b - a), HARD = { iron: 2, warpath: 2.4, lust: 2, price: 1.6, arsenal: 1.8, eye: 1.4, moonless: 1.2, quick: 1.4, ember: 1, bolt: 1, silver: 1, skin: 0.8 }; // (what somebody takes who reads only the numbers)
  window.__drive = (skill) => {
    const In = G.Input, K = Object.assign({}, SK[skill], window.__hands), D = { x: 0, y: 0, down: {}, pr: {}, prev: {} }, orig = { move: In.move, down: In.down, pressed: In.pressed }, mv = { x: 0, y: 0 }, Q = [], seen = new Map(), sky = []; let t = 0, busy = 0, side = 1, guardTill = 0, run = null, swing = new Map();
    In.move = () => { mv.x = D.x; mv.y = D.y; return mv; }; In.down = (n) => !!D.down[n]; In.pressed = (n) => !!D.pr[n];
    const ring = G.FX.ring; G.FX.ring = function (p, c, r0, r1, life) { if (r0 === 3.6 && life === 1.35) sky.push({ x: p.x, z: p.z, e: t + 1.35 }); return ring.apply(this, arguments); }; // the called strikes of the storm are private to their module: the ring on the sand is how a player knows them, too
    const go = (x, z) => { const l = hyp(x, z) || 1, fx = Math.sin(G.Cam.yaw), fz = Math.cos(G.Cam.yaw); x /= l; z /= l; D.y = x * fx + z * fz; D.x = x * -fz + z * fx; };
    const hold = (b, a, d) => Q.push({ b, a: t + a, e: t + a + d }), roll = (x, z) => { run = { x, z, e: t + 0.5 }; hold('jump', 0, 0.05); hold('jump', 0.13, 0.05); busy = t + 0.42; };
    // is the player standing in something red? returns the way out and the time left
    const danger = (me) => {
      const A = G.Gauntlet, px = me.pos.x, pz = me.pos.z; let o = null; const put = (k, x, z, left, d) => { let s = seen.get(k); if (!s) seen.set(k, (s = { t, ok: Math.random() < K.see })); if (!s.ok || t - s.t < K.react) return; if (!o || left < o.left) o = { x, z, left, d, k }; };
      for (const g of G.Match.glads) { const c = g.cast; if (!c || !g.alive || g.team === me.team) continue;
        if ((c.id === 'quake' || c.id === 'leap') && !(c.hit || c.land)) { const dx = px - c.x, dz = pz - c.z, d = hyp(dx, dz); if (d < c.o.r + 0.6) put(c.tele[c.tele.length - 1], d > 0.2 ? dx : 1, dz, (c.id === 'leap' ? c.wind + c.air : c.wind) - c.t, c.o.r + 0.6 - d); }
        else if (c.id === 'rush' && c.ph < 2) { const s = Math.sin(c.yaw), q = Math.cos(c.yaw), dx = px - g.pos.x, dz = pz - g.pos.z, a = dx * s + dz * q, b = dx * -q + dz * s; if (a > -1 && a < c.len + 2 && Math.abs(b) < c.o.w + 1) put(c.ln, -q * (b >= 0 ? 1 : -1), s * (b >= 0 ? 1 : -1), c.ph === 0 ? c.wind - c.t + a / c.o.sp : a / c.o.sp, c.o.w + 1 - Math.abs(b)); }
        else if (c.id === 'veil' && c.ph === 1 && !c.hit) { const dx = px - g.pos.x, dz = pz - g.pos.z, d = hyp(dx, dz); if (d < 3.7) put(c.tele[c.tele.length - 1], dx, dz, c.wind - c.t, 3.7 - d); }
        else if ((c.id === 'bash' || c.id === 'sand') && !c.hit) { const dx = px - g.pos.x, dz = pz - g.pos.z, d = hyp(dx, dz); if (d < (c.id === 'bash' ? 3.4 : 6.6)) put(c.tele[0], -Math.cos(c.yaw) * side + Math.sin(c.yaw) * 0.4, Math.sin(c.yaw) * side + Math.cos(c.yaw) * 0.4, (c.id === 'bash' ? 0.42 : 0.55) - c.t, 1.5); }
      }
      for (const q of A.SHOTS) if (q.foe && !q.down) { const dx = px - q.x, dz = pz - q.z, d = hyp(dx, dz); if (d < q.r + 0.5) put(q, d > 0.2 ? dx : side, dz, q.sec - q.t, q.r + 0.5 - d); }
      for (let i = sky.length - 1; i >= 0; i--) { const q = sky[i]; if (t > q.e) { sky.splice(i, 1); continue; } const dx = px - q.x, dz = pz - q.z, d = hyp(dx, dz); if (d < 3.8) put(q, d > 0.2 ? dx : side, dz, q.e - t, 3.8 - d); }
      return o;
    };
    // a lion: whoever lies under him hammers. The mark on the sand is answered once for every leap, as well as these hands can: a step aside, the shield, the shield at the last moment, a held blow into the air, or not at all
    let lp = null; const lion = (me, d) => {
      if (me.st === 'pinned') { if (t > busy) { hold('atk', 0, 0.05); busy = t + K.mash * R(0.8, 1.25); } return true; }
      for (const g of G.Match.glads) {
        const M = g.beast; if (!M || !g.alive || g.team === me.team || (M.s !== 'crouch' && M.s !== 'leap')) continue; const a = M.aim, dx = a.x - g.pos.x, dz = a.z - g.pos.z, l = hyp(dx, dz) || 1, due = M.due;
        if ((!lp || lp.g !== g || lp.n !== M.leaps) && hyp(a.x - me.pos.x, a.z - me.pos.z) < 2.8) { const c = Math.random(); lp = { g, n: M.leaps, t, j: R(-1, 1) * K.react * 0.3, how: Math.random() > K.see ? '' : c < K.dodge ? 'aside' : c < K.dodge + K.block ? 'shield' : c < K.dodge + K.block + K.parry ? 'parry' : c > 0.9 ? 'air' : '' }; }
        if (!lp || lp.g !== g || lp.n !== M.leaps || t - lp.t < K.react * 0.6) continue;
        if (lp.how === 'aside' && due < 0.56 + lp.j) { const s = (me.pos.x - a.x) * -dz + (me.pos.z - a.z) * dx >= 0 ? 1 : -1; go(-dz / l * s, dx / l * s); return true; }
        if (lp.how === 'shield' && due < 0.62 + lp.j) { d.block = true; go(-dx, -dz); D.x *= 0.05; D.y *= 0.05; return true; }
        if (lp.how === 'parry' && due < 0.17 + lp.j * 0.4) { lp.how = 'done'; hold('block', 0, 0.2); busy = t + 0.3; }
        if (lp.how === 'air' && due < 0.64 + lp.j) { lp.how = 'done'; hold('atk', 0, 0.36); busy = t + 0.7; }
      }
      return false;
    };
    // quick thumbs: in at full tilt, one to three blows in passing, out on the other side and round again; low on fury he runs over a pad on the way, badly hurt he keeps his distance until a foe has just missed, and one on his last legs is not left alone
    let out = 0, ox = 0, oz = 0, after = null; const dash = (me, e, l, ux, uz, near, d) => {
      const sp = hyp(me.vel.x, me.vel.z), done = e.hp < e.hpMax * 0.14 || e.vulnT > G.Sim.time || e.st === 'stagger' || e.st === 'getup' || e.st === 'recoil', low = me.hp < me.hpMax * 0.4;
      if (t < out) { go(ox - me.pos.x * 0.03, oz - me.pos.z * 0.045); d.boost = me.fury > 1; return; }
      let pad = null, pb = 1e9; if (me.fury < 35 && l > 3) for (const p of G.Sim.pads) if (p.active && !p.off) { const q = hyp(p.x - me.pos.x, p.z - me.pos.z) - (p.big ? 6 : 0); if (q < pb && q < 10) { pb = q; pad = p; } }
      if (pad) { go(pad.x - me.pos.x, pad.z - me.pos.z); d.boost = me.fury > 4; return; }
      const swings = e.st === 'atk' && e.atk && e.atk.t < e.atk.def.wind + e.atk.def.act; if (l < 4.2 && !done && (swings || low && e.st !== 'atk') && t > busy && Math.random() < K.wary * (low ? 0.2 : 0.1)) { ox = -uz * side - ux * 0.5; oz = ux * side - uz * 0.5; side = -side; out = t + R(0.25, 0.5); return; } // (he sees the arm go back and lets the blow pass)
      go(ux, uz); if (l < 1.7 && sp < 6) { D.x *= 0.15; D.y *= 0.15; } d.boost = l > 2.2 && me.fury > 2;
      if (l < 2.5 + sp * 0.075 && t > busy) {
        if (Math.random() < K.heavy && l < 3 && sp < 9) { const c = R(0.36, 0.65); hold('atk', 0, c); busy = t + c + 0.28; return; }
        const n = done ? 3 : e.boss ? Math.round(R(1.5, 3.2)) : Math.round(R(0.7, near > 2 || low ? 1.6 : K.combo)); for (let i = 0; i < n; i++) hold('atk', i * 0.26, 0.08); busy = t + n * 0.26 + R(0.03, K.rest);
        if (!done || near >= 3) { const w = sp > 5 ? [me.vel.x / sp, me.vel.z / sp] : [ux, uz], a = R(-0.6, 0.6); ox = w[0] * Math.cos(a) - w[1] * Math.sin(a); oz = w[0] * Math.sin(a) + w[1] * Math.cos(a); after = { t: busy, d: R(K.out, K.out * 2) }; }
      }
      if (after && t >= after.t) { out = t + after.d; after = null; }
    };
    return {
      stop() { Object.assign(In, orig); G.FX.ring = ring; },
      // one frame of thinking (1/60 s)
      think() {
        const M = G.Match, me = M.me, A = G.Gauntlet; t += 1 / 60; D.x = D.y = 0; const d = {}; for (let i = Q.length - 1; i >= 0; i--) { if (t >= Q[i].a && t < Q[i].e) d[Q[i].b] = true; if (t >= Q[i].e) Q.splice(i, 1); }
        // what thumbs like these can do and a script cannot is made up for by numbers: of the blows that would have hit it, this share counts as dodged (a fitted number, not a measured one)
        if (K.grace && me && me.mods && me.mods.take && !me.mods.take.fair) { const f = me.mods.take; me.mods.take = (a, x, k) => (Math.random() < K.grace ? 0 : f(a, x, k)); me.mods.take.fair = true; }
        if (me && A.X && A.X.st === 'wait' && !M.view) { const p = A.X.tg.pos, x = p.x - me.pos.x, z = p.z - me.pos.z; go(x, z); if (hyp(x, z) < 2.8 && t > busy) { hold('atk', 0.02, 0.08); busy = t + 0.5; } } // a champion's chest is opened with a blow
        if (me && me.alive && !M.view && A.L && A.L.st === 'fight') {
          let e = null, bd = 1e9, near = 0; for (const g of M.glads) if (g.foe && g.team !== me.team && g.alive && !g.hidden && Math.abs(g.pos.x) < 30) { let q = hyp(g.pos.x - me.pos.x, g.pos.z - me.pos.z); if (q < 6) near++; if (skill > 0) q += g.hp / g.hpMax * 2 + (g.vulnT > G.Sim.time ? -6 : 0) - (g.boss ? -1.5 : 0); if (q < bd) { bd = q; e = g; } }
          const w = danger(me), ring = A.B && A.B.ring, dc = hyp(me.pos.x, me.pos.z);
          // rings of fire are jumped, whatever else is going on
          for (const h of A.HAZ) if (!h.hit && !h.seen && h.r < hyp(me.pos.x - h.x, me.pos.z - h.z) && hyp(me.pos.x - h.x, me.pos.z - h.z) - h.r < 2.6) { h.seen = true; if (Math.random() < K.hop) { hold('jump', 0.1, 0.22); } }
          if (lion(me, d)) { /* (nothing else matters now) */ } else if (w) { go(w.x, w.z); d.boost = w.left < 0.5 && skill > 0; if (w.left < 0.3 && w.d > 0.6 && t > busy && Math.random() < K.dodge * 0.4) roll(w.x, w.z); }
          else if (run && t < run.e) go(run.x, run.z);
          else if (e) {
            const dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z, l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l; let sw = null;
            for (const g of M.glads) if (g.foe && g.alive && g.team !== me.team && g.st === 'atk' && g.atk && hyp(g.pos.x - me.pos.x, g.pos.z - me.pos.z) < 3.8) { if (swing.get(g) !== g.atk) { swing.set(g, g.atk); if (!sw) sw = g; } }
            if (sw && t > busy) { const c = Math.random(); if (c < K.parry) { hold('block', 0.02, 0.12); busy = t + 0.2; } else if (c < K.parry + K.block) { guardTill = t + R(0.3, 0.6); } else if (c < K.parry + K.block + K.dodge * 0.35) { roll(-uz * side + (-ux) * 0.4, ux * side + (-uz) * 0.4); side = -side; } }
            if (t < guardTill) { d.block = true; go(ux, uz); D.x *= 0.05; D.y *= 0.05; }
            else if (K.dash) dash(me, e, l, ux, uz, near, d);
            else {
              if (near >= 3 && Math.random() < K.flee * 0.012 && t > busy) { roll(-ux, -uz); }
              const lim = l > 2.3 ? 1 : 0.15; go(ux, uz); D.x *= lim; D.y *= lim; d.boost = l > 6 && K.boost > 0 && (t % 5) / 5 < K.boost;
              if (l < 3.1 && t > busy) { const guard = e.st === 'block', hv = Math.random() < (guard ? K.heavy * 2.4 : K.heavy) || (e.vulnT > G.Sim.time && skill > 0); if (hv) { const c = R(0.36, skill > 1 ? 0.6 : 0.8); hold('atk', 0, c); busy = t + c + 0.3; } else { const n = Math.round(R(1, K.combo + 0.49)); for (let i = 0; i < n; i++) hold('atk', i * 0.27, 0.08); busy = t + n * 0.27 + R(0.05, K.rest); } }
            }
          } else if (dc > 14) go(-me.pos.x, -me.pos.z);
          if (ring && dc > ring - 1.4 && skill > 0) { go(-me.pos.x, -me.pos.z); }
        } else if (!(me && A.X && A.X.st === 'wait')) { Q.length = 0; busy = 0; if (A.L && A.L.st === 'scene' && t % 1 < 0.02) d.confirm = true; } // (not before a chest: the blow that opens it was wiped here, and every chest waited its nine seconds)
        for (const k of ['atk', 'jump', 'block', 'boost', 'confirm']) D.pr[k] = d[k] && !D.prev[k]; D.prev = d; D.down = d; if (seen.size > 200) seen.clear();
      },
      // the draft
      choose() {
        const A = G.Gauntlet, v = A.V; if (!v || v.close > 0 || v.t < 0.7) return;
        if (v.n === 'fork') { A.pickGate(A.R.st === 'free' ? 1 : skill === 0 ? (Math.random() < 0.5 ? 0 : 1) : A.R.hp < 60 ? 0 : 1); return; }
        if (v.n === 'gift') { if (A.X && A.X.done && v.t > 2) { const i = (Math.random() * (A.X.items.length + 1)) | 0; if (A.X.items[i] && !A.X.wore) { A.X.wore = true; A.wearIt(i); return; } document.getElementById('gcGo').click(); } return; }
        const L = A.L.offer; let b = 0, bs = -1; L.forEach((o, i) => { let s = Math.random() * (K.pick === 0 ? 10 : K.pick === 1 ? 2.5 : 0.8); if (K.pick === 1 || K.pick === 2) { s += o.r * 1.3 + (A.R.om[o.id] ? 0.9 : 0) + (o.duo ? 2.4 : 0); } if (K.pick === 2) { const g = new Set(A.R.order.map((id) => A.OM[id].god)); if (g.has(o.god)) s += 0.8; if (['skin', 'iron', 'ember', 'bolt', 'tithe', 'lust', 'quick'].includes(o.id)) s += 1.1; } if (K.pick === 3) { s += o.r * 0.7 + (A.R.om[o.id] ? 0.6 : 0) + (HARD[o.id] || 0); } if (s > bs) { bs = s; b = i; } });
        if (K.pick === 2 && bs < 1.6 && A.R.rr > 0) { A.reroll(); return; } A.pickOmen(b);
      },
    };
  };
  // where the damage comes from, summed over a page's life
  window.__src = {}; G.Bus.on('hit', (e) => { if (G.Gauntlet.L && e.v === G.Gauntlet.P) { const l = G.Gauntlet.L.last || {}, k = G.Gauntlet.B.bill.t.slice(0, 14) + '/' + (e.a ? e.a.name : '-') + '/' + l.m; window.__src[k] = (window.__src[k] || 0) + e.dmg; } });
  // a quiet stage for looking at one thing: a run at bout `n` with the given omens ({ id: level }), the player in the middle and three foes that only stand there
  // (always on a plain bout: no foes still waiting on the wall, no low gravity)
  window.__stage = async (om, n = 4, kinds = ['guard', 'raider', 'duel'], o = {}) => {
    const A = G.Gauntlet, M = G.Match; if (M.active) { M.toMenu(); await V.step(50, 'none'); } A.start({}); Object.assign(A.R, { bout: n, seed: 5, gate: 0, vet: 0, high: 0, first: 0, st: 'bout' }); for (; A.R.seed < 5000; A.R.seed++) { const b = A.beat(n) === 'f' ? A.gates(n)[0] : A.bill(n); if (!b.drop && !b.mut && !b.ring && !b.hold && !b.boss) break; } for (const id in om) { A.R.order.push(id); A.R.om[id] = om[id]; } for (let i = 0; i < 400 && !(A.B && M.phase === 'play'); i++) { if (M.view) A.V ? (A.V.close = 0.001) : 0; await V.step(1000 / 60, 'none'); }
    A.B.bill.waves = [[{ k: 'tiro' }]]; A.B.bill.flow = 0; A.B.bill.hold = 0; A.B.hold = 0; for (const g of A.BODY.slice()) if (g.used) A.shelve(g); A.B.left = kinds.length + 1; A.B.members.length = 0; const P = A.P, at = o.at || [[-2.3, 3.4], [0.2, 2.4], [2.6, 3.8]], L = [];
    G.Sim.place(P, 0, 5, Math.PI); P.hp = P.hpMax; P.fury = 100; kinds.forEach((k, i) => { const g = A.muster({ k }, n); A.enter(g, 1, i, 1); g.entering = null; G.Sim.glads.push(g); G.Sim.place(g, at[i % at.length][0], 5 - at[i % at.length][1], 0); g.hp = g.hpMax = o.hp || 400; g.brain.goT = 1e9; A.B.members.push(g); L.push(g); });
    G.Cam.lock = 0; G.Cam.set('play'); G.Cam.yaw = Math.PI; G.Cam.pitch = 0.3; G.Cam.snap = true; await V.step(300, 'none'); return L;
  };
  // Poses, cloth, plates, crowd and sparks of frames that nobody will ever see are two thirds of the work. Without them the same fight is played three times as fast
  window.__lite = () => {
    const none = () => {}, A = G.Rig.Rig.prototype, an = A.animate; let k = 0; A.animate = function (dt, g) { this._la = (this._la || 0) + dt; if ((this._ln = (this._ln == null ? k++ : this._ln) + 1) % 6 && !(g.alive === false && this.wasAlive !== false)) return; const c = this.cloth; this.cloth = null; try { an.call(this, this._la, g); } finally { this.cloth = c; this._la = 0; } };
    G.HUD.update = none; G.FX.update = none; G.FX.signs = none; G.Arena.update = none; G.Post.render = none; G.Flood && (G.Flood.update = G.Flood.on ? G.Flood.update : none); G.scene.updateMatrixWorld = none; G.Replay && (G.Replay.capture = none);
  };
  // plays one run to its end (or to `max` bouts); every bout is logged
  window.__run = async (o) => {
    const A = G.Gauntlet, M = G.Match, D = window.__drive(o.skill), log = { bouts: [], nan: 0, hang: 0, skill: o.skill }; document.getAnimations = () => [];
    try {
      if (o.setup) (0, eval)('(' + o.setup + ')')(G); if (o.rematch) M.rematch(); else A.start(o.start || {}); if (o.at) Object.assign(A.R, o.at); const seed = A.R.seed; let st = '', cur = null, f = 0, view = 0, idle = 0; const cap = 60 * 60 * 40;
      for (; f < cap; f++) {
        D.think(); if (M.view && G.UI.cur !== 'hud') D.choose(); await V.step(1000 / 60, 'none'); const L = A.L, B = A.B, R = A.R; if (L) st = L.st + '/' + M.phase + '/' + G.UI.cur;
        if (!L) { if (G.UI.cur === 'results' || G.UI.cur === 'reveal') break; if (++idle > 1800) { log.hang++; log.why = 'no run, ui ' + G.UI.cur + ' phase ' + M.phase; break; } continue; } idle = 0;
        if (B && (!cur || cur.B !== B)) { cur = { B, n: B.n, id: B.bill.boss || B.bill.elite || B.bill.id || 'brawl', hp0: Math.round(A.P.hp), t: 0, om: R.order.length }; log.bouts.push(cur); } if (cur) { cur.t = B ? +B.t.toFixed(1) : cur.t; cur.hp1 = Math.round(A.P.hp); cur.took = B ? Math.round(B.took) : 0; }
        if (M.paused) { log.paused = (log.paused || 0) + 1; M.resume(true); } // something in the machine took the focus away
        view = M.view ? view + 1 : 0; if (view > 60 * 25) { log.hang++; log.why = 'stuck in a view: ' + (A.V && A.V.n) + ' ' + L.st; break; } if (B && B.t > 170) { log.hang++; log.why = 'bout ' + B.n + ' ' + cur.id + ' does not end'; break; }
        if (f % 30 === 0) { for (const g of M.glads) if (!Number.isFinite(g.pos.x + g.pos.y + g.pos.z + g.vel.x + g.vel.z + g.hp + g.fury)) { log.nan++; } if (log.nan) break; }
        if (o.max && R.bout > o.max) { M.forfeit(); }
      }
      const E = A.END; if (E && E.R.seed !== seed) { log.hang++; log.why = 'the end of another run was reported, ui ' + G.UI.cur + ' phase ' + M.phase + ' st ' + st; } if (E) Object.assign(log, { depth: E.R.bout, wins: E.L.wins, free: !!E.L.free, time: Math.round(E.R.time), ko: E.R.ko, coins: E.R.coins, om: E.R.order.map((id) => id + (E.R.om[id] > 1 ? E.R.om[id] : '')), last: E.L.last, winds: E.L.winds, dealt: E.R.dealt, news: E.L.news, dmg: E.R.dmg, stake: E.R.stake || 0, left: G.Prog.S.pending.length }); else log.hang++;
      log.frames = f; for (const b of log.bouts) delete b.B;
    } finally { D.stop(); }
    return log;
  };
}
// the page in its own two typefaces: `fonts` (or GLADIUS_FONTS) names a folder with a fonts.css and the .woff2 files in it. Without them a system face stands in, a third wider in running text and narrower in headings
async function faces(G, dir) {
  const fs = require('fs'); await G.page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ path: dir + '/fonts.css', contentType: 'text/css' }));
  await G.page.route('**/fonts.gstatic.com/**', (r) => { const f = dir + '/' + r.request().url().split('/').pop(); r.fulfill(Object.assign({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' } }, fs.existsSync(f) ? { path: f } : { body: '' })); });
}
const drawn = (G) => G.ev(async () => { for (let i = 0; i < 100 && document.fonts.size < 6; i++) await new Promise((r) => window.__V.real.raf(r)); await Promise.all(Array.from(document.fonts, (f) => f.load().catch(() => 0))); await document.fonts.ready; return Array.from(document.fonts).filter((f) => f.status === 'loaded').length; });
async function openPlayer(o = {}) { const F = o.fonts || process.env.GLADIUS_FONTS || '', G = await require('./harness.js').open(Object.assign({ q: 0, w: 480, h: 270, quiet: true, stubFonts: !F }, o)); if (F) await faces(G, F); await G.boot(); if (F && (await drawn(G)) < 6) throw new Error('the typefaces in ' + F + ' did not load'); await G.ev(player); if (!(o.save && o.save.tut)) await G.ev(() => { const S = window.__G.Prog.S; S.tut = Object.assign(S.tut || {}, { asked: true }); }); /* (nobody here wants the lesson that is offered before the first match) */ return G; }
const real = (l) => l.startsWith('error') && !/AudioContext encountered/.test(l); // the headless machine has no sound card
module.exports = { openPlayer, player, real, faces, drawn };

if (require.main === module) (async () => {
  const skill = +arg('skill', 1), runs = +arg('runs', 6), seed = +arg('seed', 1), max = +arg('max', 0), G = await openPlayer({ q: +arg('q', 0), seed, file: arg('file', undefined) }), out = [], t0 = Date.now(), budget = +arg('budget', 1e9) * 1000;
  if (!arg('full', false)) await G.ev(() => window.__lite()); if (arg('hands', '')) await G.ev((h) => { window.__hands = JSON.parse(h); }, arg('hands')); // (single traits of the player changed: --hands '{"see":0.97}')
  if (arg('bal', '')) await G.ev((b) => Object.assign(window.__G.Gauntlet.BAL, JSON.parse(b)), arg('bal')); // the ladder with other numbers: --bal '{"champ":0.5}'
  if (arg('style', '')) await G.ev((s) => { const P = window.__G.Prog.S; P.own[s] = 1; P.equip.style = s; }, arg('style', '')); // a way to fight, where there are any
  if (arg('plain', false)) await G.ev(() => { const Y = window.__G.STYLES; if (Y) for (const k in Y) if (k !== 'st_gladius') Object.assign(Y[k], Y.st_gladius); }); // what the styles are worth: everybody fights with the sword
  if (arg('altar', false)) await G.ev(() => { const g = window.__G.Gauntlet.sv(); for (const u of window.__G.Gauntlet.ALTAR) g.up[u.id] = u.cost.length; for (const o of window.__G.Gauntlet.OMS) if (o.un) g.open[o.id] = 1; });
  for (let i = 0; i < runs && Date.now() - t0 < budget; i++) {
    if (arg('fresh', false)) await G.ev(() => Object.assign(window.__G.Gauntlet.sv(), { best: 0, runs: 0, debt: null })); // every run is somebody's first
    if (arg('book', '')) await G.ev((b) => Object.assign(window.__G.Gauntlet.sv(), JSON.parse(b)), arg('book')); // or every run starts from the same page of his book: --book '{"best":24,"runs":1,"up":{"vit":2},"won":2,"stake":3}'
    const rule = arg('daily', false) ? await G.ev((i) => { const Z = window.__G, t = (Z.Meta.today0 = Z.Meta.today0 || Z.Meta.today), d = t() + i; Z.Meta.today = () => d; return Z.Gauntlet.ruleOf(d).id; }, i + seed * 100) : ''; // every daily run is another day's
    const r = await G.ev((o) => window.__run(o), { skill, max, start: arg('daily', false) ? { daily: true } : {} }); out.push(r); if (rule) r.rule = rule; if (arg('json', false)) require('fs').writeFileSync(arg('json'), JSON.stringify(out)); // (after every run: a long batch that is stopped keeps what it has)
    console.log(`#${i} skill ${skill}${rule ? ' ' + rule : ''} depth ${r.depth} time ${r.time}s ko ${r.ko} coins ${r.coins} winds ${r.winds} ${r.last ? 'by ' + r.last.n + '/' + r.last.m : ''} ${r.hang ? 'HANG ' + r.why : ''} ${r.nan ? 'NAN' : ''} ${r.paused ? 'PAUSED ' + r.paused : ''} ${r.om ? r.om.join(' ') : ''}`);
    if (arg('verbose', false)) console.log('   ' + r.bouts.map((b) => `${b.n}:${b.id} ${b.t}s ${b.hp0}>${b.hp1}`).join(' | ')); const bad = G.errors.concat(G.logs.filter(real)); if (bad.length) { console.log('ERR', bad[0]); break; } // the game loop catches and logs what its modules throw
  }
  const T = out.flatMap((r) => r.bouts.filter((b) => b.t > 0).map((b) => b.t)), dep = out.map((r) => r.depth).sort((a, b) => a - b), avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
  console.log(`skill ${skill}: runs ${out.length}, depth avg ${avg(dep).toFixed(1)} median ${dep[dep.length >> 1]} [${dep.join(' ')}], bout avg ${avg(T).toFixed(1)} s max ${Math.max(0, ...T)} s, coins avg ${avg(out.map((r) => r.coins)).toFixed(0)}, hangs ${out.reduce((s, r) => s + r.hang, 0)}, NaN ${out.reduce((s, r) => s + r.nan, 0)}, errors ${G.errors.length + G.logs.filter(real).length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (arg('daily', false)) console.log('bouts won ' + out.map((r) => r.rule + ' ' + r.wins).sort().join(' · ') + ' | ' + [3, 6, 10].map((n) => `${n} or more: ${Math.round((100 * out.filter((r) => r.wins >= n).length) / out.length)}%`).join(', '));
  if (arg('src', false)) console.log((await G.ev(() => Object.entries(window.__src).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => k + ' ' + v).join(' | '))));
  await G.close();
})();
