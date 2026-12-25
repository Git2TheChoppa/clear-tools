// The spine: title -> cold open -> days and seasons -> mounted on a wall -> play on as your calf -> ...
import { yawTo, hashStr, damp, wrapPi, dist2 } from '../core/math.js';
import { PLACES, LAKE } from '../world/layout.js';
import { BULL_NAMES } from '../content/names.js';
import { HUNTERS } from '../content/hunters.js';
import { N } from '../content/lines.js';
import { PERK, need } from './progression.js';
import { createBulls, BULL } from './bulls.js';

export function createFlow(G) {
  const E = G.events, P = G.player, D = G.director, pr = G.progression, S = G.save; const F = { titleT: 0, bulls: createBulls(G) }; let modal = false, dead = null, sleeping = false, rested = 0;
  const wait = (s) => G.wait(s), until = (f) => G.until(f);
  const APART = 40;   // seconds between two instincts, at least: each of them is an event
  /** Another place or another hour: the clouds must be finished in the first picture. */
  const cut = () => { G.sky.fine = G.sky.jump = true; };
  const ELSEWHERE = ['Gary has moved. There was an ant.', 'Gary, again. He is still looking for the right log.'];   // to somebody who walked past him

  // ---------- run state ----------
  F.freshRun = (o = {}) => ({ v: 1, seed: o.daily ? hashStr('hobh ' + o.daily) : G.rng.int(1, 1e9), gen: 1, bull: BULL[o.bull] ? o.bull : 'local', name: o.name || G.rng.pick(BULL_NAMES), coat: BULL[o.bull]?.coat || null, year: 1, season: 0, respect: 0, owned: [0], rivalBoost: {}, cows: [], calves: [], genes: [], roster: {}, fed: 0.4, mass: 380, killer: null, avenged: true, stats: { hunters: 0, best: 0, bestName: '', fights: 0, days: 0 }, ancestors: [], daily: o.daily || null });
  /** tomorrow: as it will be when he wakes up, so that somebody who closes the page over the newspaper keeps the day. */
  F.saveRun = (tomorrow = false) => { const r = G.run; if (!r || r.daily) return; r.mass = P.mass; const { size, points, left, right, velvet } = P.antlers, s = JSON.parse(JSON.stringify({ ...r, antlers: { size, points, left, right, velvet }, prog: { xp: pr.xp, level: pr.level, need: pr.need, perks: pr.perks, loot: pr.loot, genes: pr.genes, respect: pr.respect, picks: pr.picks, bonus: pr.bonus } })); if (tomorrow) turn(s); S.data.run = s; S.flush(); };
  /** Become somebody. Whatever had hold of the last one lets go. */
  const wear = (run) => { G.run = run; P.name = run.name; P.mass = run.mass; P.alive = true; P.locked = null; P.stun = 0; P.effects = {}; P.hideRig = false; pr.recompute(); P.hp = P.maxHp; P.stamina = 100; rested = 0; G.trailcam.refreshSelf(); G.trailcam.reset(); G.replay.reset(); G.selfie.reset(); };
  F.loadRun = (r) => { r = JSON.parse(JSON.stringify(r)); pr.reset(); Object.assign(pr, r.prog); Object.assign(P.antlers, r.antlers); wear(r); };
  F.begin = (run) => { pr.reset(); pr.genes = run.genes.slice(); wear(run); G.rng.s = run.seed >>> 0; if (run.gen === 1 && run.year === 1 && run.season === 0) BULL[run.bull]?.start?.(G, run); };

  // ---------- title ----------
  /** The lake waits in the season of the moose you left behind, at the hour that season looks best: hour, mist. */
  const LIGHT = [[16.9, 0.2], [15.3, 0.2], [17.4, 0.2], [15, 0.1]];
  F.title = async () => {
    const now = S.data.run?.season || 0; D.cleanup(); D.day = null; G.run = null; G.interact.clear(); G.state = 'title'; G.input.enabled = false; G.input.unlock(); P.hideRig = true; G.vm.visible = false; G.env.tod = LIGHT[now][0]; G.env.season = now; G.daily.clear(); G.env.force = { mist: LIGHT[now][1] }; E.emit('season', { season: now, instant: true }); cut(); G.audio.music?.('title'); for (const k in G.post.fx) if (typeof G.post.fx[k] === 'number') G.post.fx[k] = 0;
    const p = G.terrain.shore(-2.46, 2), spot = { x: p.x, z: p.z }; const m = G.creatures.spawn('bull', { antlers: { size: 1.35, points: 20, seed: 11 }, scale: 1.05 }); const inn = G.terrain.shore(-2.46, -5.5); m.group.position.set(inn.x, G.terrain.heightAt(inn.x, inn.z), inn.z); m.group.rotation.y = yawTo(inn.x, inn.z, LAKE.x + 60, LAKE.z - 60); F.titleMoose = m; F.titleSpot = { x: inn.x, z: inn.z, cx: spot.x, cz: spot.z }; F.titleT = 0; G.ui.fade?.(0, 0.8);
    const r = await G.ui.title({ run: S.data.run, records: S.data.records, hall: S.data.hall }); m.dispose(); F.titleMoose = null; G.daily.clear(); P.hideRig = false; G.vm.visible = true; return r;
  };
  F.titleCam = (dt) => { F.titleT += dt; const s = F.titleSpot, a = -0.5 + Math.sin(F.titleT * 0.05) * 0.22, r = 9.5 + Math.sin(F.titleT * 0.037) * 1.2; const base = Math.atan2(s.cz - LAKE.z, s.cx - LAKE.x) + a; const x = s.x + Math.cos(base) * r, z = s.z + Math.sin(base) * r, y = Math.max(G.terrain.heightAt(x, z), 0) + 1.5 + Math.sin(F.titleT * 0.09) * 0.25; const c = G.camera; c.position.set(x, y, z); c.lookAt(s.x + (LAKE.x - s.x) * 0.06, y + 0.55, s.z + (LAKE.z - s.z) * 0.06); if (c.fov !== 46) { c.fov = 46; c.updateProjectionMatrix(); } c.updateMatrixWorld(); F.titleMoose?.update(dt, { speed: 0, action: Math.sin(F.titleT * 0.13 - 1.6) > 0.2 ? 'graze' : 'idle', t: F.titleT, headYaw: Math.sin(F.titleT * 0.21) * 0.4 }); };

  // ---------- cold open ----------
  /** The first minute ever: Gary, a sandwich, and you. Everything here gives up quietly if the run ends or changes underneath it. */
  F.coldOpen = async () => {
    const run = G.run, day = D.day, gone = () => G.run !== run || D.day !== day || !P.alive; D.hold = true; const g = PLACES.garyLog, s = { x: g.x - 21, z: g.z - 15 }; P.teleport(s.x, s.z, yawTo(s.x, s.z, g.x, g.z) + 0.42); G.ui.fade?.(1, 0);
    const entry = day.list.find((e) => e.id === 'gary'); entry.status = 'here'; const seat = (at) => { const a = G.ai.hunters.spawn(HUNTERS.gary, { ...at, activity: 'sandwich', oblivious: true }); a.entry = entry; return (entry.actor = a); };
    let gary = seat({ x: g.x, z: g.z, yaw: yawTo(g.x, g.z, LAKE.x, LAKE.z) - 0.75 }), moved = 0; const hit = () => gary.launchedAt || run.stats.hunters > 0;
    /** Wait, but not once he is airborne or the scene is over. */
    const beat = (secs) => { const t = G.time + secs; return until(() => G.time >= t || hit() || gone()); };
    /** The lens goes in on him, the way it does in films about animals. Whoever is already walking or looking around keeps his own eyes. */
    const lens = () => {
      const I = G.input, busy = () => Math.hypot(I.move.x, I.move.y) > 0.1 || I.down('attack') || Math.abs(I.look.x) + Math.abs(I.look.y) > 0.002; let t = 0; if (busy() || P.locked || dist2(P.pos.x, P.pos.z, g.x, g.z) > 45) return;
      P.locked = { type: 'lens', fov: -48, update(dt) { if ((t += dt) > 8.4 || hit() || gone() || busy()) { P.locked = null; return; } const x = gary.pos.x - P.pos.x, z = gary.pos.z - P.pos.z, k = Math.min(1, t * 0.8); P.yaw = wrapPi(P.yaw + wrapPi(yawTo(0, 0, x, z) - P.yaw) * (1 - Math.exp(-3.2 * k * dt))); P.pitch = damp(P.pitch, Math.atan2(gary.pos.y + 0.9 - P.eye.y, Math.hypot(x, z)) + 0.09, 3.2 * k, dt); } };
    };
    G.state = 'play'; G.input.enabled = true; G.audio.music?.('ambient'); await wait(0.4); G.ui.fade?.(0, 2.4); if (gone()) return;
    G.narrate(N.open[0], { hold: 4.6 }); await beat(4.8); if (gone()) return;
    if (!hit()) { lens(); G.narrate(N.open[1], { hold: 5.2 }); await beat(5.6); } if (gone()) return;
    if (!hit()) G.narrate(N.open[2], { hold: 3 }); E.emit('coldopen:ready');
    // Whoever walks past him meets him again further on, having the same lunch. After a minute and a half the others come anyway.
    const lost = () => { const { x, y, z } = gary.pos, d = dist2(x, z, P.pos.x, P.pos.z); return d > 45 && (Math.abs(wrapPi(yawTo(P.pos.x, P.pos.z, x, z) - P.yaw)) > 1.5 || (d > 85 && G.sight(P.eye, { x, y: y + 1, z }) < 0.2)); };
    while (!hit()) {
      await beat(1); if (gone()) return; if (day.t > 90) D.hold = false; const p = !hit() && lost() && D.ahead(34, 58, true); if (!p) continue;
      G.removeActor(gary); gary = seat({ ...p, yaw: P.yaw + 1.7 * G.rng.sign() }); E.emit('noise', { ...p, hunter: gary, label: 'A sandwich being unwrapped' }); if (ELSEWHERE[moved]) G.narrate(ELSEWHERE[moved], { delay: 1 }); moved++;
    }
    // The title waits until he has landed and the distance has been read.
    G.ui.hint?.(null); const fly = G.combat.launches.find((r) => r.by === P), t = G.time; if (fly?.body) fly.body.treeStick = 0; await until(() => gone() || !fly || fly.done || fly.t > (fly.airT || 4.5) + 1.5 || G.time > t + 8); await wait(0.9); if (gone()) return; G.ui.titleSlam?.(); E.emit('title:slam'); await wait(3.4); if (gone()) return; G.narrate(N.firstLaunch[0]); await wait(3.2); if (gone()) return;
    // Then somebody returns him (game/household.js), and after that there are two of you.
    const back = G.family?.returned(gary), T = G.time; if (back) { await until(() => gone() || !back.going || G.time > T + 75); if (gone()) return; } S.data.seen.coldopen = 1; S.flush(); D.hold = false;
    if (!G.ai.hunters.list.some((h) => h.alive && !h.retired && dist2(h.pos.x, h.pos.z, P.pos.x, P.pos.z) < 60)) for (const e of day.list) if (e.status === 'waiting' && !e.boss) { e.at = Math.min(e.at, day.t + 1); break; } if (back) { const U = G.time; await until(() => gone() || G.family.settled() || G.time > U + 100); if (gone()) return; } G.ui.list?.(day.list); await wait(3); if (gone()) return; G.ui.hint?.('sniff'); await wait(9); if (!gone()) G.ui.hint?.(null);
  };

  // ---------- one season-day ----------
  F.day = async () => {
    const run = G.run, first = !S.data.seen.coldopen && run.gen === 1 && run.year === 1 && run.season === 0 && !run.daily; dead = null; sleeping = false; P.alive = true; P.hp = Math.max(P.hp, P.maxHp * 0.75); const seed = hashStr(`${run.seed} ${run.gen} ${run.stats.days}`); G.rng.s = seed; const spot = first ? { ...PLACES.start, yaw: 0 } : D.dawn(); P.teleport(spot.x, spot.z, spot.yaw); G.trailcam.reset(); G.replay.reset(); G.rng.s = seed + 1; D.startDay({ coldOpen: first }); cut(); F.saveRun(); // seeded twice: how long the search for a good spot took must not change who comes
    G.state = 'play'; G.input.enabled = true; G.vm.visible = true; if (first) F.coldOpen(); else { D.hold = false; G.ui.fade?.(1, 0); G.audio.music?.('ambient'); await wait(0.1); G.ui.fade?.(0, 1.6); G.ui.dayCard?.({ season: run.season, year: run.year, name: run.name, list: D.day.list, objectives: D.day.objectives, special: run.daily ? G.daily.card(run) : null }); G.narrate(D.day.twist?.line || [N.autumn, N.winter, N.spring, N.summer][run.season][0], { delay: 2.5, hold: D.day.twist ? 6 : undefined }); }
    bed.item = G.interact.add({ at: P.pos, r: 9, prio: -2, label: run.daily ? 'Call it a day' : 'Bed down until ' + ['winter', 'spring', 'summer', 'autumn'][run.season], hold: 1.3, can: () => D.canBed() && P.speed < 1.5, done: () => { sleeping = true; } });
    await until(() => dead || sleeping || D.day.over); G.interact.remove(bed.item); if (dead) return 'dead'; D.finish(); return 'slept';
  }; const bed = {};
  F.dayEnd = async () => {
    await until(() => !modal); const run = G.run, d = D.day; G.state = 'modal'; G.input.enabled = false; G.input.releaseAll(); await G.ui.fade?.(1, 1.1); G.audio.music?.('paper'); run.stats.days++; S.data.records.days++; S.record('respect', pr.respect); S.record('hunters', run.stats.hunters); G.daily.keep(); run.goals = d.objectives.map((o) => o.id); F.saveRun(true); const best = G.trailcam.pickBest(); const escaped = d.list.filter((e) => e.status !== 'launched');
    const film = F.film(G.replay.forPhoto(best)); await G.ui.newspaper({ day: d, run, grid: D.grid(d.list), photo: best, photos: G.trailcam.photos.slice(), film, escaped, respect: pr.respect, level: pr.level, bounty: G.wanted.bounty(), next: run.daily ? null : D.preview(), page: G.mayor.page(d, run) }); G.replay.end();
    if (pr.picks > 0 && G.time > rested) await F.perk(true); advance(); F.saveRun(); D.cleanup(); G.interact.clear();
  };
  /** Loop a clip into a canvas while a paper or menu covers the screen. -> {canvas (live 3:2 picture), clip, video: promise of {blob, ext} | null} or null. */
  F.film = (clip, w = 960) => { if (!clip || G.noRender) return null; const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = Math.round((w * 2) / 3); const s = G.replay.begin(clip, { frame: canvas }); return s && { canvas, clip }; };
  /** One season on. -> the calves who are not calves any more */
  function turn(run) { run.season++; if (run.season === 1) run.fed = 0; if (run.season > 3) { run.season = 0; run.year++; } for (const c of run.calves) c.age++; const grown = run.calves.filter((c) => c.age >= 5); run.calves = run.calves.filter((c) => c.age < 5); return grown; }
  function advance() { for (const g of turn(G.run)) E.emit('calf:grown', { calf: g }); P.hp = P.maxHp; P.stamina = 100; pr.recompute(); }

  // ---------- instincts ----------
  F.perk = async (forced = false) => { if (modal) return until(() => !modal); modal = true; const prev = G.state; G.state = 'modal'; G.input.releaseAll(); const bonus = pr.bonus; pr.bonus = 0; const cards = pr.offer(3, bonus); if (cards.length) { const wasLocked = G.input.locked; G.input.unlock(); E.emit('perk:open', { cards }); const id = await G.ui.pickPerk(cards, { level: pr.level, bonus, name: P.name }); pr.addPerk(id); if (wasLocked && !forced) G.input.lock(); } pr.picks--; rested = G.time + APART; modal = false; if (!forced) { G.state = prev === 'modal' ? 'play' : prev; } };

  // ---------- death and inheritance ----------
  E.on('player:death', ({ by, kind }) => { if (dead) return; dead = { by, kind }; });
  F.death = async () => {
    const run = G.run, by = dead.by, def = by?.def; G.input.releaseAll(); G.slowmo(0.22, 1.2, 1); G.audio.music?.('silence'); await G.waitReal(2.6); await G.ui.fade?.(1, 0.9); G.state = 'mounted'; G.input.enabled = false; G.input.unlock();
    G.daily.keep(); const heirs = run.daily ? [] : run.calves.slice(); const pregnant = run.cows.find((c) => c.pregnant); if (!heirs.length && pregnant && !run.daily) heirs.push({ ...D.makeCalf(pregnant), unborn: true }); const photo = G.trailcam.pickBest(); const human = by?.kind === 'hunter' && def; const killer = human ? { id: def.id, name: by.name } : null;
    const entry = { key: `${run.seed}.${run.gen}`, name: run.name, gen: run.gen, year: run.year, season: run.season, respect: pr.respect, bounty: G.wanted.bounty().text, hunters: run.stats.hunters, best: run.stats.best, bestName: run.stats.bestName, by: by?.name || (by?.kind === 'wolf' ? 'Wolves' : by?.kind === 'bear' ? 'A bear' : 'Bad luck'), loot: pr.loot.slice(), antlers: { ...P.antlers }, when: Date.now() }; S.data.hall = [entry, ...S.data.hall.filter((h) => h.key !== entry.key)].slice(0, 24); S.record('gen', run.gen); S.record('respect', pr.respect); S.record('hunters', run.stats.hunters);
    D.cleanup(); G.interact.clear(); G.vm.visible = false; F.room = human && G.props.room ? G.props.room.enter({ def, name: by.name, antlers: { ...P.antlers }, loot: pr.loot.slice(), moose: run.name, photos: G.trailcam.photos }) : null; E.emit('mounted', { entry, killer }); G.audio.music?.('mounted'); G.ui.fade?.(0, 1.4);
    const r = await G.ui.mounted({ entry, grid: D.grid(), bounty: G.wanted.bounty(), killer, def: human ? def : null, heirs, run, photo, hasRoom: !!F.room }); await G.ui.fade?.(1, 0.7); G.props.room?.exit?.(); F.room = null;
    if (!r || r.action !== 'heir' || !heirs.length) { if (!run.daily) S.data.run = null; S.flush(); return false; }
    const calf = r.calf || heirs[0]; const keep = pr.perks.slice().sort((a, b) => ['common', 'rare', 'legendary'].indexOf(PERK[b].rarity) - ['common', 'rare', 'legendary'].indexOf(PERK[a].rarity)).slice(0, Math.ceil(pr.perks.length / 2)); const next = { ...run, gen: run.gen + 1, name: calf.name, father: run.name, genes: calf.genes, coat: calf.genes.includes('albino') ? 'white' : calf.genes.includes('melan') ? 'black' : run.coat, year: run.year + 2, season: 0, kid: 0, calves: [], cows: [], owned: run.owned.filter((t) => t === 0 || G.rng.chance(0.55)), killer: killer ? { ...killer, father: run.name } : null, avenged: !killer, mayor: false, mass: 370, fed: 0.45, ancestors: [...run.ancestors, { name: run.name, by: entry.by, hunters: run.stats.hunters }], stats: { ...run.stats } };
    const resp = pr.respect, lvl = Math.max(1, Math.ceil(pr.level / 2)); F.begin(next); pr.respect = resp; pr.level = lvl; pr.need = need(lvl); pr.perks = keep; pr.recompute(); P.hp = P.maxHp; F.saveRun(); await G.ui.heirCard?.({ run: next, calf, keep: keep.map((k) => PERK[k]) }); return true;
  };

  // ---------- challenge links: #beat-342-enormoose means "beat Enormoose's 34.2 m" ----------
  let own = ''; const readHash = () => { const h = globalThis.location?.hash || ''; if (h && h === own) return; const m = /^#beat-(\d{1,5})-([a-z0-9-]{1,40})$/i.exec(h); G.challenge = m ? { dist: m[1] / 10, name: m[2].split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), beaten: false } : null; }; readHash(); addEventListener('hashchange', readHash);
  /** The hash that dares somebody to beat a distance. */
  F.challengeHash = (dist, name) => `#beat-${Math.max(1, Math.round(dist * 10))}-${String(name).normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'a-moose'}`;

  /** Put a dare into this page's address, so the page's own Share > Copy link carries it. */
  F.dare = (dist, name) => { own = F.challengeHash(dist, name); try { location.hash = own; } catch { /* sandboxed */ } return own; };

  // ---------- main loop ----------
  F.run = async () => {
    for (;;) {
      const c = F.auto || (await F.title()); F.auto = null; if (!G.params.has('auto')) await G.ui.fade?.(1, 0.35); await G.ready?.(); if (c.action === 'continue' && S.data.run) F.loadRun(S.data.run); else F.begin(F.freshRun({ name: c.name, daily: c.daily, bull: c.daily ? null : c.bull }));
      for (;;) { const r = await F.day(); if (F.quit) { F.quit = false; await G.ui.fade?.(1, 0.4); break; } if (r === 'dead') { if (!(await F.death())) break; } else await F.dayEnd(); if (G.run.daily) break; }
    }
  };
  /** Called every rendered frame. */
  F.update = () => { if (G.state === 'play' && pr.picks > 0 && G.time > rested && D.day?.t > 8 && !modal && !sleeping && !D.day?.over && !P.locked && P.alive && !P.charging && !G.salt?.stuck && !G.hud.fight && !G.hud.court && (!G.family || G.family.free()) && G.timeScale > 0.9 && !D.hold && G.combat.launches.every((r) => r.done || r.t > 2.2) && D.quiet > 1.5) F.perk(); if (F.room) F.room.update?.(G.rdt); };
  return F;
}
