// The replay film. On the front page it is a silent movie with the noises put back: once round at full volume, once from the next room, and then
// it has made its point. As a video to send (G.replay calls that one a reel) it has to work on a telephone in a loud kitchen, so it is mostly
// silence with things in it: your hooves, your breath, his last words, the blow, nothing. The same blow from the bushes, and there is the band, and
// him on top of the band. A chord with the thud, a groan, and the wildlife has the last word.
import { clamp } from './dsp.js';

export function createFilm(G, A, V, band, talk, foley) {
  const { at, me, arrive, surface } = foley;
  let stage = null, shot = null, t = 0, x = 0, z = 0, stride = 0, foot = 1, lines = [], fall = null; const cries = new Map();

  /** A new shot begins: whoever was in the middle of something stops. */
  function cut(s) { for (const h of cries.values()) h.stop(0.03); cries.clear(); stage = s; shot = s?.shot; stride = 0; fall = null; t = s ? shot.from - 1e-3 : 0; if (!s) band.film('end'); }
  /** The blow. It does not slow down with the picture, because an octave lower there would be nothing left of it on a small loudspeaker, and no hill answers it, because what comes next is silence. */
  const blow = (p) => { for (const [name, gain, o] of [['whump', 0.8, { wet: 1, take: 0 }], ['whump', 1.1, { wet: 1, take: 1, pitch: 1.8, delay: 0.004 }], ['smack', 1.5, { wet: 0.6, take: 2 }], ['clack', 1, { wet: 0.6, take: 0 }]]) V.play(name, { flat: !p, x: p?.x, y: p?.y, z: p?.z, ref: 22, gain, bus: 'world', echo: 0, bend: false, pr: 10, ...o }); };

  const F = {};
  F.update = (rdt) => {
    const s = G.replay?.stage || null; A.film = 1; if (s !== stage || (s && (s.shot !== shot || s.t < t))) cut(s); if (!s || shot.card) return;
    const c = s.clip, was = t, now = (t = s.t), pass = (m) => was < m && now >= m, eyes = shot.cam === 'eyes', g = s.reel ? 1 : [1, 0.4][s.rounds] || 0, p = eyes ? G.camera.position : s.moose.group.position, d = Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; if (!g) return;
    A.film = s.dt / Math.max(0.001, Math.min(rdt, 0.1)); if (!s.reel) foley.through('room');        // the page is in front of the valley, the film is in front of the page
    if (d < 2 && now < c.at + (s.reel ? 0 : 0.6) && (stride += d) > 1.8) {
      stride = 0; foot = -foot; const hoof = `hoof_${surface(p.x, p.z)}`, y = p.y + 0.3; if (eyes) { me(hoof, 0.55, { pan: foot * 0.17, wet: 0.08 }); if (foot > 0) { me('stomp', 0.25); me('breathOut', 1.2, { pitch: 1.1 }); } else me('breathIn', 0.8, { pitch: 1.1 }); } else { at(hoof, p.x, y, p.z, 1.1 * g, { ref: 14 }); if (foot > 0) at('stomp', p.x, y, p.z, 0.7 * g, { ref: 14 }); }
    }
    if (s.reel) {      // air: rushing past your ears until the last arm's length, when everybody holds their breath; then past his
      const near = clamp((now - c.at + 1.9) / 1.6), run = eyes && now < c.at - 0.3, b = s.people[0].body?.com, v = !eyes && b && fall && s.dt > 0 ? Math.hypot(b.x - fall.x, b.y - fall.y, b.z - fall.z) / s.dt : 0, flying = now > c.at && now < c.land; fall = b ? { x: b.x, y: b.y, z: b.z } : null;
      V.bed('rumble', run ? 0.3 * near ** 2 : 0, { bus: 'world', tau: 0.05, pitch: (0.85 + 0.5 * near) * foley.heft() }); V.bed('windOpen', run ? 0.4 + 1.5 * near ** 2 : flying && v < 60 ? clamp(v / 16) : 0, { bus: 'world', tau: run || flying ? 0.12 : 0.04, pitch: run ? 1.2 + 0.6 * near : 1.7 });
    }
    for (const q of lines) if (q.buffer && !q.said && now >= q.t && now < c.at - 0.15) { q.said = true; const h = V.play(null, { buffer: q.buffer, track: s.people[0].m.group.position, up: 1.6, bus: 'voice', pr: 9, ref: 18, gain: 0.27, wet: 0.2 }); if (h) cries.set(q, h); }
    s.people.forEach(({ k, body }, i) => {
      if (!body) return; const b = body.com;
      if (pass(k.at)) {
        for (const q of lines) cries.get(q)?.stop(0.02); if (i) { at('pins', b.x, b.y, b.z, 0.8 * g); at('smack', b.x, b.y, b.z, 0.7 * g); }
        else if (eyes) { blow(); me('oof', 0.6, { pitch: talk.shift(k.rec.actor), pr: 9 }); A.duck('bed', 0.06, 1.5, 0.35); }
        else {
          if (s.reel) blow(b); else { at('snort', p.x, p.y + 2, p.z, 1.2 * g, { ref: 12 }); at('whump', b.x, b.y, b.z, g, { ref: 16, wet: 0.5, echo: 0.5 }); at('smack', b.x, b.y, b.z, 0.6 * g, { ref: 14 }); A.duck('music', 0.4, 1.4 + c.land - c.at, 0.9); }
        }
        if (c.perfect && !i) at('ting', b.x, b.y, b.z, 0.8 * g, { ref: 20, bend: false });
        const buffer = !(s.reel && eyes) && talk.cryOf(k.rec), h = buffer && V.play(null, { buffer, track: b, bus: s.reel ? 'voice' : 'room', pr: 9.5, ref: 20, gain: (s.reel ? 0.62 : 0.44) * g, wet: s.reel ? 0.25 : 0.5, echo: s.reel ? 0.25 : 0.5, doppler: 1.4, bend: !s.reel, delay: s.reel ? 0.12 : 0 }); if (h) { cries.set(k, h); if (s.reel) A.duck('music', 0.5, Math.min(1.3, 0.12 + (buffer.hold?.[0] ?? 1)), 0.5); }
      }
      if (pass(k.at + (k.rec.airT || 1.2))) {
        const pitch = talk.shift(k.rec.actor), wet = k.rec.landing === 'water'; cries.get(k)?.stop(0.02); arrive(k.rec, k.rec.landing || 'ground', 14 * g, b.x, b.y, b.z); if (s.reel && !i) at('smack', b.x, b.y, b.z, 1, { ref: 16, bend: false, echo: 0 });
        if (!wet) { at('oof', b.x, b.y, b.z, 0.9 * g, { delay: 0.035, pitch, ref: 14 }); at('groan', b.x, b.y, b.z, (s.reel ? 1 : 0.8) * g, { delay: s.reel ? 0.6 : 0.75, pitch, ref: 14, bend: !s.reel }); }
        else if (s.reel && !i) at('tremolo', b.x + 15, b.y + 9, b.z + 15, 0.7, { delay: 0.5, bus: 'bed', ref: 24, bend: false });      // somebody else saw that
      }
    });
    foley.through(null);
  };

  /** The big cut announces its own turning points. */
  G.events.on('reel', ({ phase, stage: s, clip: c }) => {
    if (!A.ctx || A.asleep || !s) return; const eyes = s.shot.cam === 'eyes';
    if (phase === 'eyes') { me('snort', 1); lines = c.words.filter((w) => w.t > s.shot.from - 0.3).map((w) => { const q = { t: w.t, buffer: null, said: false }; talk.record(w.who, w.text, (b) => { q.buffer = b; }); return q; }); }
    else if (phase === 'bush') { lines = []; if (s.shot.flash) V.play('flash', { flat: true, bus: 'world', gain: 0.4, bend: false }); }
    else if (phase === 'hit' && !eyes) V.play('crash', { flat: true, bus: 'stings', gain: 0.6, bend: false });
    else if (phase === 'card') { if (c.landing !== 'water') V.play('bellow', { flat: true, bus: 'world', gain: 0.26, delay: 0.12, lp: 2600, wet: 1.6, echo: 1.2, sec: 1.15, pitch: 1.05, bend: false, take: 1 }); V.play('honk', { flat: true, bus: 'world', gain: 0.75, delay: 1.62, wet: 0.15, echo: 0, pan: 0.2, take: 0, bend: false }); }
    band.film(phase === 'hit' && eyes ? 'first' : phase, c.perfect);
  });
  return F;
}
