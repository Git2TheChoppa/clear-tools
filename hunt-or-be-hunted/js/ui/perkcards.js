// New instincts: three trail signs hanging from one beam. Take one, and the other two come off their chains.
import { el, play, reduced } from './dom.js';
import { icon, perkIcon } from './icons.js';
import { backing } from './parts.js';

/** What a sign is made of says how rare it is. */
const STUFF = { common: { kind: 'pine', corner: 12, bolts: 0 }, rare: { kind: 'bronze', corner: 10, bolts: 4, lip: 7 }, legendary: { kind: 'gold', corner: 10, bolts: 4, lip: 7 } };
const RARITY = { common: 'Common', rare: 'Rare', legendary: 'Legendary' }, NTH = ['', 'second', 'third', 'fourth', 'fifth', 'sixth'];

export function pickPerk(kit, cards, { level = 1, bonus = 0, name = '' } = {}) {
  const { G } = kit, have = G.progression?.perks || [], born = performance.now();
  return new Promise((resolve) => {
    let done = false; const signs = cards.map((c, i) => {
      const n = have.filter((p) => p === c.id).length; const s = el(`button.tsign.${c.rarity}`, { type: 'button', onclick: () => take(i) }, el('span.chains'), el('span.emblem', icon(perkIcon(c.id))), el('span.what', el('b', c.name), el('span.does', c.effect), el('i', c.desc)), el('span.foot', el('span', RARITY[c.rarity] + (n ? `. Your ${NTH[n] || `${n + 1}th`}` : '')), el('kbd', String(i + 1))));
      return backing(s, { ...(STUFF[c.rarity] || STUFF.common), seed: 3 + i * 7 });
    });
    const beam = backing(el('div.beam', el('h2', name ? `${name} has learned something` : 'You have learned something'), el('p', bonus ? 'Better than usual. You have earned it' : `Level ${level}. Pick one and forget the rest`)), { kind: 'stained', corner: 7, bolts: 2, seed: 21 });
    const node = el('div.instinct', beam, el('div.signs', signs));
    // a charge in progress must not pick for you
    const ready = () => performance.now() - born > 420;
    function take(i) {
      if (done || !ready()) return; done = true; G.events.emit('ui', { what: 'land' }); const s = signs[i]; s.classList.add('taken'); s.append(el('span.hoofmark', icon('hoof')));
      play(s, [{ transform: 'scale(1)' }, { transform: 'scale(.965)', offset: 0.14 }, { transform: 'scale(1.045)', offset: 0.5 }, { transform: 'scale(1.03)' }], 420);
      signs.forEach((o, j) => { if (j !== i) { const d = j < i ? -1 : 1; play(o, [{ transform: 'none', opacity: 1 }, { transform: `rotate(${d * 13}deg) translateY(4%)`, opacity: 1, offset: 0.32 }, { transform: `rotate(${d * 34}deg) translate(${d * 12}%, 130vh)`, opacity: 0 }], { duration: 640, delay: 90 + Math.abs(j - i) * 60, easing: 'cubic-bezier(.5,0,.9,.6)' }); } });
      setTimeout(() => { close(); resolve(cards[i].id); }, reduced() ? 320 : 760);
    }
    const close = kit.screens.show({ node, first: signs[0], back() {}, key: (code) => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (!m || !signs[m[1] - 1]) return false; take(m[1] - 1); return true; } });
    play(beam, [{ transform: 'translateY(-120%)' }, { transform: 'none' }], 320);
    signs.forEach((s, i) => play(s, [{ transform: `translateY(-110vh) rotate(${i - 1}deg)` }, { transform: `translateY(1.5%) rotate(${(i % 2 ? -1 : 1) * 1.6}deg)`, offset: 0.55 }, { transform: `rotate(${(i % 2 ? 1 : -1) * 0.7}deg)`, offset: 0.78 }, { transform: 'none' }], { duration: 760, delay: 120 + i * 90 }));
  });
}
