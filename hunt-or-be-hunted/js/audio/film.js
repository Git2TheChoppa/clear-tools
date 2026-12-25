// The replay film. On the front page it is a silent movie with the noises put back: once round at full volume, once from the next room, and then
// it has made its point. As a video to send (G.replay calls that one a reel) it gets the whole treatment, because it has to travel without us:
// running, words and hooves and band, cut dead by the hit; the same again from the bushes, where the tune drops on the hit; a thud, a silence,
// a groan; and the name of the game, sung, under the score.
import { clamp } from './dsp.js';

export function createFilm(G, A, V, band, talk, foley) {
  const { at, me, arrive, surface } = foley;
  let stage = null, shot = null, t = 0, x = 0, z = 0, stride = 0, foot = 1, lines = [], rise = null; const cries = new Map();

  /** A new shot begins: whoever was in the middle of something stops. */
  function cut(s) { for (const h of cries.values()) h.stop(0.03); cries.clear(); rise?.stop(0.02); rise = null; stage = s; shot = s?.shot; stride = 0; t = s ? shot.from - 1e-3 : 0; if (!s) band.film('end'); }

  const F = {};
  F.update = (rdt) => {
    const s = G.replay?.stage || null; A.film = 1; if (s !== stage || (s && (s.shot !== shot || s.t < t))) cut(s); if (!s || shot.card) return;
    const c = s.clip, was = t, now = (t = s.t), pass = (m) => was < m && now >= m, eyes = shot.cam === 'eyes', g = s.reel ? 1 : [1, 0.4][s.rounds] || 0, p = eyes ? G.camera.position : s.moose.group.position, d = Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; if (!g) return;
    A.film = s.dt / Math.max(0.001, Math.min(rdt, 0.1)); if (!s.reel) foley.through('room');        // the page is in front of the valley, the film is in front of the page
    if (d < 2 && now < c.at + 0.6 && (stride += d) > 1.8) {
      stride = 0; foot = -foot; const hoof = `hoof_${surface(p.x, p.z)}`, y = p.y + 0.3; if (eyes) { me(hoof, 0.75, { pan: foot * 0.17, wet: 0.08 }); if (foot > 0) me('stomp', 0.4); if (Math.random() < 0.5) me('breathOut', 1.2); } else { at(hoof, p.x, y, p.z, 1.1 * g, { ref: 14 }); if (foot > 0) at('stomp', p.x, y, p.z, 0.7 * g, { ref: 14 }); }
    }
    if (s.reel) { const near = clamp((now - c.at + 1.4) / 1.4); V.bed('rumble', eyes && now < c.at - 0.3 ? 0.5 * near ** 2 : 0, { bus: 'world', tau: 0.05, pitch: (0.85 + 0.5 * near) * foley.heft() }); if (eyes && pass(c.at - 0.3)) A.duck('music', 0.25, 1, 0.2); }      // everybody holds their breath for the last arm's length
    for (const q of lines) if (q.buffer && !q.said && now >= q.t && now < c.at - 0.15) { q.said = true; const h = V.play(null, { buffer: q.buffer, track: s.people[0].m.group.position, up: 1.6, bus: 'voice', pr: 8, ref: 15, gain: 0.5, wet: 0.2 }); if (h) cries.set(q, h); }
    s.people.forEach(({ k, body }, i) => {
      if (!body) return; const b = body.com;
      if (pass(k.at)) {
        for (const q of lines) cries.get(q)?.stop(0.02); if (i) { at('pins', b.x, b.y, b.z, 0.8 * g); at('smack', b.x, b.y, b.z, 0.7 * g); }
        else {
          if (eyes) { me('whump', 1, { bus: 'world', wet: 0.5, echo: 0.5, pr: 9 }); me('smack', 0.6, { bus: 'world' }); me('snort', 0.9); } else { at('snort', p.x, p.y + 2, p.z, 1.2 * g, { ref: 12 }); at('whump', b.x, b.y, b.z, g, { ref: 16, wet: 0.5, echo: 0.5 }); at('smack', b.x, b.y, b.z, 0.6 * g, { ref: 14 }); }
          if (c.perfect) at('ting', b.x, b.y, b.z, 0.8 * g, { ref: 20, bend: false }); if (!s.reel) A.duck('music', 0.4, 1.4 + c.land - c.at, 0.9);
        }
        const buffer = talk.cryOf(k.rec), h = buffer && V.play(null, { buffer, track: b, bus: s.reel ? 'voice' : 'room', pr: 9.5, ref: 20, gain: 0.44 * g, wet: 0.5, echo: 0.5, doppler: 1.4 }); if (h) cries.set(k, h);
      }
      if (pass(k.at + (k.rec.airT || 1.2))) {
        const pitch = talk.shift(k.rec.actor), wet = k.rec.landing === 'water'; cries.get(k)?.stop(0.02); arrive(k.rec, k.rec.landing || 'ground', 14 * g, b.x, b.y, b.z);
        if (!wet) { at('oof', b.x, b.y, b.z, 0.9 * g, { delay: 0.035, pitch, ref: 14 }); at('groan', b.x, b.y, b.z, 0.8 * g, { delay: s.reel ? 0.95 : 0.75, pitch, ref: 14 }); }
        if (s.reel && !i) at(wet ? 'tremolo' : 'ravenTok', b.x + 15, b.y + 9, b.z + 15, 0.7, { delay: 0.5, bus: 'bed', ref: 24 });      // somebody else saw that too
      }
    });
    foley.through(null);
  };

  /** The big cut announces its own turning points. Until the hit it is as long as the film says, plus what slow motion adds. */
  G.events.on('reel', ({ phase, stage: s, clip: c }) => {
    if (!A.ctx || A.asleep || !s) return; const lead = c.at - s.shot.from + 0.6, full = c.perfect;
    if (phase === 'eyes') { band.film('run', { lead }); me('snort', 1); lines = c.words.filter((w) => w.t > s.shot.from - 0.3).map((w) => { const q = { t: w.t, buffer: null, said: false }; talk.record(w.who, w.text, (b) => { q.buffer = b; }); return q; }); }
    else if (phase === 'bush') { band.film('pickup', { lead }); lines = []; if (s.shot.flash) V.play('flash', { flat: true, bus: 'world', gain: 0.4, bend: false }); }
    else if (phase === 'hit') { if (s.shot.cam === 'eyes') { band.film('cut'); rise = V.play('swell', { flat: true, bus: 'stings', gain: 0.8, delay: 0.1, bend: false }); } else { band.film('drop', { full }); V.play('crash', { flat: true, bus: 'stings', gain: 0.6, bend: false }); } }
    else band.film(phase);
  });
  return F;
}
