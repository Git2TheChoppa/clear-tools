// Who somebody is: turns the short outfit from content/hunters.js (plus a seed) into colours, build, face and a list of things to wear.
import * as THREE from 'three';
import { clamp, RNG } from '../../core/math.js';
import { SLOTS } from './rig.js';
import { INFO, DATA_AT } from './material.js';

const col = new THREE.Color(), lin = (hex) => { col.set(hex); return [col.r, col.g, col.b]; };
/** Washed a few times: pull a colour toward its own grey, then darken. */
const worn = (c, grey, k = 1) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map((v) => (v + (l - v) * grey) * k); };
// Skin albedo, linear. Deliberately less saturated than it looks: the light and the blood under it do the rest.
const SKIN = { pale: [0.58, 0.41, 0.325], fair: [0.53, 0.35, 0.268], ruddy: [0.5, 0.305, 0.23], tan: [0.41, 0.262, 0.18], olive: [0.35, 0.227, 0.15], brown: [0.21, 0.125, 0.08], dark: [0.095, 0.056, 0.037] };
const HAIR = { black: [0.012, 0.01, 0.009], dark: [0.028, 0.017, 0.01], brown: [0.06, 0.034, 0.018], light: [0.14, 0.085, 0.042], blond: [0.3, 0.2, 0.095], red: [0.17, 0.058, 0.02], grey: [0.24, 0.23, 0.215], white: [0.46, 0.45, 0.42] };
const IRIS = { brown: [0.055, 0.026, 0.01], hazel: [0.085, 0.055, 0.02], blue: [0.09, 0.15, 0.22], grey: [0.13, 0.15, 0.15], green: [0.07, 0.1, 0.045] };
const BOOTS = [[0.085, 0.045, 0.022], [0.05, 0.028, 0.016], [0.022, 0.018, 0.015], [0.15, 0.095, 0.05]];

/** The regulars. Everything here can be overridden by the outfit itself. */
const CAST = {
  gary: { skin: 'fair', red: 0.55, age: 0.45, hair: 'balding', hairCol: 'brown', iris: 'brown', stub: 0.5, brow: 0.8, boots: 1, pack: 0x3b4430, shirt: 0x9a9384, frames: [0.022, 0.017, 0.014], fat: 0.62 },
  terry: { skin: 'ruddy', red: 1, age: 0.5, hair: 'crop', iris: 'blue', brow: 0.8, boots: 0, shirt: 0x5e2420, fat: 0.45 },
  chad: { skin: 'tan', red: 0.05, age: 0, hair: 'crop', hairCol: 'dark', iris: 'green', stub: 0.22, brow: 1, boots: 2, shirt: 0x16171a, fat: 0, lean: 0.25, gloves: 0x17181a },
  caller: { skin: 'pale', red: 0.4, age: 0.9, hair: 'balding', iris: 'grey', brow: 0.9, boots: 1, shirt: 0x3b3a2e, lean: 0.7, fat: 0.12 },
  dale: { skin: 'ruddy', red: 0.85, age: 0.4, hair: 'crop', iris: 'blue', brow: 1, boots: 0, shirt: 0xb9b2a2, fat: 1, denim: true },
  kyles: { skin: 'fair', red: 0.45, age: 0.05, hair: 'crop', hairCol: 'light', iris: 'hazel', stub: 0.4, brow: 0.7, boots: 1, shirt: 0xa8a090 },
  deb: { skin: 'pale', red: 0.2, age: 0.62, hair: 'bob', iris: 'grey', brow: 0.6, boots: 2, shirt: 0x2b2e24, lean: 0.55, fem: 1, gloves: 0x2b2e22 },
  ranger: { skin: 'brown', red: 0.1, age: 0.2, hair: 'bun', iris: 'brown', brow: 0.85, boots: 2, shirt: 0xcfc8b4, fem: 1, top: 'uniform' },
  tracker: { skin: 'tan', red: 0.5, age: 1, hair: 'balding', iris: 'hazel', brow: 1, boots: 0, shirt: 0x6e5c40, lean: 0.8, fat: 0.18, pack: 0x4a3c26 },
  poacher: { skin: 'pale', red: 0.25, age: 0.35, hair: 'crop', hairCol: 'black', iris: 'brown', stub: 0.85, brow: 0.9, boots: 2, shirt: 0x1d1c1c, lean: 0.75, gloves: 0x141312 },
};
const WOMEN = /^(marge|tina|sheila|joanne|rhonda|denise|linda|donna|barb|lorraine)$/i, SHIRTS = [0xa8a090, 0x6b2a22, 0x2f3b4a, 0x4d5138, 0x8a8478, 0x232427], JACKETS = [0x55613c, 0x6a5a3e, 0x4a4a35, 0x5f5136, 0x3f4a3a, 0x7a6a48, 0x4b3d2b], SUMMER = [[0x2f7fb0, 0xf2e6c0], [0xb5432f, 0xf4d9a0], [0x2f8a6a, 0xf0c04a], [0xc98a2f, 0xf7f1e0], [0x5a6fa8, 0xf0b0a0], [0xd8d2c2, 0x7a9ab0]], PACKS = [0x3b4430, 0x4a4030, 0x5a4a34, 0x32363a];

