// The band. Plays the sheet music in tunes.js note by note from recorded instruments, and decides when to play what.
//
// A deck is one tune being played. Its clock runs at the speed of the world (A.bend), so slow motion drags the whole band down with it
// and lets it spring back, still on the grid.
import { TUNED } from '../recipes.js';
import { clamp } from '../dsp.js';
import * as T from './tunes.js';

/** How long a note is allowed to ring after its written length, in seconds. */
const RING = { banjo: 0.55, guitar: 1.7, mandolin: 0.3, chop: 0.2, strum: 0.8, bass: 0.07, pizz: 0.3, fiddle: 0.05, harmonica: 0.06, brass: 0.08, stab: 0.12, slide: 0.6, piano: 0.12, epiano: 0.3, box: 1.6, fretless: 0.06, jaw: 0.4, croon: 0.1 };
const LOOSE = { banjo: 0.0025, guitar: 0.007, mandolin: 0.003, chop: 0.003, strum: 0.004, fiddle: 0.006, harmonica: 0.01, piano: 0.005, epiano: 0.007, croon: 0.012, box: 0.006 };   // nobody plays exactly on the click
const PENTA = [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91];
const seasonOf = (G) => G.env?.season || 0;

export function createBand(G, A, bank, voices) {
  const map = {}; for (const [inst, d] of Object.entries(TUNED)) map[inst] = d.notes.map((m) => [m, `${inst}@${m}`]);
  const nearest = (inst, m) => { let best = null; for (const q of map[inst]) if (!best || Math.abs(q[0] - m) < Math.abs(best[0] - m)) best = q; return best; };
  const decks = new Set(); let main = null, state = 'none', key = 0, ctx = null;

  // ---------- one tune, playing ----------
  class Deck {
    constructor(tune, { level = 1, gain = 1, at = 0, from = 0, k = key, fade = 0, dest, steady = false, speed = 1 } = {}) {
      this.steady = steady; this.tune = tune; this.level = level; this.k = k; this.speed = speed; this.live = []; this.strips = []; this.over = false; this.step = 60 / tune.bpm / tune.steps; this.bend = steady ? 1 : A.bend; this.t0 = Math.max(ctx.currentTime + 0.012, at); this.s0 = from; this.next = from; this.count = 0; this.out = A.gain(fade ? 0 : gain); this.wet = A.gain(fade ? 0 : gain); this.gain = gain; this.out.connect(dest || A.bus.music); this.wet.connect(A.bus.musicWet); if (fade) this.fadeTo(gain, fade); decks.add(this); A.tune();
    }
    dur() { return this.step / (this.bend * this.speed); }
    time(s) { const odd = (s & 1) && this.tune.swing ? this.tune.swing : 0; return this.t0 + (s - this.s0 + odd) * this.dur(); }
    pos(t = ctx.currentTime) { return this.s0 + (t - this.t0) / this.dur(); }
    fadeTo(g, tau, t = ctx.currentTime) { for (const n of [this.out, this.wet]) n.gain.setTargetAtTime(g, t, tau); }
    /** Change speed from this instant on. Notes that were lined up but have not sounded yet are taken back and lined up again. */
    retime(bend, speed) { const t = ctx.currentTime, p = this.pos(t); this.recall(t + 0.003); this.t0 = t; this.s0 = p; this.bend = bend; this.speed = speed; for (const n of this.live) n.src.playbackRate.setTargetAtTime(n.rate * bend, t, 0.02); }
    /** Everybody to another key, whoever is holding a note included. */
    shift(k) { if (k === this.k) return; for (const n of this.live) n.rate *= 2 ** ((k - this.k) / 12); this.k = k; this.retime(this.bend, this.speed); }
    recall(t) { for (let i = this.live.length - 1; i >= 0; i--) { const n = this.live[i]; if (n.at <= t) continue; try { n.src.stop(); } catch { /* not started */ } n.env.disconnect(); this.live.splice(i, 1); if (n.step >= 0 && n.step < this.next) this.next = n.step; } }
    strip(i) { let s = this.strips[i]; if (!s) { const l = this.tune.layers[i]; s = this.strips[i] = { g: A.gain(0), pan: A.panner(l.pan || 0), wet: A.gain(l.wet ?? 0.12), on: false }; A.chain(s.g, s.pan, this.out); s.pan.connect(s.wet); s.wet.connect(this.wet); } return s; }
    schedule(until) {
      const { tune } = this, now = ctx.currentTime; if (this.time(this.next) < now - 0.05) this.next = Math.max(this.next, Math.ceil(this.pos(now)));   // the page stalled: rejoin, do not rush
      for (let i = 0; i < tune.layers.length; i++) { const l = tune.layers[i], on = this.level >= l.at; if (!on && !this.strips[i]?.on) continue; const s = this.strip(i); if (on !== s.on) { s.on = on; s.g.gain.setTargetAtTime(on ? l.g : 0, now, on ? 0.004 : 0.09); } }
      while (!this.over) {
        const t = this.time(this.next); if (t > until) break; const n = this.next, len = tune.len; if (tune.once && n >= len) { this.end(t); break; } const k = ((n % len) + len) % len, lap = Math.floor(n / len);
        for (let i = 0; i < tune.layers.length; i++) { const l = tune.layers[i]; if (this.level < l.at || (l.from && lap * len < l.from)) continue; const e = l.seq[k]; if (e) this.strike(l, this.strip(i), e, t, n); }
        this.next++;
      }
      for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].until < now) { this.live[i].env.disconnect(); this.live.splice(i, 1); } if (this.over && now > this.over && !this.live.length) this.close();
    }
    strike(l, strip, e, t, step) {
      if (l.drum) { const d = bank.def(l.drum), b = bank.get(l.drum, e.i); if (b) this.sound(b, strip.g, t, step, d.g * e.v ** 1.2, 1, b.duration, 0.03); return; }
      const d = TUNED[l.inst], sec = e.len * this.dur() + RING[l.inst], loose = LOOSE[l.inst] || 0; e.m.forEach((m, j) => { const q = nearest(l.inst, m + this.k), b = q && bank.get(q[1]); if (b) this.sound(b, strip.g, t + (loose ? Math.random() * loose * 2 : 0), step, (d.g * (0.9 + 0.2 * Math.random()) * e.v ** 1.2) / Math.sqrt(e.m.length), Math.pow(2, (m + this.k - q[0]) / 12), sec, l.inst === 'box' || l.inst === 'guitar' ? 0.25 : 0.035, e.slide === j); });
    }
    sound(buf, dest, t, step, g, rate, sec, rel, slide) {
      const src = ctx.createBufferSource(), env = A.gain(g); src.buffer = buf; const r = rate * this.bend; if (slide) { src.playbackRate.setValueAtTime(r * 0.944, t); src.playbackRate.setValueAtTime(r * 0.944, t + 0.03); src.playbackRate.linearRampToValueAtTime(r, t + 0.09); } else src.playbackRate.value = r;
      const end = Math.min(sec, buf.duration / r); if (end < buf.duration / r - 0.02) env.gain.setTargetAtTime(0, t + end, rel); src.connect(env); env.connect(dest); src.start(t); const until = t + end + rel * 5; src.stop(until); this.live.push({ src, env, at: this.time(step), step, rate, until: until + 0.05 });
    }
    /** Stop asking for new notes; close when the last one has rung out. */
    end(t = ctx.currentTime) { if (!this.over) this.over = t; if (main === this) main = null; }
    /** Leave, now or at a given moment: everything not yet played by then is dropped, the rest fades. */
    stop(fade = 0.1, at = ctx.currentTime) { this.recall(at - 0.004); this.fadeTo(0, fade, at); this.end(at + fade * 6); }
    /** When the next beat falls. */
    beat(ahead = 0.1) { return this.time(Math.ceil((this.pos() + ahead) / this.tune.steps) * this.tune.steps); }
    /** Someone let go of the record: pitch and level both fall over. */
    wilt(sec = 0.5) { this.recall(ctx.currentTime); const t = ctx.currentTime; for (const n of this.live) n.src.playbackRate.setTargetAtTime(n.rate * 0.45, t, sec * 0.45); this.fadeTo(0, sec * 0.5); this.end(t + sec * 3); }
    close() { for (const n of this.live) { try { n.src.stop(); } catch { /* done */ } n.env.disconnect(); } this.live.length = 0; this.out.disconnect(); this.wet.disconnect(); this.over = this.over || 1; decks.delete(this); if (main === this) main = null; }
    tick(rdt) { const b = this.steady ? 1 : A.bend; if (Math.abs(b - this.bend) > 0.003 || (b === 1 && this.bend !== 1)) this.retime(b, this.speed); this.schedule(ctx.currentTime + 0.11 + Math.min(0.12, rdt * 1.6)); }
  }

  // ---------- putting tunes on ----------
  const B = { get deck() { return main; }, get state() { return state; }, get name() { return main?.name || ''; }, decks };
  /** Replace what is playing. */
  const put = (name, tune, o = {}) => { if (main) main.stop(o.out ?? 0.12); const d = new Deck(tune, o); d.name = name; main = d; return d; };
  /** A short tune on top of whatever is on: in the band's key, in its time if that is anywhere near, and from its next beat. */
  const jingle = (name, { gain = 1, at = 0, stop, steady } = {}) => {
    const t = T.STINGS[name], lead = main && !main.over ? main : null, ratio = lead ? (lead.tune.bpm * lead.speed) / t.bpm : 1; if (!t.over && lead && stop !== false) A.duck('music', 0.45, (t.len * 15) / t.bpm, 0.5);
    const d = new Deck(t, { gain, at: at || (lead && !t.over ? lead.beat(0.03) : 0), k: lead ? lead.k : t.k ? key : 0, dest: t.over || stop !== false ? A.bus.stings : undefined, steady }); if (ratio > 0.74 && ratio < 1.35) d.speed = ratio; d.name = 'sting:' + name; return d;
  };
  /** Good and bad news, by importance. One piece of it at a time: the biggest first, the rest in line behind it for as long as it is still news. */
  const NEWS = { perfect: 6, avenged: 6, born: 6, fanfare: 5, whoops: 5, clear: 4, territory: 4, boss: 4, record: 3, join: 3, backup: 3, goosed: 3, lost: 3, level: 2, objective: 2, dusk: 1 }, line = []; let news = null;
  const rest = () => (news ? news.time(news.tune.len) - ctx.currentTime : 0);   // how long the current piece still has to go
  function deliver() {
    if (B.mum) { for (const q of line) q.t = A.t; return; }      // somebody is finishing his sentence. It will still be news afterwards
    for (let i = line.length - 1; i >= 0; i--) if (A.t - line[i].t > 5) line.splice(i, 1); if (!line.length) return; let best = line[0]; for (const q of line) if (NEWS[q.name] > NEWS[best.name]) best = q;
    let left = rest(); if (left > 0.12) { if (NEWS[best.name] <= NEWS[news.name.slice(6)] || news.pos() > 3) return; news.stop(0.05); left = 0; }
    line.splice(line.indexOf(best), 1); scrap?.stop(0.25); scrap = null; calm = Math.max(calm, 9); news = jingle(best.name, { ...best.o, at: left > 0.012 ? ctx.currentTime + left : 0 });
  }
  /** Is this piece of news being played, or about to be? */
  B.telling = (name) => line.some((q) => q.name === name) || (rest() > 0 && news.name === 'sting:' + name);
  B.sting = (name, o = {}) => { if (!ctx || A.asleep || !T.STINGS[name]) return null; if (!NEWS[name]) return jingle(name, o); if (!B.telling(name)) line.push({ name, o, t: A.t }); return null; };
  /** One note right now, outside any tune. */
  B.note = (inst, m, { gain = 0.7, delay = 0, bus = 'stings', wet = 0, sec = 0 } = {}) => { if (!ctx || A.asleep) return; const q = nearest(inst, m), b = bank.get(q[1]); if (!b) return; voices.play(null, { buffer: b, gain: gain * TUNED[inst].g, pitch: Math.pow(2, (m - q[0]) / 12), bus, pr: 4, delay, sec, bend: false, wet }); };

  // ---------- the charge ----------
  let hot = 0, flying = 0, starts = 0, forced = 0, lastEnd = -99, calm = 12, scrap = null, hitAny = false, climb = 0, climbT = -9, tip = 0, medals = 0, ends = 0, lullT = 0, shot = -99, ally = 0;   // hot = seconds the breakdown still has a reason to play
  const heat = () => G.hud.alert || 0, combo = () => G.hud.combo || 0, busy = () => !G.director?.hold && (A.t - shot < 3.5 || !!G.hud.threats?.some((q) => q.aiming || (q.detect > 0.7 && q.dist < 120)));   // somebody is still after you
  const levelNow = () => clamp(1 + (flying > 0 ? 0.6 : 0) + Math.min(2.2, Math.max(0, combo() - 1) * 1.1) + (heat() >= 3 ? 0.7 : heat() >= 2 ? 0.4 : 0), 1, 4.2);
  /** Every day the band tunes to another key. */
  const home = () => [0, 2, -1, 3, 1][((G.run?.year || 0) * 4 + seasonOf(G)) % 5];
  const charging = () => main?.name === 'breakdown', zest = () => clamp(G.player?.mods?.chargeSpeed || 1, 1, 1.2);      // a faster moose needs a faster band
  B.charge = (power = 1) => {
    if (!ctx || state !== 'ambient' || G.hud.fight || G.hud.court) return; hitAny = false; hot = Math.max(hot, 3 + power); if (charging()) { main.level = Math.min(4.2, main.level + 0.35); return; }
    scrap?.stop(0.06); const from = [0, 128, 64, 0, 192, 32][starts++ % 6]; key = home(); put('breakdown', T.breakdown, { from, level: 1, out: 0.02, speed: zest() });
  };
  B.shot = () => { shot = A.t; };
  /** Somebody has shot at the pair of you. The war drums stop, and it turns out you both know the same tune. */
  B.truce = () => { if (!ctx || state !== 'ambient') return; hot = 6; key = home(); put('breakdown', T.breakdown, { from: 64, level: 2.4, out: 0.05 }); ally = 9; };
  /** A man alone in his living room, humming. He has had that tune in his head since it happened. */
  B.hum = () => { [[62, 0, 0.55], [59, 0.62, 0.16], [57, 0.8, 0.22], [59, 1.05, 0.36], [55, 1.45, 0.75], [62, 2.35, 0.55], [59, 2.97, 0.16], [57, 3.15, 0.36], [55, 3.55, 1.1]].forEach(([m, delay, sec]) => B.note('croon', m, { gain: 0.26, delay, sec, bus: 'room' })); };
  B.launch = (rec) => { if (!ctx) return; const power = rec?.power || 0.6; if (!charging()) B.charge(power); flying++; hitAny = true; hot = Math.max(hot, 4.5); if (charging()) { main.level = Math.max(main.level, 2); if (rec?.perfect) lift(2); } };
  /** Everybody up a tone. */
  function lift(n) { key = clamp(key + n, -1, 6); if (charging()) { main.recall(ctx.currentTime + 0.02); main.k = key; } }
  B.combo = (n) => { if (n === 3 || n === 5 || n === 7) lift(n === 7 ? 1 : 2); };
  /** He is down. If that was the last of it, so are we: one chord with the thud, and silence for the groan. */
  B.landed = () => { flying = Math.max(0, flying - 1); if (!charging() || forced > 0) return; if (flying === 0 && !busy() && !G.player.charging) finish('button', 0.02); else hot = Math.max(hot, 1.6); };
  /** Four ways to end a tune, never the same one twice running. */
  const ending = () => ['grun', 'tag', 'shave', 'stroll'][(ends = (ends + 1 + Math.floor(Math.random() * 3)) % 4)];
  function finish(how, fade = 0.04, at) { main?.stop(fade, at); lastEnd = A.t; hot = 0; calm = 14 + 10 * Math.random(); B.sting(how, { stop: false, at }); }
  B.missed = () => { if (charging() && !hitAny && !flying && !busy() && forced <= 0) { main.wilt(0.35); hot = 0; calm = 12; B.sting('sad', { at: ctx.currentTime + 0.35, stop: false }); } };
  B.bonk = () => { if (charging()) { main.wilt(0.45); hot = 0; } B.sting('sprung', { stop: false }); };
  /** The title card: the whole band, two bars, and out. */
  B.slam = () => { if (!ctx) return; key = 0; put('breakdown', T.breakdown, { level: 3.2, out: 0.01, k: 0, gain: 1.05 }); forced = 3.0; hot = 3.0; };
  /** Next step of the tiptoe tune; the caller's hooves keep time. */
  B.tiptoe = () => { if (state !== 'ambient' || main) return; B.note('pizz', T.TIPTOE[tip++ % T.TIPTOE.length], { gain: 0.55 }); calm = Math.max(calm, 6); };
  /** Points: up the ladder while they keep coming. */
  B.points = () => { if (!ctx || B.mum) return; climb = A.t - climbT < 2.2 ? Math.min(climb + 1, PENTA.length - 1) : 0; climbT = A.t; B.note('box', PENTA[climb] + key, { gain: 0.32 }); };
  /** Another trophy: three notes, never the same three twice running. */
  B.medal = () => !B.mum && [[74, 79, 83], [71, 79, 78], [76, 74, 79], [79, 74, 86]][medals++ % 4].forEach((m, i) => B.note('box', m + key, { gain: 0.5, delay: 0.13 * i, wet: 0.4 }));
  /** She has looked at you. */
  B.smitten = () => { B.note('box', 79, { gain: 0.3, wet: 0.6 }); B.note('box', 83, { gain: 0.3, delay: 0.19, wet: 0.6 }); };
  /** Crossing a border: two low notes, friendly if it is yours. */
  B.border = (own) => { if (state === 'ambient' && !main) { B.note('guitar', own ? 43 : 40, { gain: 0.2, wet: 0.5 }); B.note('guitar', own ? 47 : 46, { gain: 0.16, delay: 0.22, wet: 0.5 }); } };
  /** Another fact about somebody, by nose. */
  B.whiff = (n, last) => B.note('pizz', [55, 58, 59, 62, 65, 67][Math.min(n, 5)] + (last ? 12 : 0), { gain: 0.5, wet: 0.3 });
  B.beat = (hit, quality, streak) => { if (hit) { const m = PENTA[Math.min(streak + 1, 9)]; B.note('box', m, { gain: 0.95, wet: 0.4 }); if (quality === 'perfect') B.note('box', m + (m % 12 === 7 || m % 12 === 2 ? 4 : 3), { gain: 0.6, delay: 0.06, wet: 0.4 }); } else { B.note('stab', 46, { gain: 0.35 }); B.note('stab', 47, { gain: 0.3 }); } };

  // ---------- the film to send ----------
  let film = false;
  /** The run-up belongs to hooves and breath, and the first blow falls in silence. The band comes in on the second one, stops dead when he lands, and has nothing to add. */
  B.film = (phase, full) => {
    if (!ctx || (phase === 'end' && !film)) return; if (!film) { key = 0; line.length = 0; news?.stop(0.05); news = null; scrap?.stop(0.05); scrap = null; } film = phase !== 'end';
    if (phase === 'hit') { put('film', T.breakdown, { level: full ? 4.2 : 3.4, out: 0.01, steady: true }); return; } main?.stop(phase === 'land' ? 0.02 : 0.15); if (phase === 'land') jingle('button', { stop: false, steady: true });
  };

  // ---------- states ----------
  B.music = (s) => { if (s === state) return; const was = state; state = s; if (!ctx) return; line.length = 0; news = null; if (s === 'silence') { for (const d of [...decks]) d.wilt(0.7); main = null; hot = forced = 0; return; } if (s !== 'ambient' || was !== 'ambient') { scrap?.stop(0.3); scrap = null; main?.stop(was === 'title' ? 0.5 : 0.25); main = null; hot = forced = flying = 0; key = 0; calm = s === 'ambient' ? 20 : 0; } };
  const LONG = { title: ['title', 1.28], paper: ['paper', 0.72], mounted: ['mounted', 0.9] };
  /** Pick up again from nothing, for example when the sound has only just been allowed. */
  B.start = () => { ctx = A.ctx; decks.clear(); main = null; film = false; hot = flying = forced = 0; line.length = 0; news = null; };

  /** A bull fight. bouts.js keeps the score; nothing in it means that nobody plays, and that it is meant. */
  function duel() {
    const s = B.score?.(main), on = main?.name === 'fight'; if (!s) { if (on) main.stop(0.04); return; }
    if (!on || main.tune !== s.tune || s.anew) put('fight', s.tune, { level: s.level, from: s.from || 0, k: s.k || 0, speed: s.speed || 1, gain: s.gain, out: 0.05 });
    if (Math.abs(s.gain - main.gain) > 0.02) main.fadeTo((main.gain = s.gain), 0.05); main.level = s.level; main.shift(s.k || 0); if (s.speed && Math.abs(s.speed / main.speed - 1) > 0.03) main.retime(main.bend, s.speed);
  }
  function dance(c) {
    if (c.phase !== 'intro' && c.phase !== 'dance') return; if (main?.name !== 'court') put('court', T.court, { from: Math.floor(((c.time || 0) * c.bpm * 4) / 60), out: 0.3 });
    // her clock is the game's; stay on it, and early by as long as the sound takes to reach the loudspeaker
    const want = (((c.time || 0) + Math.min(0.25, ctx.outputLatency || 0)) * (c.bpm || 84) * 4) / 60, d = main, off = want - d.pos(); if (Math.abs(off) > 0.2) { d.recall(ctx.currentTime + 0.003); d.t0 = ctx.currentTime; d.s0 = want; if (Math.abs(off) > 2) d.next = Math.ceil(want); }
  }
  /** She has answered. The yes waits for the next beat, the no does not. */
  B.answer = (yes) => { const d = main?.name === 'court' ? main : null; if (yes && d) { const n = Math.ceil(d.pos() / 4 + 0.15) * 4, at = d.time(n); d.recall(at - 0.004); d.end(at + 0.05); B.sting('yes', { at, stop: false }); } else { d?.wilt(0.4); B.sting(yes ? 'yes' : 'no', { at: ctx ? ctx.currentTime + (yes ? 0 : 0.25) : 0, stop: false }); } calm = 25; };

  B.update = (rdt) => {
    if (!ctx || A.asleep) return; const play = G.state === 'play', h = G.hud, sim = play ? rdt : 0;
    if (film) { /* the projectionist says what to play */ } else if (LONG[state]) { const [n, g] = LONG[state]; if (main?.name !== n) put(n, T[n], { gain: g, fade: n === 'paper' ? 0 : 0.6, at: ctx.currentTime + (n === 'mounted' ? 1.4 : 0.15) }); }
    else if (state === 'ambient' && play) {
      hot -= sim; if (forced > 0) { forced -= rdt; if (forced <= 0) { flying = 0; finish('button', 0.03, main?.beat(0)); } }
      ally -= sim; if (h.fight && ally <= 0) duel(); else if (h.court) dance(h.court); else {
        if (main && (main.name === 'fight' || main.name === 'stare' || main.name === 'court')) main.stop(0.2);   // nobody told it to
        if (charging()) { if (forced <= 0) { const want = levelNow(); main.level += clamp(want - main.level, -rdt * 0.5, rdt * 3); if (hot <= 0 && !G.player.charging) { flying = 0; if (busy() || combo() > 1) { put('vamp', T.vamp, { level: 1, gain: 0.8, out: 0.25, from: 64 * (starts & 1), at: main.beat(), speed: main.speed }); lullT = 0; } else finish(ending(), 0.03, main.beat()); } } }
        else if (main?.name === 'vamp') { lullT = busy() ? 0 : lullT + sim; main.level = heat() >= 2 ? 1 : 0.5; if (lullT > 5) { main.stop(0.12, main.time(Math.ceil(main.pos() / 16) * 16)); calm = 18; } }
        else if (!main && busy() && A.t - lastEnd > 6) { key = home(); put('vamp', T.vamp, { level: 0.5, gain: 0.7, fade: 0.8, from: 64 * (starts & 1), speed: zest() }); lullT = 0; }
        else if (!main && !busy() && (calm -= sim) <= 0) { calm = 24 + 22 * Math.random(); const night = G.env.night > 0.6; if (!night || Math.random() < 0.4) { const list = T.SCRAPS[seasonOf(G)], [inst, text, bpm] = list[Math.floor(Math.random() * list.length)]; scrap = new Deck(scrapTune(text, inst, bpm), { gain: 0.62, k: 0 }); scrap.name = 'scrap'; } }
      }
    }
    if (main?.want) { const s = main.speed + clamp(main.want - main.speed, -rdt * 0.2, rdt * 0.2); if (Math.abs(s - main.speed) > 0.002) main.retime(main.bend, s); }
    deliver(); if (decks.size) A.tune(); for (const d of [...decks]) d.tick(rdt);
    // night strings: always there after dark, closer when something is out there
    const wolves = play && G.actors?.some((a) => (a.kind === 'wolf' || a.kind === 'bear') && a.alive && !a.removed && Math.hypot(a.pos.x - A.ear.x, a.pos.z - A.ear.z) < 55), dark = play && state === 'ambient' && !h.court && !h.fight && !charging() ? (G.env.night || 0) : 0, d = Math.max(dark * 0.38, wolves && !charging() ? 1 : 0);
    voices.bed('drone@31', d * 0.8, { bus: 'music', tau: 1.6 }); voices.bed('drone@38', wolves ? 0.5 : 0, { bus: 'music', tau: 2, pan: 0.3 }); voices.bed('thin@86', wolves ? 0.7 : dark * 0.07, { bus: 'music', tau: 2.5, pan: -0.35 });
  };
  const scraps = new Map(); const scrapTune = (text, inst, bpm) => { let t = scraps.get(text); if (!t) { const seq = T.notes(text); scraps.set(text, (t = { bpm, steps: 2, once: true, len: seq.length, layers: [{ inst, at: 0, g: 1, pan: Math.random() * 0.6 - 0.3, wet: 0.8, seq }] })); } return t; };

  /** What each state needs cooked before it can sound right. */
  B.needs = { breakdown: ['banjo', 'bass', 'chop', 'strum', 'fiddle', 'mandolin'], title: ['guitar', 'harmonica'], paper: ['piano'], mounted: ['harmonica', 'guitar'], fight: ['stab', 'brass', 'jaw', 'fiddle'], court: ['epiano', 'fretless', 'croon', 'box', 'fiddle'] };
  B.names = (insts) => insts.flatMap((i) => (map[i] ? map[i].map((q) => q[1]) : [i]));
  return B;
}
