// Everybody who opens their mouth. Text comes from the game ('say' events); here it becomes a voice, somewhere, belonging to someone.
import { styleOf, person } from './speech.js';
import { HUNTERS, isShe } from '../content/hunters.js';

/** Manner of speaking (the kind of a 'say' event) -> how it is performed. ref = metres it carries at full level. */
const MANNER = {
  talk: { style: 'talk', g: 0.7, ref: 8 }, shout: { style: 'shout', g: 0.66, ref: 13 }, mumble: { style: 'mumble', g: 0.65, ref: 6 }, whisper: { style: 'whisper', g: 0.4, ref: 6 }, groan: { style: 'groan', g: 0.7, ref: 8 },
  falsetto: { style: 'falsetto', g: 0.6, ref: 15 }, megaphone: { style: 'shout', g: 0.6, ref: 24, fx: 'horn' }, moose: { style: 'mumble', g: 0.7, ref: 8 },
};
/** Stage directions and things that are not words. */
const NOISE = [[/hic/i, 'hic'], [/whistl/i, 'whistle'], [/cough|clears? /i, 'cough'], [/sneez/i, 'sneeze'], [/snor|^zzz/i, 'snore'], [/sigh|groan/i, 'groan'], [/snif/i, 'sniff'], [/wet noises/i, 'gurgle'], [/static|crackle|kssh/i, 'static']];
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 9973) + 1; };