/** Which regular this outfit belongs to, if any. They may have changed their jacket or taken the hat off, but nobody ever changes his trousers. */
function whoIs(G, o) { if (o.who) return o.who; for (const d of Object.values(G.content?.HUNTERS || {})) if (d.outfit && !d.generic && d.outfit.pants === o.pants) return d.id; return null; }
/** Is this item just what every stranger gets, so that we may pick something else for variety? */
const issued = (G, o, k) => o[k] === undefined || Object.values(G.content?.HUNTERS || {}).some((d) => d.generic && !!d.outfit.casual === !!o.casual && d.outfit[k] === o[k]);

export function describe(G, o = {}) {
  const who = whoIs(G, o), c = CAST[who] || null, r = new RNG((o.seed ?? 1) * 7919 + (o.jacket ?? 0) % 9973 + 17), generic = !c; r.next();
  const beardless = !o.beard || o.beard === 'none', fem = o.female ?? c?.fem ?? (!generic ? 0 : WOMEN.test(o.name || '') ? 1 : o.hair !== undefined && beardless ? 1 : o.beard === 'random' || o.beard === undefined ? (r.chance(o.casual ? 0.5 : 0.3) ? 1 : 0) : 0);
  const age = c?.age ?? clamp(0.35 + r.gauss() * 0.55), w = r.next(), tone = c?.skin ?? (w < 0.2 ? 'pale' : w < 0.46 ? 'fair' : w < 0.6 ? 'ruddy' : w < 0.74 ? 'tan' : w < 0.84 ? 'olive' : w < 0.94 ? 'brown' : 'dark'), dim = tone === 'brown' || tone === 'dark';
  const natural = () => { const h = r.next(); if (age > 0.72 && h < 0.75) return h < 0.3 ? 'white' : 'grey'; if (dim || tone === 'olive') return h < 0.75 ? 'black' : 'dark'; return h < 0.16 ? 'black' : h < 0.42 ? 'dark' : h < 0.7 ? 'brown' : h < 0.85 ? 'light' : h < 0.94 ? 'blond' : 'red'; };
  const hairCol = o.hair !== undefined && o.hair !== null ? lin(o.hair) : o.beard === 'grey' ? HAIR.grey : o.beardColor && !c?.hairCol ? lin(o.beardColor) : HAIR[c?.hairCol ?? natural()];
  let beard = o.beard === 'random' || o.beard === undefined ? (fem ? 'none' : r.weighted([['none', 0.32], ['stubble', 0.33], ['short', 0.12], ['full', 0.13], ['moustache', 0.1]], (q) => q[1])[0]) : o.beard; if (fem) beard = 'none'; if (beard === 'grey') beard = 'full';
  const beardCol = o.beardColor ? lin(o.beardColor) : o.beard === 'grey' ? HAIR.grey : hairCol; const belly = clamp(c?.fat ?? (o.belly ?? 0.2) + (generic ? r.gauss() * (issued(G, o, 'belly') ? 0.42 : 0.1) : 0)), mine = generic && !issued(G, o, 'jacket'), summer = generic && o.casual && !mine ? r.pick(SUMMER) : null;
  const jacket = summer && r.chance(0.8) ? summer[0] : generic && !mine && !o.casual && r.chance(0.7) ? r.pick(JACKETS) : o.jacket ?? 0x55613c, plaid = !!o.plaid || (generic && !mine && !o.camo && !o.casual && r.chance(0.2)), jcol = lin(generic && plaid ? r.pick([0x7a2f22, 0x7a2f22, 0x2f4a3a, 0x8a7a4a, 0x2f4058]) : jacket);
  const pcol = generic && !o.casual && issued(G, o, 'pants') && r.chance(0.5) ? r.pick([0x4a4636, 0x5a4f3a, 0x39414f, 0x3c4030, 0x33322c]) : o.pants ?? 0x46402f, denim = c?.denim ?? (o.casual ? r.chance(0.3) : pcol === 0x39414f), hat = o.hat ?? 'cap'; const glow = (rgb) => (Math.max(...rgb) > 0.55 && Math.min(...rgb) < 0.05 && (rgb[0] > 0.9 || rgb[1] > 0.6) ? 1 : 0), vest = o.vest ? lin(o.vest) : null, hatCol = lin(o.hatColor ?? 0x5b4a33);
  const L = {
    who, generic, fem: fem ? 1 : 0, belly, age, lean: clamp(c?.lean ?? (belly > 0.5 ? 0 : r.range(0, 0.6)) + (age > 0.7 ? 0.2 : 0)), scale: (o.scale ?? 1) * (fem ? 0.945 : 1) * (generic ? 1 + r.gauss() * 0.045 : 1),
    skin: SKIN[tone], red: c?.red ?? r.range(0.05, 0.7) * (dim ? 0.4 : 1), beard, stubble: beard === 'stubble' ? c?.stub ?? r.range(0.35, 0.9) : beard === 'full' ? 0.85 : beard === 'short' ? 0.95 : beard === 'moustache' ? 0.18 : c?.stub ?? (fem ? 0 : r.range(0.03, 0.16)), brow: c?.brow ?? (fem ? 0.62 : r.range(0.6, 1)), paint: o.facepaint ? 1 : 0,
    hair: c?.hair ?? (fem ? r.pick(['bob', 'pony', 'bun', 'pony']) : age > 0.55 && r.chance(0.55) ? 'balding' : 'crop'), hat, hatStyle: o.camo ? 2 : hat === 'cap' || hat === 'backcap' ? 5 : 0,
    top: c?.top ?? (o.casual ? 'tee' : 'jacket'), bottom: o.casual && r.chance(0.72) ? 'shorts' : 'pants', vest: !!vest, ghillie: !!o.ghillie, topStyle: o.camo ? 2 : plaid ? 1 : summer && r.chance(0.6) ? 4 : 0, legStyle: o.camo ? 2 : denim ? 3 : 0,
    glasses: !!o.glasses || (generic && !o.shades && !mine && r.chance(0.2)), shades: !!o.shades || (o.casual && !o.glasses && o.shades !== false && r.chance(0.3)), gloves: c ? !!c.gloves : !o.casual && r.chance(0.25), pack: !o.socks && (c ? !!c.pack : !o.casual && r.chance(0.55)), socks: !!o.socks, seed: r.next(), wide: c ? 0 : r.gauss() * 0.02,
    mud: o.casual ? 0.25 : clamp(0.55 + r.gauss() * 0.4), pupil: 0.2, colors: {},
  };
  const iris = c?.glassesFrame ?? IRIS[c?.iris ?? (dim ? 'brown' : r.pick(['brown', 'brown', 'hazel', 'blue', 'grey', 'green']))], C = L.colors; C.skin = L.skin; C.jacket = worn(jcol, plaid || summer ? 0.08 : 0.24); C.accent = summer ? lin(summer[1]) : [0.013, 0.012, 0.012]; C.pants = worn(lin(pcol), 0.2); C.vest = vest || [1, 0.15, 0.01]; C.hat = hatCol; C.hair = worn(hairCol, 0.32, 0.72); C.beard = worn(beardCol, 0.3, 0.78);
  C.boots = BOOTS[c?.boots ?? (o.casual ? 3 : r.int(0, 3))]; C.pack = lin(c?.pack || r.pick(PACKS)); C.shirt = lin(c?.shirt ?? r.pick(SHIRTS)); C.gloves = L.gloves ? lin(c?.gloves || r.pick([0x2a2620, 0x5a4a34, 0x3a3a34])) : L.skin; C.frames = L.glasses && c?.frames ? c.frames : iris;
  L.glow = { vest: glow(C.vest), hat: glow(C.hat), jacket: 0 }; return L;
}

