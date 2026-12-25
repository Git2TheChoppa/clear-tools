// G is the one shared context object. Every module receives it and hangs its public API on it.
// See README.md for the map of the code.
import * as THREE from 'three';
import { Emitter } from './events.js';
import { RNG } from './math.js';

export const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new Float32Array([a, b, c, d]) });

const told = new Set();

export const G = {
  THREE, params, dev: params.has('dev'),
  state: 'boot',               // boot | title | play | modal | mounted
  time: 0, real: 0, dt: 0, rdt: 0, frame: 0,
  timeScale: 1,                // eased by G.slowmo()
  events: new Emitter(),
  rng: new RNG(params.get('seed') || (Date.now() & 0xffffff)),
  actors: [],                  // every living thing except the player
  failed: [],                  // module names that fell back to a stub
  errors: {},                  // how often each part of the game has thrown since the start

  // Global shader uniforms. All are vec4 backed by Float32Array, so three clones them BY REFERENCE into every
  // built-in material (see render/globals.js). In GLSL just declare e.g. `uniform vec4 uWind;`
  u: {
    uClock: v4(),              // x sim time, y real time, z night 0..1, w sniff 0..1
    uWind: v4(0.8, 0.6, 0.3),  // x,z unit direction the wind blows TOWARD, z strength 0..1, w gust 0..1
    uSunDir: v4(0.5, 0.5, 0.5, 1),  // xyz toward the dominant light (sun, or moon at night), w = visible sun disc 0..1
    uSunCol: v4(1, 1, 1, 3),   // rgb linear colour, w intensity
    uSkyAmb: v4(0.4, 0.5, 0.6, 1), uGndAmb: v4(0.2, 0.18, 0.12, 1),
    uFogCol: v4(0.6, 0.65, 0.7, 0.004),  // rgb, w density
    uFogSun: v4(1, 0.8, 0.55, 8),        // rgb of in-scatter toward the sun, w exponent
    uFogH: v4(0.06, 0, 1, 0),            // x height falloff, y base height, z max opacity, w ground-mist amount
    uWeather: v4(),            // x snow cover, y wetness, z rain, w snowfall
    uSeason: v4(1, 0, 0, 0),   // blend weights autumn, winter, spring, summer
    uPlayerP: v4(),            // xyz player ground position, w speed
    uLampP: v4(), uLampD: v4(0, 0, -1, 0.9), uLampQ: v4(), uLampE: v4(0, 0, -1, 0.9), // two headlamps (render/lamps.js): xyz position, w power | xyz direction, w cosine of the cone
  },

  // Plain-data HUD model. Game code writes it every frame, ui/ only reads it. Shape at the top of js/game/hud.js
  hud: {},

  addActor(a) { this.actors.push(a); return a; },
  removeActor(a) { const i = this.actors.indexOf(a); if (i >= 0) this.actors.splice(i, 1); a.removed = true; a.dispose?.(); },
  near(x, z, r, filter) { const out = []; for (const a of this.actors) { const d = Math.hypot(a.pos.x - x, a.pos.z - z); if (d <= r && (!filter || filter(a))) out.push(a); } return out; },

  /** Something threw. The game goes on without it. Each message is printed once and counted after that: sixty a second would bury everything else. */
  fault(part, e) { this.errors[part] = (this.errors[part] || 0) + 1; const s = `[${part}] ${e?.message || e}`; if (told.has(s) || told.size > 60) return; told.add(s); console.error(`[${part}]`, e); },

  /** Slow motion: drop to `scale` for `hold` real seconds, then ease back over `ease` real seconds. */
  slowmo(scale = 0.25, hold = 0.35, ease = 0.6) { const s = this._slow; if (s && s.t < s.hold && s.scale < scale) return; this._slow = { scale, hold, ease, t: 0 }; },
  /** Time held back by a state instead of a clock: ask again in every step for as long as it should last. It picks up speed by itself once nobody asks. */
  tempo(scale) { this._tempo = Math.min(this._tempo ?? 1, scale); },
  /** Freeze the simulation for a few real milliseconds. Sells impacts. */
  hitstop(ms = 70) { this._stop = Math.max(this._stop || 0, ms / 1000); },
  shake(amount = 0.5, dur = 0.4) { this.player?.addShake?.(amount, dur); },
  say(who, text, opts = {}) { this.events.emit('say', { who, text, ...opts }); },
  narrate(text, opts = {}) { this.events.emit('narrate', { text, ...opts }); },
  toast(text, opts = {}) { this.events.emit('toast', { text, ...opts }); },
};
G.events.fault = (type, e) => G.fault('event ' + type, e);
export { THREE };