export function createTalk(G, A, bank, V) {
  const speaking = new Map(), flights = new Map(), cries = new Map(), later = [], who$ = new WeakMap(); const T = {};

  /** The voice of an actor, as plain data the worker understands. */
  function voiceOf(who) {
    let v = who$.get(who); if (v) return v; const seed = hash(who.name || who.kind);
    if (who.kind === 'cow') v = { pitch: 112 + (seed % 26), wob: 0.25, seed, tract: 0.72 }; else if (who.kind === 'bull' || who.kind === 'costume') v = { pitch: 60 + (seed % 16), wob: 0.2, seed, tract: 0.62 }; else if (who.kind === 'calf') v = { pitch: 235 + (seed % 40), wob: 0.35, seed, tract: 1.02 };
    else {
      // eight men called Gary have eight voices: anybody but the original is moved up or down a little, and a big man speaks lower than a small one
      const d = who.def || {}, name = who.name || '', card = HUNTERS[d.id]; let pitch = d.voice?.pitch || 145;
      if (card?.name !== name) pitch *= ((0.86 + 0.28 * ((seed % 101) / 100)) * (/^big\b/i.test(name) ? 0.82 : /^(little|young)\b/i.test(name) ? 1.2 : 1)) / ((d.scale || 1) / (card?.scale || 1)) ** 1.2;
      v = { pitch, wob: d.voice?.wob ?? 0.2, seed, female: isShe(who) };
    }
    who$.set(who, v); return v;
  }
  /** Generic grunts were recorded by a middling man; this moves them to somebody else's throat. */
  const shift = (who) => { const p = person(voiceOf(who)).pitch; return Math.min(1.5, Math.max(0.74, Math.pow(p / 128, 0.55))); };
  T.shift = shift;

  T.say = ({ who, text, kind, secs }) => {
    if (!A.ctx || !who?.pos || !text) return; text = String(text); if (kind === 'scream') { const cry = { text, secs }; cries.set(who, cry); later.push({ t: 0.25, fn: () => { if (cries.get(who) === cry) { cries.delete(who); if (!flights.has(who)) speak(who, text, 'shout'); } } }); return; }
    if (flights.has(who)) return; speak(who, text, kind);
  };
  function speak(who, text, kind) {
    const m = MANNER[kind === 'talk' && /[A-Z]{4}/.test(text) ? 'shout' : kind] || MANNER[styleOf(text)], p = who.pos, d = Math.hypot(p.x - A.ear.x, p.z - A.ear.z); if (d > m.ref * 13) return; hush(who, 0.04); const at = { track: p, up: (who.kind === 'calf' ? 0.9 : 1.6) * (who.scale || 1), bus: 'voice', pr: 6.5, ref: m.ref, wet: 0.2, echo: m.ref > 10 ? 0.12 : 0 };
    let left = text; const asides = left.match(/\*[^*]+\*/g) || (/^zzz/i.test(left) ? [left] : []); for (const a of asides) { left = left.replace(a, ' ').trim(); const n = NOISE.find(([re]) => re.test(a.replace(/\*/g, ''))); if (n) V.play(n[1], { ...at, gain: m.g, pitch: n[1] === 'whistle' || n[1] === 'static' ? 1 : shift(who) }); }
    if (!/[a-z]/i.test(left)) return; const words = left.split(/\s+/), short = words.length > 15 ? words.slice(0, 15).join(' ') : left; const t0 = G.real;
    const job = bank.say({ text: short, who: voiceOf(who), style: m.style, fx: m.fx }, (buffer) => { const s = speaking.get(who); if (!s || s.job !== job) return; if (!buffer || who.removed || flights.has(who) || G.real - t0 > 0.7) { speaking.delete(who); return; } s.h = V.play(null, { ...at, buffer, gain: m.g }); if (s.h && d < m.ref * 3) A.duck('music', 0.6, buffer.duration, 0.6); });
    speaking.set(who, { job, h: null });
  }
  /** Say it into a can, to be played later. */
  T.record = (who, text, done) => bank.say({ text, who: voiceOf(who), style: MANNER[styleOf(text)].style }, done);
  /** Stop somebody mid-word. */
  function hush(who, fade = 0.03) { const s = speaking.get(who); if (!s) return; speaking.delete(who); if (s.h) s.h.stop(fade); else bank.cancel(s.job); }
  T.hush = hush;

  // ---------- being launched ----------
  /**
   * From the moment of impact until the ground. First he has the breath knocked out of him, and then he has an opinion. His text comes in the same
   * instant as the launch, sometimes just after it, so the next tick sends it to be cooked.
   */
  T.launch = (rec) => {
    const who = rec.actor, old = flights.get(who); if (!A.ctx || who.kind !== 'hunter') return; hush(who); if (old) silence(old);
    flights.set(who, { rec, h: V.play('oof', { track: rec.body?.com || who.pos, bus: 'voice', pr: 9, delay: 0.03, gain: 0.8, pitch: shift(who) * 1.16 }), job: null, at: G.real, t: 0, words: null, said: false, done: false });
  };
  function silence(f, fade = 0.03) { f.h?.stop(fade); if (!f.words && f.job) f.job.done = null; }
  const WIND = 0.3;       // seconds before he can speak
  function scream(who, f) {
    const { rec } = f, cry = cries.get(who), text = cry?.text || 'WAAAAAAAH'; cries.delete(who); const air = Math.max(0.8, cry?.secs || ((rec.body.vel?.y || 7) * 2) / 9.8) + (rec.by === G.player && rec.kind === 'charge' ? 0.5 : 0);      // slow motion gives him a little longer
    f.job = bank.say({ text, who: voiceOf(who), ...(/[A-Z]{3}/.test(text) ? { style: 'scream', hold: 1.3, fit: Math.max(0.5, air - WIND - 0.5) } : { style: 'talk' }) }, (buffer) => { if (!buffer) return; kept.set(rec, buffer); f.words = buffer; });     // the words have to be out in time for the long vowel at the end; whoever is not impressed does not scream
  }
  const kept = new WeakMap();
  /** The scream recorded for a launch, for the replay film. */
  T.cryOf = (rec) => kept.get(rec) || null;
  /** He has arrived. */
  T.land = (rec, where = 'ground') => {
    const who = rec.actor, f = flights.get(who); if (!f || f.done) return; f.done = true; silence(f, 0.02); const at = { track: rec.body.com, bus: 'voice', pitch: shift(who) }; if (where === 'water') { later.push({ t: 1.3 + Math.random() * 0.5, fn: () => V.play('cough', { ...at, gain: 0.9 }) }); return; }
    V.play('oof', { ...at, delay: 0.035, gain: where === 'soft' ? 0.6 : 0.95 }); later.push({ t: 1.05 + Math.random() * 0.75, fn: () => { if (!speaking.get(who)?.h?.on) V.play(Math.random() < 0.2 ? 'ow' : 'groan', { ...at, gain: 0.75, wet: 0.6 }); } });
  };
  T.end = (rec) => { const f = flights.get(rec.actor); if (!f || f.rec !== rec) return; if (!f.done) T.land(rec); flights.delete(rec.actor); };

  T.update = (dt) => {
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const q = later[i]; later.splice(i, 1); q.fn(); }
    for (const [who, f] of flights) {
      if (!f.job && !f.done) scream(who, f); f.t += dt; if (who.removed || f.t > 12) { f.h?.stop(0.05); flights.delete(who); continue; }
      if (f.words && !f.said && !f.done && G.real - f.at > WIND) { f.said = true; f.h?.stop(0.04); f.h = V.play(null, { buffer: f.words, track: f.rec.body.com, up: 0.2, bus: 'voice', pr: 9.5, ref: 15, gain: 0.56, wet: 0.4, echo: 0.6, doppler: 2.6, bend: false }); A.duck('music', 0.42, f.words.hold?.[0] ?? f.words.duration, 0.8); }
      if (!f.said || !f.h?.on) continue; const b = f.rec.body, vy = b.vel?.y || 0;
      f.h.set({ pitch: 1 + Math.max(-0.16, Math.min(0.13, vy * 0.014)), cut: 5200 + 3800 * Math.sin(f.t * 5.3 + 1) });       // up is up, down is down, and he is spinning
    }
    for (const [who, s] of speaking) if (who.removed || (s.h && !s.h.on)) { if (who.removed) s.h?.stop(0.1); speaking.delete(who); }
  };
  T.clear = () => { for (const s of speaking.values()) s.h?.stop(0.1); for (const f of flights.values()) f.h?.stop(0.1); speaking.clear(); flights.clear(); cries.clear(); later.length = 0; };
  return T;
}
