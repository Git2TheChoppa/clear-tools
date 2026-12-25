// What your family does all day. Whoever you launch gets returned (game/rally.js): by yours when you ask, and if you have nobody yet, by somebody who happened to be walking past.
// That is also how the first cow of a life arrives, about ten seconds after the first hunter leaves, and shortly after that there is something she forgot to mention.
import { clamp, damp, fwdX, fwdZ, wrapPi, yawTo } from '../core/math.js';
import { COWS, RALLY, CALVES } from '../ai/moose/lines.js';
import { dist, heading, bearing } from '../ai/moose/body.js';

const REACH = 50, EARSHOT = 95, WIDE = 0.55, CHEW = 9;                       // metres: how far away he may be, how far away she may be; how squarely you have to look at him; seconds she chews in between

export function create(G, K, { herd, rally, spawnCow }) {
  const P = G.player, E = G.events, D = () => G.director, R = () => G.rng, calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  /** fetch: {cow, h} = the button would bring you this man right now. */
  const H = { fetch: null }; const hud = { name: '', who: '', fresh: true }, sign = { cue: null, ring: 0 }; let look = 0, errand = null, promise = null, nextUp = null, debut = null;
  const book = () => (G.save.data.seen.cows ??= { flown: 0, met: 0, won: 0, fetched: 0 }), mine = () => herd.cows.filter((a) => a.follow && !a.removed), idle = () => G.state === 'play' && P.alive && !P.locked && !G.fight?.phase && !G.court?.cow && !rally.rec;
  const fit = (h) => h.kind === 'hunter' && h.alive && !h.launchedAt && !h.removed && !h.intangible && !h.perched && !h.vehicle && h.launchable !== false && h.pos.y - G.terrain.heightAt(h.pos.x, h.pos.z) < 1.2;

  // ---------- "that one" ----------
  /** Whoever you are looking at, and whichever of yours is nearest to him and not chewing. */
  function find() {
    let best = null, bs = 1e9; for (const h of G.actors) if (fit(h)) { const d = dist(h, P); if (d > REACH || d < 3.5) continue; const w = bearing(P, h); if (w > WIDE) continue; const s = d + w * 40 - (H.fetch?.h === h ? 8 : 0); if (s < bs && (d < 30 || (h.known || 0) > G.time || G.sight(P.eye, { x: h.pos.x, y: h.pos.y + 1.2, z: h.pos.z }) > 0.2)) { bs = s; best = h; } }
    if (!best) return null; let cow = null, cd = EARSHOT; for (const a of mine()) if (a.state === 'herd' && G.time > (a.full || 0)) { const d = dist(a, P); if (d < cd) { cd = d; cow = a; } } return cow ? { cow, h: best } : null;
  }
  /** The bellow button. true = it was for one of yours, so nobody else has to hear it. */
  H.call = () => {
    if (!idle()) return false; H.fetch = find(); const f = H.fetch; if (!f) { const kid = herd.calves.find((q) => q.follow && q.state === 'herd' && dist(q, P) < 14); if (kid && !trouble() && kid.ask()) return false; const a = mine().find((q) => q.state === 'herd' && dist(q, P) < 40); if (a && R().chance(0.35)) K.later(0.5, () => a.say(G.time < (a.full || 0) ? COWS.chewing : COWS.nobody, { force: true }), a); return false; }
    if (f.h.entry?.boss) { f.cow.say(COWS.yours, { force: true, far: 120 }); return false; } if (!f.cow.serve(f.h, { need: 0 })) return false; book().fetched++; E.emit('family:fetch', { cow: f.cow, hunter: f.h }); K.later(0.25, () => f.cow.state === 'fetch' && f.cow.say(COWS.fetch, { force: true, far: 120 }), f.cow); H.fetch = null; return true;
  };
  E.on('rally:over', ({ cow }) => { if (cow) cow.full = G.time + CHEW; });

  // ---------- somebody walking past ----------
  /** A cow nobody has met, close to where he came down: one who is about already, or one who steps out of the trees behind him. */
  function passerby(h) {
    let best = null, bd = 60; for (const a of herd.cows) if (!a.follow && !a.removed && a.calm() && dist(a, h) < bd) { bd = dist(a, h); best = a; } if (best) return best; const away = heading(P, h), d0 = dist(P, h);
    let at = null; for (let i = 0; i < 24 && !at; i++) { const y = away + R().range(-0.9, 0.9) * (0.4 + i / 24), r = R().range(15, 26) + i * 0.8, x = h.pos.x + fwdX(y) * r, z = h.pos.z + fwdZ(y) * r; if (Math.hypot(x, z) > 435 || G.terrain.waterDepthAt(x, z) > 0 || G.terrain.slopeAt(x, z) > 0.6 || G.colliders.query(x, z, 1.4).length) continue; if (d0 + r < 70 && G.sight(P.eye, { x, y: G.terrain.heightAt(x, z) + 1.4, z }) > 0.3 && i < 18) continue; at = { x, z }; }
    at ??= D().clearSpot(h.pos.x + fwdX(away) * 26, h.pos.z + fwdZ(away) * 26, 30, 12); const a = spawnCow(D().makeCow(), at.x, at.z); a.yaw = heading(a, h); a.known = G.time + 30; return a;
  }
  /** Hunters who are up to something, and teeth. */
  const trouble = (r = 45) => G.actors.some((h) => h.alive && !h.launchedAt && !h.retired && ((h.kind === 'hunter' && dist(h, P) < r) || ((h.kind === 'wolf' || h.kind === 'bear') && dist(h, P) < 60)));
  /** Now and then one of yours brings somebody back who was not ordered. If you drop him she leaves it for the day. */
  let polite = 0, huff = null; E.on('day:start', () => { huff = null; polite = 0; });
  function unasked(h) {
    if (G.time < polite || huff === D().day || !idle() || P.winding || P.charging || book().fetched < 1 || (h.flights || 0) > 1 || dist(h, P) > 60 || trouble()) return null; let cow = null, cd = EARSHOT; for (const a of mine()) if (a.state === 'herd' && G.time > (a.full || 0) && dist(a, h) < cd) { cd = dist(a, h); cow = a; }
    if (!cow || !cow.serve(h, { line: RALLY.opening, need: 0 })) return null; polite = G.time + 90; cow.gifted = true; return null;
  }
  /** You have launched a man and there is nobody at home: she has seen it, and she is well brought up. Returns {going} until she has made up her mind about you. */
  H.returned = (h) => {
    if (mine().length) return unasked(h); if (errand || rally.rec || !h || h.removed || h.kind !== 'hunter' || !P.alive || G.court?.cow || G.fight?.phase || (h.flights || 0) > 1 || dist(h, P) > 130) return null; const cow = passerby(h), first = !rally.learned().serves;
    errand = { cow, h, t: 0, first, going: true }; E.emit('cow:errand', { cow, hunter: h, first }); if (!cow.serve(h, { line: first ? RALLY.debut : RALLY.opening, need: 1 })) { errand.going = false; errand = null; return null; } return errand;
  };
  E.on('launch:end', (r) => { if (r.by === P && r.rally === undefined && r.actor?.kind === 'hunter' && D().day && !D().hold) H.returned(r.actor); });
  const BUSY = new Set(['fetch', 'offer', 'kick', 'await', 'volley']);
  /** Is there room for somebody else? The director and the bulls ask before they send anyone. */
  H.free = () => !errand && !rally.rec && !wed && !debut && !nextUp && !herd.cows.some((a) => a.follow && BUSY.has(a.state));
  /** Nothing of all this is still going on: nobody on her way, nobody in the air, nobody to be fetched for the first time. */
  H.settled = () => !errand && !rally.rec && !wed && !debut && !nextUp && book().fetched > 0 && mine().every((a) => !BUSY.has(a.state)) && G.combat.launches.every((r) => r.done);
  E.on('rally:serve', ({ cow, again }) => { if (errand?.cow === cow && !again) errand.on = true; });
  /** Did you give him back? That is all she wanted to know. If you sent him home she walks up while he flies, and says so when he is down. */
  let wed = null;
  function yes() {
    const w = wed, a = w.cow; if (a.removed || a.follow || !P.alive) { wed = null; if (w.q) w.q.going = false; return; } if (!w.near && G.time > w.t - 0.3 && w.until > w.t) { w.near = true; a.set('come', 14); }
    if (G.time < w.t || (G.time < w.until && w.rec && !w.rec.done)) return; wed = null; join(a, clamp(0.55 + 0.05 * w.n, 0, 1)); if (w.q) w.q.going = false; const t = G.time + 2.8; lens(a, () => a.follow && G.time < t, 3, 1.7);
  }
  E.on('rally:over', ({ n, need, cow, why, rec }) => {
    if (cow?.gifted) { cow.gifted = false; if (why === 'drop' && !n) huff = D().day; } const q = errand; if (!cow || cow.removed || cow.follow) return void (q && (q.going = false)); errand = null; if (need && n >= need) { wed = { cow, q, n, rec, t: G.time + 0.9, until: G.time + (why === 'home' ? 7 : 0.9), near: false }; cow.shy = G.time + 14; return; } if (q) q.going = false; K.later(0.8, () => cow.say(RALLY.missed, { force: true, far: 200 }), cow); promise = { cow, t: G.time + 90 };
  });
  E.on('cow:gaveup', ({ cow }) => { if (errand?.cow === cow) { errand.going = false; errand = null; promise = { cow, t: G.time + 90 }; } });
  function join(cow, love) { if (cow.removed || cow.follow || !P.alive || G.court?.cow === cow) return; cow.say(RALLY.joined, { force: true, far: 200 }); cow.follow = cow.family = true; cow.set('herd'); E.emit('hearts', { x: cow.pos.x, y: cow.pos.y + 2.2, z: cow.pos.z, n: 14 }); E.emit('family:join', { cow, love, how: 'rally' }); }

  // ---------- the first evening with somebody ----------
  let told = 0; E.on('narrate', ({ text, hold, delay = 0 }) => { if (text) told = Math.max(told, G.real + delay + (hold || 1 + String(text).length * 0.05)); });
  E.on('family:join', ({ cow }) => {
    if (cow.gone || !cow.set) return; const run = G.run, first = run.cows.length <= 1 && !run.calves.length && !run.kid && !run.daily; hud.fresh = book().fetched < 2; if (book().fetched < 2) nextUp = { t: G.time + (first ? 40 : 2.4) };
    if (first) { run.kid = 1; debut = { t: G.time + 2.6, cow, step: 0, a: null }; }
  });
  /** The next one on the list walks into the picture, and it says "Fetch" on the button. */
  function bring() { const d = D().day; if (!d) return; for (const h of G.actors) if (fit(h) && dist(h, P) < 60) return; const e = d.list.find((q) => q.status === 'waiting' && !q.boss && !q.squad) || null, at = D().ahead(28, 40) || D().ahead(24, 48, true); if (e && at) D().spawnHunter(e, at); }
  const run1 = () => (book().kids || 0) < 2, done = (secs) => { debut = null; if (nextUp) nextUp.t = Math.min(nextUp.t, G.time + secs); };
  /** He was behind her the whole time. Then he wants to be the man. */
  function kid(dt) {
    const k = debut, cow = k.cow; if (cow.removed || !cow.follow || !P.alive) { debut = null; return; } if (k.step === 0) { if (G.time < k.t || !idle() || (G.time < k.t + 12 && (cow.state !== 'herd' || G.real < told + 0.4 || G.combat.launches.some((r) => !r.done)))) return; const c = D().makeCalf(cow.cow); c.step = 1; const y = heading(P, cow), x = cow.pos.x + fwdX(y) * 5, z = cow.pos.z + fwdZ(y) * 5, at = D().clearSpot(x, z, 12, 4); G.run.calves.push(c); const a = (k.a = G.ai.moose.spawnCalf({ ...c, scale: 0.75 }, at.x, at.z)); a.family = true; a.yaw = heading(a, P); a.arrive?.(); a.known = G.time + 40; book().kids = (book().kids || 0) + 1; k.step = 1; k.t = G.time + 0.8; lens(a, () => a.state === 'arrive', 8, 1); E.emit('family:stepson', { calf: c, cow, actor: a }); return; }
    if (k.step === 1 && G.time > k.t) { k.step = 2; k.t = G.time + 2.6; cow.look = P.eye; cow.say(run1() ? COWS.forgot.slice(0, 1) : COWS.forgot, { force: true, far: 200 }); return; } if (k.step === 2 && G.time > k.t) { if (!k.a.removed) k.a.say(run1() ? CALVES.stepdad.slice(0, 1) : CALVES.stepdad, { force: true, far: 200 }); k.step = 3; k.t = G.time + 2.9; return; }
    if (k.step === 3 && G.time > k.t) { if (k.a.removed || !k.a.follow || G.time > k.t + 13) return done(4); if ((G.real < told - 1.2 && G.time < k.t + 5) || !idle() || trouble(30) || !k.a.ask()) return; k.step = 4; k.t = G.time + 12; return; } if (k.step === 4 && (k.a.air || k.a.state !== 'me' || G.time > k.t)) { if (k.a.air) { if (!k.flew) k.flew = true; if (!k.a.air.settled) return; } done(k.flew ? 3 : 0.5); }
  }

  // ---------- the calf wants to be the man ----------
  let whim = 30, bold = 0; const ready = () => herd.calves.find((a) => a.follow && a.state === 'me' && a.ready && dist(a, P) < 4.6 && bearing(P, a) < 0.75);
  /** Is it time to ask again? Soon after he came, and then whenever you stand about. */
  herd.asks = () => { if (herd.scare > 0 || herd.alarm > 0 || rally.rec || errand || debut || G.time < whim || P.speed > 2.5 || trouble(24)) return false; whim = G.time + R().range(45, 90); return true; };
  /** Or there is a man standing just the right distance away, looking the other way. */
  function dare() { if (G.time < bold || !idle() || P.speed > 2.5 || P.winding || herd.scare > 0 || herd.alarm > 0 || errand || debut || (G.save.data.seen.kidflights || 0) < 1) return; const h = G.actors.find((q) => fit(q) && !q.retired && !(q.aiming > 0) && bearing(P, q) < 0.3 && dist(q, P) > 12 && dist(q, P) < 27); if (!h || G.actors.some((q) => q !== h && fit(q) && !q.retired && dist(q, P) < 30)) return; const kid = herd.calves.find((q) => q.follow && q.state === 'herd' && dist(q, P) < 14); if (kid?.ask(true)) bold = G.time + 75; }
  E.on('calf:flew', ({ actor }) => { whim = G.time + 22; const m = mine().find((a) => dist(a, P) < 60); if (m && (actor.air?.first || R().chance(0.5))) K.later(actor.air?.first ? 1.9 : 0.4, () => m.say(actor.air?.first ? COWS.where.slice(0, 1) : COWS.where, { force: true, far: 200 }), m); });
  /** One button, three meanings, in this order: a man who is about to land on your nose, a calf in front of it, and everybody else. */
  H.take = () => rally.take(); H.busy = () => rally.busy() || !!ready();
  H.keeps = () => { if (rally.keeps()) return true; const a = ready(); if (!a) return false; const w = P.windup; G.hitstop(70); P.addShake(0.5, 0.3); P.recoil(0.12, 0); G.viewmodel?.impact?.(0.6); const f = a.throw(w); if (!P.locked) P.trackBody(f); return true; };

  // ---------- the lens ----------
  /** Goes in on her while she makes up her mind, the way it does in films about animals. Whoever is doing something keeps his own eyes. */
  function lens(cow, on = () => cow.state === 'offer', secs = 3, up = 1.5) {
    const I = G.input, hands = () => Math.hypot(I.move.x, I.move.y) > 0.1 || I.down('attack') || Math.abs(I.look.x) + Math.abs(I.look.y) > 0.004, d = dist(cow, P); if (calm?.matches || hands() || G.actors.some((h) => h.kind === 'hunter' && h.alive && h.aiming > 0.05 && dist(h, P) < 60) || P.locked || P.winding || P.charging || d > 75 || d < 1.5 || G.sight(P.eye, { x: cow.pos.x, y: cow.pos.y + 1.6, z: cow.pos.z }) < 0.25) return; let t = 0; P.trackBody(null);
    const L = (P.locked = { type: 'lens', fov: -clamp((d - 9) * 2.2, 0, 46), update(dt) { const d = dist(cow, P); t += dt; if (!on() || t > secs || cow.removed || !P.alive || (t > 0.3 && hands())) { if (P.locked === L) P.locked = null; return; } const k = Math.min(1, t * 1.6); P.yaw = wrapPi(P.yaw + wrapPi(yawTo(P.pos.x, P.pos.z, cow.pos.x, cow.pos.z) - P.yaw) * (1 - Math.exp(-7 * k * dt))); P.pitch = damp(P.pitch, Math.atan2(cow.pos.y + up - P.eye.y, d) + 0.02, 6 * k, dt); L.fov = -clamp((d - (up < 1.4 ? 2 : 9)) * (up < 1.4 ? 9 : 2.2), 0, 46); } });
  }
  E.on('cow:offer', ({ cow }) => { if (!cow.follow) lens(cow); });

  H.update = (dt) => {
    const c = ready(); if (c && !rally.rec) { sign.cue = P.winding && P.windup > 0.85 ? 'go' : 'hold'; sign.ring = P.winding ? P.windup : 0; } else sign.cue = null; G.hud.ask = sign.cue ? sign : null;
    if ((look -= dt) <= 0) { look = 0.15; H.fetch = idle() ? find() : null; dare(); } const f = H.fetch; if (f) { hud.name = f.h.name; hud.who = f.cow.name; hud.fresh = book().fetched < 3; } G.hud.fetch = f && idle() && !f.h.entry?.boss ? hud : null; if (nextUp && G.time > nextUp.t && (G.real > told + 0.2 || G.time > nextUp.t + 8)) { nextUp = null; bring(); } if (wed) yes(); if (debut) kid(dt);
    if (errand) { errand.t += dt; const { cow, h } = errand; if (cow.removed || h.removed || errand.t > 45) { errand.going = false; errand = null; } }
    // she is still waiting for you to do it properly
    if (promise && idle() && !errand) { const c = promise.cow; if (c.removed || c.follow || G.time > promise.t) { promise = null; return; } if (c.calm() && dist(c, P) < 60) { const h = G.actors.find((q) => fit(q) && !q.retired && dist(q, P) < 42 && dist(q, c) < 60 && bearing(P, q) < 0.9); if (h) { promise = null; errand = { cow: c, h, t: 0 }; if (!c.serve(h, { line: RALLY.opening, need: 1 })) errand = null; } } }
  };
  H.clear = () => { H.fetch = null; G.hud.fetch = null; if (errand) errand.going = false; errand = promise = nextUp = debut = wed = null; whim = G.time + 20; bold = 0; };
  return H;
}
