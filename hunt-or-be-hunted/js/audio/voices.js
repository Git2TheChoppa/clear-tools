// A few dozen mouths for the whole valley. Each one is a fixed little chain (level, air, direction, sends) that is lent to whatever
// needs to be heard most; when all are busy the least important sound gives up its place.
import { clamp } from './dsp.js';

const NONE = {};
/** What play() hands back. Goes quietly dead when the sound ends or its voice is taken. */
class Handle { constructor(v) { this.v = v; this.n = v.n; } get on() { return this.v.on && this.v.n === this.n; } stop(fade = 0.05) { if (this.on) this.v.pool.release(this.v, fade); } set(o) { if (this.on) Object.assign(this.v, o); return this; } }

export function createVoices(G, A, bank, size = 24) {
  const pool = [], beds = new Map(), late = [], V = { pool, beds, dropped: 0, get busy() { let n = 0; for (const v of pool) if (v.on) n++; return n; } }; let ctx = null;

  V.build = () => {
    ctx = A.ctx; pool.length = 0; beds.clear(); late.length = 0;
    // the two envelopes take turns, so a voice can let go of one sound while it starts the next
    for (let i = 0; i < size; i++) { const v = { pool: V, on: false, n: 0, g: A.gain(0), lp: A.filter('lowpass', 20000), pan: A.panner(0), wet: A.gain(0), echo: A.gain(0), src: null, envs: [A.gain(0), A.gain(0)], env: null, old: null, turn: 0, name: '', bus: null, freeAt: 0, x: 0, y: 0, z: 0 }; A.chain(v.g, v.lp, v.pan); v.lp.connect(v.wet); v.lp.connect(v.echo); pool.push(v); }
  };
  /** Plug a voice in, and only the parts it needs. An idle one is unplugged after a second, because even silence costs something to mix. */
  const plug = (v, bus) => { if (v.bus !== bus) { if (v.bus) v.pan.disconnect(); v.pan.connect(bus); v.bus = bus; } for (const k of ['wet', 'echo']) if (v[k + 'K'] > 0 && !v[k].on) { v[k].on = true; v[k].connect(A.bus[k]); } };
  const unplug = (v) => { v.bus = v.old = null; for (const n of [v.pan, v.wet, v.echo, ...v.envs]) { n.on = false; n.disconnect(); } };
  V.release = (v, fade = 0.03) => { if (!v.on) return; v.on = false; v.track = null; const t = ctx.currentTime; try { v.env.gain.cancelScheduledValues(t); v.env.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade * 2 + 0.02); } catch { /* it had already ended */ } v.freeAt = t + fade * 1.6; };

  /** Is there a building, a truck, a boulder or a hill between the ear and a point d metres away? */
  const slim = (it) => it.kind === 'tree' || it.kind === 'log' || (it.hx === undefined ? it.r : Math.max(it.hx, it.hz)) < 1.4;
  function walled(x, y, z, d) {
    if (d < 8 || d > 300) return 0; const e = A.ear, dx = (x - e.x) / d, dy = (Math.max(y, G.terrain.heightAt(x, z) + 1.5) - e.y) / d, dz = (z - e.z) / d;
    return G.terrain.raycast(e.x, e.y, e.z, dx, dy, dz, d - 3) >= 0 || G.colliders.raycast(e.x, e.y, e.z, dx, dy, dz, Math.min(d - 3.5, 120), { skip: slim }) ? 1 : 0;
  }
  /** Direction, distance and air for one voice. */
  function place(v, rdt, first) {
    const t = Math.max(ctx.currentTime, first ? v.start : 0), e = A.ear; let att = 1, pan = v.panTo, cut = v.cut, dop = 1;
    if (!v.flat) {
      const p = v.track; if (p) { v.x = p.x; v.y = (p.y || 0) + v.up; v.z = p.z; } const dx = v.x - e.x, dy = v.y - e.y, dz = v.z - e.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.01, side = (dx * e.rx + dy * e.ry + dz * e.rz) / d, front = (dx * e.fx + dy * e.fy + dz * e.fz) / d;
      att = v.ref / Math.max(v.ref, d); pan = side * 0.9 * clamp((d - 0.5) / 3); const s = A.space; cut = Math.min(cut, 20000 / (1 + Math.pow(d / 75, 1.35) * (1 + 0.7 * s.fog + 0.6 * s.forest))) * (front < 0 ? 1 + 0.42 * front : 1);
      if (!v.open) { if (first) v.hid = v.hide = walled(v.x, v.y, v.z, d); else if (t > v.look) { v.look = t + 0.3; v.hide = walled(v.x, v.y, v.z, d); } v.hid += (v.hide - v.hid) * Math.min(1, rdt * 8); att *= 1 - 0.4 * v.hid; cut = Math.min(cut, 20000 * Math.pow(0.055, v.hid)); }
      if (!first && rdt > 0) { const vr = (d - v.d) / rdt; if (Math.abs(vr) < 70) v.vr += (vr - v.vr) * Math.min(1, rdt * 14); dop = clamp(343 / (343 + v.vr * v.doppler), 0.55, 1.6); } v.d = d;
    }
    const g = v.level * att * v.fade, rate = v.pitch * dop * (v.bend ? A.bend : 1), wet = v.flat ? v.wetK * 0.6 : v.wetK * Math.min(4, Math.pow(1 / att, 0.4)), echo = v.echoK; v.now = g;
    if (first) { const early = Math.max(ctx.currentTime, t - 0.004); v.g.gain.cancelScheduledValues(0); v.g.gain.setValueAtTime(g, t); v.lp.frequency.cancelScheduledValues(0); v.lp.frequency.setValueAtTime(cut, early); if (v.pan.pan) { v.pan.pan.cancelScheduledValues(0); v.pan.pan.setValueAtTime(pan, early); } if (v.wet.on) v.wet.gain.setValueAtTime(wet, t); if (v.echo.on) v.echo.gain.setValueAtTime(echo, t); v.src.playbackRate.setValueAtTime(rate, t); v._g = g; v._p = pan; v._c = cut; v._r = rate; return; }
    if (Math.abs(g - v._g) > v._g * 0.03 + 2e-4) { v._g = g; v.g.gain.setTargetAtTime(g, t, 0.02); } if (Math.abs(pan - v._p) > 0.025) { v._p = pan; v.pan.pan?.setTargetAtTime(pan, t, 0.025); } if (Math.abs(cut - v._c) > v._c * 0.08) { v._c = cut; v.lp.frequency.setTargetAtTime(cut, t, 0.04); } if (Math.abs(rate - v._r) > 0.002) { v._r = rate; v.src.playbackRate.setTargetAtTime(rate, t, 0.012); }
  }

  /**
   * Play a sound. name from the recipe table, or pass {buffer}.
   *   x, y, z   where (leave out, or flat: true, for "in my own head"; pan -1..1 then works)
   *   track     something with x, y, z that moves (up = metres above it), doppler = how much to exaggerate its speed
   *   gain, pitch, delay (s), take, pr, ref, wet, echo, bus, lp (Hz), fade (s of fade-in), loop, bend: false = deaf to slow motion
   *   sec = let go of the note after so many seconds; lag = 1 if sound takes its real time to get here, more if something else gets here first
   */
  V.play = (name, o = NONE) => {
    if (!ctx || A.asleep) return null; const d = name ? bank.def(name) : NONE; if (!d) return null; const buf = o.buffer || bank.get(name, o.take); if (!buf) { if (late.length < 10 && !o.loop) late.push({ name, o: { ...o }, until: ctx.currentTime + (d.late ? 0.5 : 0.18) }); return null; }
    const flat = o.flat || (o.x === undefined && !o.track), ref = o.ref ?? d.ref ?? 8, level = (o.gain ?? 1) * (d.g ?? 1), p = o.track || o; let dist = 0; if (!flat) dist = Math.hypot(p.x - A.ear.x, (p.y ?? 0) + (o.up || 0) - A.ear.y, p.z - A.ear.z); const loud = level * (flat ? 1 : ref / Math.max(ref, dist)); if (!(loud > 0.003)) return null;
    // a voice: a free one, else the one that would be missed least
    const pr = (o.pr ?? d.pr ?? 5) + clamp(Math.log2(loud + 0.01) * 0.5 + 1, -3, 1), t0 = ctx.currentTime; let v = null, worst = 1e9, same = 0; for (const c of pool) { if (c.on && c.name === name && name && t0 - c.start < 0.03 && c.start - t0 < 0.03) same++; if (!c.on) { if (!v || v.on || c.freeAt < v.freeAt) v = c; } else if (!v || v.on) { const s = c.pr + (c.loop ? 1 : 0) - (t0 - c.start) * 0.8; if (s < worst) { worst = s; v = c; } } } if (same > 1) return null;
    if (v.on) { if (worst > pr) { V.dropped++; return null; } V.release(v, 0.012); v.on = false; }
    v.n++; v.on = true; v.name = name; v.pr = pr; v.flat = flat; v.panTo = o.pan || 0; v.ref = ref; v.level = level; v.fade = 1; v.pitch = (o.pitch ?? 1) * (d.jit ? 1 + (Math.random() * 2 - 1) * d.jit : 1); v.bend = o.bend !== false; v.doppler = o.doppler ?? 1; v.vr = 0; v.wetK = o.wet ?? d.wet ?? 0; v.echoK = o.echo ?? d.echo ?? 0; v.cut = o.lp || 20000; v.track = o.track || null; v.up = o.up || 0; if (!flat && !o.track) { v.x = o.x; v.y = (o.y ?? A.ear.y - 1.4) + v.up; v.z = o.z; }
    v.open = o.bus === 'bed'; v.look = t0 + 0.3; v.start = t0 + (o.delay || 0) + (o.lag && dist > 30 ? (dist / 343) * o.lag : 0); v.loop = !!(o.loop || (o.hold !== false && buf.hold)); const src = ctx.createBufferSource(), env = v.envs[(v.turn ^= 1)]; src.buffer = buf; env.gain.cancelScheduledValues(0); env.gain.setValueAtTime(o.fade ? 0 : 1, t0); if (v.loop) { src.loop = true; if (buf.hold) { src.loopStart = buf.hold[0]; src.loopEnd = buf.hold[1]; } } src.connect(env); env.connect(v.g); v.old = v.env !== env ? v.env : null; v.oldT = Math.max(t0, v.freeAt) + 0.2; v.src = src; v.env = env; const bus = o.bus || d.bus || 'world'; if (bus === 'music' || bus === 'stings') A.tune(); plug(v, A.bus[bus]);
    v.left = buf.duration / Math.max(0.2, v.pitch) + (v.start - t0) + 0.05; place(v, 0, true); if (o.fade) { env.gain.setValueAtTime(0, v.start); env.gain.linearRampToValueAtTime(1, v.start + o.fade); } src.start(v.start, o.from || 0); if (o.sec) { env.gain.setTargetAtTime(0, v.start + o.sec, 0.05); src.stop(v.start + o.sec + 0.35); v.left = Math.min(v.left, v.start - t0 + o.sec + 0.4); } return new Handle(v);
  };

  // ---------- beds: long loops with a chain of their own ----------
  /** Set the level of a loop; it starts itself when it is first needed and goes away when it has been silent for a while. */
  V.bed = (name, level, { pitch = 1, lp = 20000, pan = 0, bus = 'bed', tau = 0.5 } = NONE) => {
    if (!ctx) return; if (bus === 'music' && level >= 0.004) A.tune(); const id = bus === 'bed' ? name : bus + ' ' + name; let b = beds.get(id); if (!b) { if (level < 0.004) return; const buf = bank.get(name); if (!buf) return; const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; b = { src, g: A.gain(0), lp: A.filter('lowpass', lp), pan: A.panner(pan), k: bank.def(name).g, quiet: 0, _g: 0, _r: 1, _l: lp, _p: pan }; A.chain(src, b.g, b.lp, b.pan, A.bus[bus]); src.start(ctx.currentTime, Math.random() * buf.duration); beds.set(id, b); }
    const t = ctx.currentTime, g = level * b.k, r = pitch * (bus === 'room' ? 1 : A.bend); b.quiet = level < 0.004 ? b.quiet : t; b.live = t;
    if (Math.abs(g - b._g) > b._g * 0.02 + 5e-5) { b._g = g; b.g.gain.setTargetAtTime(g, t, tau); } if (Math.abs(r - b._r) > 0.003) { b._r = r; b.src.playbackRate.setTargetAtTime(r, t, 0.02); } if (Math.abs(lp - b._l) > b._l * 0.04) { b._l = lp; b.lp.frequency.setTargetAtTime(lp, t, 0.15); } if (Math.abs(pan - b._p) > 0.03) { b._p = pan; b.pan.pan?.setTargetAtTime(pan, t, 0.12); }
  };

  V.update = (rdt) => {
    if (!ctx) return; const t = ctx.currentTime; for (let i = late.length - 1; i >= 0; i--) { const q = late[i]; if (t > q.until) late.splice(i, 1); else if (bank.ready(q.name, q.o.take)) { late.splice(i, 1); V.play(q.name, q.o); } }
    for (const v of pool) { if (v.old && t > v.oldT) { v.old.disconnect(); v.old = null; } if (!v.on) { if (v.bus && t > v.freeAt + 1) unplug(v); continue; } if (!v.loop && t >= v.start) { v.left -= rdt * (v._r / Math.max(0.2, v.pitch)); } else if (!v.loop) v.left -= rdt; if (v.left <= 0) { v.on = false; v.track = null; v.freeAt = t; continue; } place(v, rdt, false); }
    for (const [id, b] of beds) { if (b.live < t - 0.4 && b._g > 0) { b._g = 0; b.g.gain.setTargetAtTime(0, t, 0.4); } if (t - b.quiet > 6) { try { b.src.stop(); } catch { /* fine */ } b.pan.disconnect(); beds.delete(id); } }
  };
  /** Everything stops. Beds fade, one-shots are cut short. */
  V.clear = (fade = 0.15) => { for (const v of pool) if (v.on) V.release(v, fade); late.length = 0; };
  return V;
}
