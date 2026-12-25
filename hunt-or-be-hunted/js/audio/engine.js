// The room everything is heard in: buses, the valley's echo, slow motion, ducking, and a limiter so nothing ever hurts.
//
//   body, voice, world, bed ─► outside ─► air (dull under water and behind a menu) ─► sfx volume ─┐
//        └ wet ─► reverb of the open or of the woods ─► outside     └ echo ─► two slaps off the ridge ├─► glue ─► master volume ─► limiter ─► soft clip ─► out
//   ui, room ────────────────────────────────────────────────────────────────────► sfx volume ────┤
//   music ─► duck ─► the same dullness ─► music volume ───────────────────────────────────────────┘   (stings go straight to the volume)
//   after the glue ─► its own limiter and soft clip ─► the sound track of a film, whatever the master volume says
import { clamp, lerp } from './dsp.js';
import { ROOMS } from './rooms.js';

const RIDGES = [[-292, -292], [330, 250], [300, -330]];   // the hills that answer
/** Straight up to 0.7, then a soft shoulder that ends 1 dB below full. The input is halved first so overshoots up to +6 dB still land on the curve. */
const SHOULDER = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.19 * Math.tanh((a - 0.7) / 0.19)); });

export function createEngine(G, bank, thin) {
  const A = {
    ctx: null, t: 0, bus: {},
    /** Playback speed of the whole world. 1 = normal, about 0.5 in hit slow motion. */
    bend: 1,
    /** Where the ears are. */
    ear: { x: 0, y: 2, z: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0 },
    /** What the place does to sound; ambience.js keeps it up to date. */
    space: { forest: 0, snow: 0, fog: 0 },
    /** A menu is in front of the world; the game is paused and nobody makes a sound; you are a trophy in somebody's living room. */
    muffled: false, paused: false, indoors: false,
    /** Speed of the replay film while there is one. */
    film: 1,
    /** 0..1: how many darts you have in you. The band is not feeling well either. */
    woozy: 0,
  };
  let N = null, vel = 0, ducks = [], tape = null, spaceT = 0, deep = false; const last = {};

  const gain = (v = 1) => { const n = A.ctx.createGain(); n.gain.value = v; return n; };
  /** Reckon a moving parameter once per 128 samples, not for every one of them. Nobody can hear the difference and it halves the bill. */
  const calm = (p) => { try { p.automationRate = 'k-rate'; } catch { /* then it costs a little more */ } };
  const filter = (type, f, q = 0.707) => { const n = A.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; calm(n.frequency); return n; };
  const panner = (p) => { if (!A.ctx.createStereoPanner) return gain(1); const n = A.ctx.createStereoPanner(); n.pan.value = p; calm(n.pan); return n; };
  const comp = (th, knee, ratio, a, r) => { const n = A.ctx.createDynamicsCompressor(); n.threshold.value = th; n.knee.value = knee; n.ratio.value = ratio; n.attack.value = a; n.release.value = r; return n; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  /** The last gate, before the loudspeakers and before the tape: a limiter and a soft clip. */
  const gate = (from, to) => { const shape = A.ctx.createWaveShaper(); shape.curve = SHOULDER; chain(from, comp(-5, 0, 20, 0.0015, 0.09), gain(0.5), shape, to); };
  /** Glide a parameter, but only talk to it when the value has really changed. */
  const to = (key, param, v, tau = 0.05) => { if (last[key] !== undefined && Math.abs(last[key] - v) <= Math.abs(v) * 0.012 + 1e-5) return; last[key] = v; param.setTargetAtTime(v, A.t, tau); };
  /** A branch nobody can hear is left unplugged: even silence costs something to mix. It stays in for a while after its last use, for the tail. */
  const branch = (from, to) => ({ from, to, on: false, t: 0 }), lend = (b, used) => { if (used) { b.t = A.t; if (!b.on) { b.on = true; b.from.connect(b.to); } } else if (b.on && A.t - b.t > 6) { b.on = false; b.from.disconnect(b.to); } };
  A.gain = gain; A.filter = filter; A.panner = panner; A.chain = chain;

  /** Build the graph on a context (a live one, or an offline one in tests). */
  A.attach = (ctx) => {
    A.ctx = ctx; A.t = ctx.currentTime; for (const k in last) delete last[k]; ducks = []; N = {};
    N.glue = comp(-22, 14, 3.2, 0.012, 0.22); N.mix = gain(0.62); N.master = gain(1); chain(N.glue, N.mix, N.master); gate(N.master, ctx.destination);
    N.sfx = gain(1); N.sfx.connect(N.glue); N.musicVol = gain(1); N.band = branch(N.musicVol, N.glue);
    N.air = filter('lowpass', 20000); N.menu = gain(1); N.outside = gain(1); chain(N.outside, N.air, N.menu, N.sfx);
    A.bus.body = A.bus.voice = N.outside; A.bus.ui = A.bus.room = N.sfx; for (const b of ['world', 'bed']) { A.bus[b] = gain(1); A.bus[b].connect(N.outside); }
    A.bus.music = gain(1); N.musicDuck = gain(1); N.musicLp = filter('lowpass', 20000); chain(A.bus.music, N.musicDuck, gain(0.36), N.musicLp, N.musicVol); A.bus.stings = gain(0.52); A.bus.stings.connect(N.musicVol);
    // reverbs
    const verb = (name, input, out) => {
      const { again, wide } = ROOMS[name], c = ctx.createConvolver(), ring = gain(1), late = ctx.createDelay(0.1), lr = ctx.createChannelMerger(2); c.channelCount = 1; c.channelCountMode = 'explicit'; chain(input, c, ring, late); late.delayTime.value = wide;
      if (again) { const d = ctx.createDelay(1); d.delayTime.value = again[0]; chain(ring, d, filter('lowpass', again[2], -6), gain(again[1]), ring); }
      for (const side of [0, 1]) { const g = gain(side ? -0.8 : 0.8); chain(late, g); ring.connect(lr, 0, side); g.connect(lr, 0, side); } c.normalize = false;      // adding the late copy left and taking it away right: wide in stereo, gone in mono
      bank.room(name, ctx.sampleRate, (buf) => { if (buf && A.ctx === ctx) c.buffer = buf; }); return branch(lr, out);
    };
    A.bus.wet = gain(1); A.bus.musicWet = gain(1); N.rooms = ['ir_open', 'ir_wood'].map((name) => { const send = gain(0); A.bus.wet.connect(send); return { send, ...verb(name, send, N.outside) }; }); lend(verb('ir_music', A.bus.musicWet, N.musicDuck), true);
    // slaps off the hills
    A.bus.echo = gain(1); N.taps = [0, 1].map((i) => { const d = ctx.createDelay(2.5), f = filter('lowpass', i ? 1300 : 1900), h = filter('highpass', 190), g = gain(i ? 0.22 : 0.4), p = panner(0); d.delayTime.value = i ? 1.15 : 0.62; chain(A.bus.echo, d, h, f, g, p, N.outside); g.connect(A.bus.wet); return { d, g, p }; });
    A.setVolumes(true); return A;
  };
  /** A live context, only ever made inside a click or key press. Returns false if this browser has none. Two hundredths of a second late is still on time for a hoof, and waking up half as often keeps it from stuttering. */
  let refused = 0;
  A.open = () => { if (A.ctx) return true; const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C || refused > 2) return false; try { A.attach(new C({ latencyHint: thin ? 0.035 : 0.02 })); return true; } catch (e) { if (!refused++) console.warn('[audio] no sound here:', e?.message || e); A.ctx = null; return false; } };
  A.setVolumes = (now) => { if (!N) return; const s = G.save.data.settings, v = (x, d) => Math.pow(clamp(x ?? d, 0, 1.5) / d, 1.7); const set = (p, x) => (now === true ? (p.value = x) : p.setTargetAtTime(x, A.ctx.currentTime, 0.03)); set(N.master.gain, v(s.master, 0.8)); set(N.musicVol.gain, v(s.music, 0.7)); set(N.sfx.gain, v(s.sfx, 1)); };

  /** Lower a bus for a moment: 'music' | 'bed' | 'world'. The deepest request wins. */
  A.duck = (bus, level, hold = 0.3, release = 0.5) => { if (!(level >= 0)) return; ducks.push({ bus, level, until: A.t + hold, release }); if (ducks.length > 24) ducks.shift(); };
  const ducked = (bus) => { let g = 1; for (const d of ducks) if (d.bus === bus) { const k = A.t < d.until ? 0 : (A.t - d.until) / d.release; if (k < 1) g = Math.min(g, lerp(d.level, 1, k * k * (3 - 2 * k))); } return g; };

  /** The mix as a stream, for the sound track of a film. Taken before the master volume: whoever plays with the sound down still sends a video that has some. */
  A.tape = () => { if (!A.ctx?.createMediaStreamDestination) return null; if (!tape) { const out = A.ctx.createMediaStreamDestination(), feed = gain(1); gate(feed, out); tape = { ...branch(N.mix, feed), out }; } lend(tape, true); return tape.out.stream; };
  /** Call this whenever the band is about to play or still playing. */
  A.tune = () => lend(N.band, true);

  A.update = (rdt) => {
    if (!N) return; A.t = A.ctx.currentTime;
    // slow motion: the world is a tape and somebody has a thumb on it. A slightly loose spring, so it bounces back past normal for an instant.
    const slow = Math.pow(clamp(A.film * (G.state === 'play' || G.state === 'title' ? G.timeScale : 1), 0.05, 1), 0.45) * (1 + A.woozy * (0.045 * Math.sin(A.t * 2.3) + 0.03 * Math.sin(A.t * 3.7))); const n = Math.max(1, Math.ceil(rdt / 0.006)), h = Math.min(rdt, 0.12) / n; for (let i = 0; i < n; i++) { vel += ((slow - A.bend) * 520 - vel * 24) * h; A.bend += vel * h; } if (slow === 1 && Math.abs(A.bend - 1) < 0.002 && Math.abs(vel) < 0.05) { A.bend = 1; vel = 0; }
    const m = G.camera.matrixWorld.elements, e = A.ear; e.x = m[12]; e.y = m[13]; e.z = m[14]; e.rx = m[0]; e.ry = m[1]; e.rz = m[2]; e.fx = -m[8]; e.fy = -m[9]; e.fz = -m[10];
    // place
    const uw = G.player?.underwater && G.state === 'play' ? 1 : 0, dull = A.muffled || A.indoors; to('air', N.air.frequency, uw ? 420 : dull ? 650 : 20000, uw ? 0.03 : 0.08); to('uwm', N.musicLp.frequency, uw ? 520 : 20000, 0.08);
    to('menu', N.menu.gain, A.indoors || A.paused ? 0 : A.muffled ? 0.28 : 1, 0.12);
    if ((spaceT -= rdt) <= 0) {
      spaceT = 0.2; const s = A.space; deep = s.forest > (deep ? 0.35 : 0.5); N.rooms.forEach((r, i) => { const here = i === +deep; to('room' + i, r.send.gain, here ? (1 - 0.72 * s.snow) * (1 + 0.3 * s.fog) : 0, 0.4); lend(r, here); }); lend(N.band, false); if (tape) lend(tape, !!G.replay?.stage);
      const near = RIDGES.map(([x, z]) => [Math.hypot(x - e.x, z - e.z), x, z]).sort((a, b) => a[0] - b[0]); N.taps.forEach((tap, i) => { const [d, x, z] = near[i], sec = clamp((2 * d) / 343, 0.28, 2.2); if (Math.abs((last['tap' + i] || 0) - sec) > 0.05) to('tap' + i, tap.d.delayTime, sec, 1.5); to('tp' + i, tap.p.pan || tap.p.gain, tap.p.pan ? (((x - e.x) * e.rx + (z - e.z) * e.rz) / d) * 0.8 : 1, 0.2); to('tg' + i, tap.g.gain, (i ? 0.22 : 0.4) * (1 - 0.6 * s.snow), 0.3); });
    }
    // ducking
    for (let i = ducks.length - 1; i >= 0; i--) if (A.t > ducks[i].until + ducks[i].release) ducks.splice(i, 1); to('dm', N.musicDuck.gain, A.paused ? 0 : ducked('music'), A.paused ? 0.12 : 0.025); to('db', A.bus.bed.gain, 2.1 * ducked('bed'), 0.03); to('dw', A.bus.world.gain, ducked('world'), 0.03);
  };
  return A;
}
