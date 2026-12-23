// Is there a one-button win? Scripted players that know a single trick fight duels against bots of every rank in the bare simulation (no drawing).
// node tactics.js [--skill 0.2,0.42,0.7] [--matches 6] [--only ram,mash] [--style st_gladius] [--ss 99 (no supersonic speed: the sword fight alone)] [--log 1 (what did the damage, and what was stopped)]
// Prints the share of rounds each trick wins, and how long a round lasts. A trick that keeps winning up the ladder is a hole in the game.
const H = require('./harness.js');
(async () => {
  const o = { skill: '0.2,0.3,0.42,0.55,0.7,0.85', matches: 6, only: '', style: 'st_gladius', cap: 40, ss: 0, log: 0 }, a = process.argv.slice(2); while (a.length) o[a.shift().slice(2)] = a.shift();
  const G = await (await H.open({ q: 0, w: 320, h: 240, dsf: 1, quiet: true, seed: +(process.env.SEED || 5) })).boot(); await G.ui('title');
  if (+o.ss) await G.ev((v) => { window.__G.TUNE.SS = v; }, +o.ss); const skills = String(o.skill).split(',').map(Number), rows = {};
  for (const sk of skills) {
    const r = await G.ev(({ sk, n, only, style, cap }) => {
      const g = window.__G, S = g.Sim, T = g.TUNE, keep = S.glads, two = S.glads.filter((x) => x.brain).slice(0, 2), [m, e] = two, Brain = m.brain.constructor, bless = S.blessOn, rules = S.rules; S.glads = two; S.rules = null; S.respawns = false;
      const I = m.inp, press = (b, on) => { if (on && !I[b]) { I[b] = true; if (b !== 'boost') I[b + 'P'] = true; } else if (!on && I[b]) { I[b] = false; if (b === 'atk') I.atkR = true; } };
      const to = (x, z) => { const dx = x - m.pos.x, dz = z - m.pos.z, l = Math.hypot(dx, dz) || 1; I.mx = dx / l; I.mz = dz / l; return l; }, pad = (r0) => { let b = null, bd = r0; for (const p of S.pads) if (p.active && !p.off) { const d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z) * (p.big ? 0.8 : 1.6); if (d < bd) { bd = d; b = p; } } return b; };
      const tap = (c, b, every, hold) => { const k = (c.f - (c[b] || -99)); if (k >= every) { c[b] = c.f; press(b, true); } else if (k >= hold) press(b, false); };
      const POL = {
        ram(c) { to(e.pos.x, e.pos.z); press('boost', true); },
        rampads(c) { const d = Math.hypot(e.pos.x - m.pos.x, e.pos.z - m.pos.z); if (m.fury < 4) c.dry = true; if (m.fury > 40) c.dry = false; const p = c.dry && pad(40); if (p && d > 4) { to(p.x, p.z); press('boost', false); } else { to(e.pos.x + e.vel.x * d / 40, e.pos.z + e.vel.z * d / 40); press('boost', true); } },
        mash(c) { const d = to(e.pos.x, e.pos.z); press('boost', d > 6); if (d < 3.4) tap(c, 'atk', 10, 4); else press('atk', false); },
        heavy(c) { const d = to(e.pos.x, e.pos.z); press('boost', d > 8); if (d < 7 && (c.f - (c.rel || -99)) > 30) press('atk', true); if (I.atk && ((d < 2.7 && m.charge > 0.25) || m.holdT > 1.5)) { press('atk', false); c.rel = c.f; } },
        slam(c) { const d = to(e.pos.x, e.pos.z); press('boost', d > 9); if (m.ground && d < 5) tap(c, 'jump', 40, 4); else press('jump', false); press('atk', !m.ground && d < 5 && m.st !== 'slam'); },
        dodge(c) { const d = to(e.pos.x, e.pos.z); press('boost', d > 9); if (d < 6 || !m.ground) tap(c, 'jump', 9, 4); else press('jump', false); },
        bash(c) { const d = to(e.pos.x, e.pos.z); press('block', true); press('boost', m.st === 'block'); if (d < 2.4) tap(c, 'atk', 22, 4); },
        turtle(c) { const d = to(e.pos.x, e.pos.z); if (d < 5) { I.mx *= 0.2; I.mz *= 0.2; } press('boost', false); press('block', d < 6 && !(m.riposteT > S.time)); if (m.riposteT > S.time && d < 3.2) tap(c, 'atk', 14, 4); else press('atk', false); },
        mix(c) { const d = to(e.pos.x, e.pos.z), k = c.f % 180; press('boost', d > 5 && m.fury > 20); press('atk', d < 3.2 && ((k % 24) < 4 || (k > 96 && k < 126))); press('block', d < 4 && k >= 66 && k < 84); press('jump', (k >= 40 && k < 44) || (k >= 48 && k < 52)); },
      };
      const out = {}, tally = {}; let cur = ''; const count = (k) => { const T1 = (tally[cur] = tally[cur] || {}); T1[k] = (T1[k] || 0) + 1; }, who = (x) => (x === m ? 'trick ' : 'bot '), off = [];
      if (!g.__tac) { g.__tac = {}; for (const ev of ['hit', 'block', 'parry', 'shieldWall', 'whiff', 'ram', 'clash']) g.Bus.on(ev, (x) => g.__tac.f && g.__tac.f(ev, x)); }
      g.__tac.f = (ev, x) => { if (ev === 'hit') { const k = who(x.a) + (x.a && x.a.atk ? x.a.atk.kind : x.kind); const T1 = (tally[cur] = tally[cur] || {}); T1[k] = (T1[k] || 0) + x.dmg; } else count(ev === 'clash' ? 'clash' : who(ev === 'ram' ? x.a : x.v) + ev); };
      for (const id of Object.keys(POL)) {
        if (only && !only.split(',').includes(id)) continue; cur = id; const R = { w: 0, l: 0, t: 0, x: 0, sec: 0, first: 0, matches: 0, demo: 0 };
        for (let q = 0; q < n; q++) {
          e.skill = sk; e.brain = new Brain(e); let a7 = 0, b7 = 0;
          for (let round = 1; round <= 13 && a7 < 7 && b7 < 7; round++) {
            two.forEach((x, k) => { x.arm = g.STYLES[style]; x.cos.style = style; S.place(x, k ? 20 : -20, 0, k ? -Math.PI / 2 : Math.PI / 2); Object.assign(x, { hp: T.HP, hpMax: T.HP, fury: T.FURY0, alive: true, invT: 0, gildT: 0, deadT: 9 }); x.dmgBy.clear(); for (const b of ['atk', 'block', 'jump', 'boost', 'atkP', 'atkR', 'jumpP', 'blockP']) x.inp[b] = false; x.inp.mx = x.inp.mz = 0; });
            for (const p of S.pads) { p.active = true; p.t = 0; } S.bless.active = round % 2 === 1; S.bless.warn = 0; S.bless.next = S.bless.every; S.blessOn = true; const c = { f: 0 }, d0 = m.stats.demo;
            S.play = true; S.frozen = true; e.brain.update(1 / 60); S.frozen = false; m.target = e; let f = 0;
            for (; f < cap * 60 && m.alive && e.alive; f++) { c.f = f; m.target = e; POL[id](c); e.brain.update(1 / 60); S.step(1 / 120); S.step(1 / 120); }
            R.sec += f / 60; if (m.alive && e.alive) R.x++; else if (!m.alive && !e.alive) { R.t++; a7++; b7++; } else if (m.alive) { R.w++; a7++; } else { R.l++; b7++; } if (f < 150) R.first++; R.demo += m.stats.demo - d0;
          }
          if (a7 > b7) R.matches++;
        }
        R.tally = tally[id]; out[id] = R;
      }
      Object.assign(S, { glads: keep, blessOn: bless, rules, respawns: true }); for (const x of keep) if (!x.alive) S.respawn(x); return out;
    }, { sk, n: +o.matches, only: o.only, style: o.style, cap: +o.cap });
    for (const k in r) (rows[k] = rows[k] || {})[sk] = r[k];
  }
  console.log('rounds won by the trick (matches won of ' + o.matches + ' · seconds a round · rounds over within 2.5 s)\n' + 'skill'.padEnd(9) + skills.map((s) => String(s).padEnd(24)).join(''));
  for (const k in rows) console.log(k.padEnd(9) + skills.map((s) => { const r = rows[k][s], n = r.w + r.l + r.t + r.x; return `${Math.round(100 * (r.w + r.t / 2) / Math.max(1, n - r.x))} % (${r.matches} · ${(r.sec / n).toFixed(1)}s · ${Math.round(100 * r.first / n)} %)`.padEnd(24); }).join(''));
  if (+o.log) for (const k in rows) for (const s of skills) { const r = rows[k][s], n = r.w + r.l + r.t + r.x; console.log(`${k} at ${s}, a round: ` + Object.entries(r.tally || {}).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([q, v]) => `${q} ${(v / n).toFixed(1)}`).join(' · ')); }
  G.report(); process.exit(await G.close() ? 1 : 0);
})().catch((e) => { console.error('TACTICS FAILED', e); process.exit(1); });
