// The index of everything that can be heard: one flat table, name -> recipe. Shared by the worker that cooks and the page that plays.
//
//   n     how many takes; the player never repeats one twice running
//   make  (K, take) -> samples, [left, right], or a generator that pauses now and then and returns them
//   sr    sample rate it is cooked at (default 44100)
//   g     level it is played at, before distance
//   pr    importance when all voices are busy, 0..10
//   ref   metres within which it plays at full level; doubling the distance beyond that halves it
//   wet   how much of it the valley answers with
//   echo  how much comes back off the ridge as a separate slap
//   jit   random pitch, +- this fraction
//   bus   'world' (default) or 'voice'
//   first / late   cook it before everything else / only once everything else is done
//   loop  seamless, plays until told otherwise
//   pick  the caller chooses the take
import { Kit } from './dsp.js';
import { speech, person } from './speech.js';
import beasts from './sounds/beasts.js';
import impact from './sounds/impact.js';
import guns from './sounds/guns.js';
import moose from './sounds/moose.js';
import junk from './sounds/junk.js';
import nature from './sounds/nature.js';
import people from './sounds/people.js';
import { TUNED, DRUMS } from './music/instruments.js';
import radio from './music/radio.js';
import { ROOMS } from './rooms.js';

export const RECIPES = { ...beasts, ...impact, ...guns, ...moose, ...junk, ...nature, ...people, ...radio };
export { TUNED, DRUMS };
for (const [name, d] of Object.entries(DRUMS)) RECIPES[name] = { ...d, music: true };
for (const [name, d] of Object.entries(TUNED)) for (const m of d.notes) RECIPES[`${name}@${m}`] = { ...d, music: true, make: (K, i) => d.make(K, m, i) };

/** Start cooking. job = {name, take}, {say: {text | phones, who, style, hold, fx}} or {room, sr}. Returns a generator of {data: [Float32Array, ...], sr, loop}. */
export function* cook(job) {
  if (job.room) return { data: ROOMS[job.room].make(new Kit(job.sr, 11)), sr: job.sr, loop: null };
  if (job.say) { const { who, fx, ...o } = job.say, K = new Kit(24000, who.seed || 1); const { x, loop } = yield* speech(K, { ...o, who: person(who) }); if (fx === 'horn') { K.filt(x, 'hp', 480); K.drive(K.norm(x, 1), 5); K.filt(x, 'pk', 1500, 1.4, 7); K.filt(x, 'lp', 3600); K.norm(x, 0.85); } return { data: [x], sr: 24000, loop }; }
  const d = RECIPES[job.name], K = new Kit(d.sr || 44100, job.take * 7919 + job.name.length * 131 + 1); let x = d.make(K, job.take); if (x && typeof x.next === 'function') x = yield* x; return { data: Array.isArray(x) ? x : [x], sr: K.sr, loop: d.loop ? [0, 0] : null };
}