/** Everything the shader needs to know about a person, written behind their bones in the bone texture. */
export function writePerson(a, L) {
  const at = (i) => (DATA_AT + i) * 4; SLOTS.forEach((s, i) => { const c = L.colors[s]; a[at(i)] = c[0]; a[at(i) + 1] = c[1]; a[at(i) + 2] = c[2]; a[at(i) + 3] = s === 'skin' || (s === 'gloves' && !L.gloves) ? -1 : L.glow[s] || 0; });
  a.set([L.fem, L.belly, L.lean, (0.35 + 0.75 * L.age) * (1 - 0.5 * L.fem)], at(INFO.build)); a.set([L.stubble, L.red, L.paint, L.brow], at(INFO.face)); a.set([L.topStyle, L.legStyle, L.hatStyle, L.mud], at(INFO.style)); writeHat(a, L, L.hat !== 'none');
}
/** Hat on or off: shade over the eyes, and the line above which hair is pressed flat. */
export function writeHat(a, L, on) { a.set([L.seed, L.pupil, on ? 0.62 : 1, on ? HAT_LINE[L.hat] ?? 0.15 : 0], (DATA_AT + INFO.misc) * 4); }
const HAT_LINE = { cap: 0.152, backcap: 0.15, beanie: 0.136, hood: -0.1 };
