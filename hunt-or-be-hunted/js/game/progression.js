// Respect (xp), levels, instincts (perks), antler loot, genes -> one flat `mods` object the rest of the game reads.
import { PERKS } from '../content/perks.js';
import { LOOT } from '../content/loot.js';
import { GENES, MUTATIONS } from '../content/genes.js';
import { TERRITORIES } from '../world/layout.js';
import { BULL } from './bulls.js';
import { clamp } from '../core/math.js';

/** Every modifier in the game. Multiplicative ones start at 1, additive at 0, flags at false. */
export const BASE = {
  launch: 1, toss: 1, kick: 1, bowl: 1, windup: 1, chargeTime: 1, chargeSpeed: 1, steer: 1, reach: 1, speed: 1, swim: 1, breath: 1, stamina: 1, regen: 1, armor: 1, stealth: 1, quiet: 1, sniff: 1, heal: 1, xp: 1, timber: 1, comboTime: 1,
  hp: 0, musk: 0, slots: 0, hesitate: 0, pan: 0,
  plow: false, deflect: false, returnFire: false, treeform: false, radar: false, dad: false, adrenal: false, doom: false, orange: false, glow: false, kevin: false, moon: false, half: false,
};
/** Respect for the next level. The first one is the first launch, a first day is good for three to five. */
export const need = (lvl) => Math.round(45 + 60 * (lvl - 1) + 8 * (lvl - 1) ** 1.6);
const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const PERK = byId(PERKS), ITEM = byId(LOOT), GENE = byId([...GENES, ...MUTATIONS]);

export function createProgression(G) {
  const P = G.player, E = G.events;
  const R = {
    xp: 0, level: 1, need: need(1), perks: [], loot: [], genes: [], picks: 0, bonus: 0, respect: 0, temp: {},
    recompute() {
      const m = { ...BASE }, bull = BULL[G.run?.bull]; const apply = (d) => { if (!d) return; for (const k in d.mul || {}) m[k] *= d.mul[k]; for (const k in d.add || {}) m[k] += d.add[k]; for (const f of d.flag || []) m[f] = true; };
      apply(bull); R.perks.forEach((id) => apply(PERK[id])); R.loot.forEach((id) => apply(ITEM[id])); R.genes.forEach((id) => apply(GENE[id])); G.run?.owned.forEach((t) => apply(TERRITORIES[t].bonus)); Object.values(R.temp).forEach(apply);
      if (m.dad) m.launch *= 1 + 0.08 * (G.run?.calves?.length || 0);
      const a = P.antlers, rackK = a.size * ((a.left ? 0.5 : 0) + (a.right ? 0.5 : 0)); m.launch *= 0.72 + 0.35 * rackK; m.reach *= 0.9 + 0.14 * rackK; m.slots += 3 + Math.floor((a.points || 0) / 7);
      P.mods = m; const r = P.hp / P.maxHp; P.maxHp = Math.round(100 + m.hp + (R.level - 1) * 5 + clamp((P.mass - 380) * 0.08, -10, 30)); P.hp = Math.min(P.maxHp, Math.max(P.hp, r * P.maxHp)); P.musk = Math.round(10 + m.musk + (R.temp.musk?.v || 0) + (G.run ? G.run.owned.length * 3 : 0)); P.rack = Math.round(60 + 62 * a.size); let sc = (bull?.scale || 1) * (G.run?.size || 1); for (const g of R.genes) sc *= GENE[g]?.scale || 1; P.scale = clamp(clamp(0.92 + (P.mass - 380) * 0.0004, 0.86, 1.12) * sc, 0.62, 1.3);
      E.emit('mods', m); return m;
    },
    /** Award Respect. label shows in the feed. */
    addXP(n, label, at) { n = Math.round(n * P.mods.xp); if (n <= 0) return; R.xp += n; R.respect += n; if (G.run) G.run.respect = R.respect; E.emit('xp', { n, label, at }); while (R.xp >= R.need) { R.xp -= R.need; R.level++; R.need = need(R.level); R.picks++; R.recompute(); P.heal(25); E.emit('level:up', { level: R.level }); } },
    /** Three distinct offers, weighted by rarity; legendaries appear from level 4. */
    offer(n = 3, bonus = 0) { const have = {}; R.perks.forEach((p) => (have[p] = (have[p] || 0) + 1)); let pool = PERKS.filter((p) => (have[p.id] || 0) < (p.max || 1)); const w = { common: 10, rare: 4.5 + bonus * 3, legendary: R.level >= 4 || bonus ? 1.6 + bonus * 2 : 0 }; const out = []; while (out.length < n && pool.length) { const x = G.rng.weighted(pool, (p) => w[p.rarity] + 1e-6); out.push(x); pool = pool.filter((p) => p !== x); } return out; },
    addPerk(id) { R.perks.push(id); R.recompute(); E.emit('perk', { perk: PERK[id] }); },
    /** Returns the item that had to be shaken off to make room, if any. */
    addLoot(id) { if (R.loot.includes(id)) { R.addXP(10, 'Duplicate junk'); return null; } let lost = null; if (R.loot.length >= P.mods.slots) lost = R.loot.shift(); R.loot.push(id); R.recompute(); G.viewmodel?.setLoot(R.loot); E.emit('loot', { item: ITEM[id], lost: lost && ITEM[lost] }); return lost; },
    reset() { R.xp = 0; R.level = 1; R.need = need(1); R.perks = []; R.loot = []; R.genes = []; R.picks = 0; R.bonus = 0; R.respect = 0; R.temp = {}; },
    syncAntlers() { G.viewmodel?.setAntlers(P.antlers); G.viewmodel?.setLoot(R.loot); R.recompute(); },
  };
  E.on('player:hurt', () => { if (P.mods.adrenal) { P.stamina = P.maxStamina; R.temp.adrenal = { mul: { speed: 1.25, launch: 1.15 }, t: 6 }; R.recompute(); } });
  R.update = (dt) => { for (const k in R.temp) if (R.temp[k].t !== undefined && (R.temp[k].t -= dt) <= 0) { delete R.temp[k]; R.recompute(); } };
  return R;
}
