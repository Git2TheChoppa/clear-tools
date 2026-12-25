// The game stops, the paperwork does not: what you carry, what you know, and what they are paying for you.
import { ITEM, PERK, GENE } from '../game/progression.js';
import { ROMAN } from '../content/names.js';
import { el, cls, play } from './dom.js';
import { icon, lootIcon, perkIcon } from './icons.js';
import { btn, row } from './parts.js';
import { flyer } from './share.js';
import { SEASON, metres, count } from './words.js';

const tallied = (ids) => { const m = new Map(); for (const id of ids || []) m.set(id, (m.get(id) || 0) + 1); return [...m]; };
/** A named list of things with what they do. */
const kept = (title, none, items) => el('section', el('h3', title), items.length ? el('ul', items) : el('p.nothing', none));
const thing = (glyph, it, n) => el('li', icon(glyph), el('div', el('b', it.name + (n > 1 ? `, ${n} times over` : '')), el('span', it.effect || it.desc)));

export function pause(kit) {
  const { G } = kit, R = G.run || {}, pr = G.progression, best = R.stats?.best;
  return new Promise((resolve) => {
    let gone = false, sure = 0; const leave = (r) => { if (gone) return; gone = true; kit.screens.clear(true); resolve(r); };
    const open = (get, name) => async () => { try { (await get())[name](kit); } catch (e) { console.error('[ui]', e); } };
    const quit = row('back', 'Quit to the title', () => { if (sure && Date.now() - sure < 5000) { leave('quit'); return; } sure = Date.now(); quit.querySelector('.lab').textContent = 'Press again to quit'; cls(quit, 'armed', true); setTimeout(() => { if (Date.now() - sure >= 4900) { quit.querySelector('.lab').textContent = 'Quit to the title'; cls(quit, 'armed', false); } }, 5000); }, R.daily ? 'Today\u2019s hunt ends here' : 'This season starts over next time');
    const go = btn('Resume', () => leave('resume'), { main: true });
    const menu = el('nav.paused', el('h2', 'Paused'), el('p.sub', 'The hunters have been asked to wait'), go, row('map', 'Map', open(() => import('./map.js'), 'map')), row('book', 'How to play', open(() => import('./howto.js'), 'howto')), row('gear', 'Settings', open(() => import('./settings.js'), 'settings')), row('tag', 'Wanted flyer', () => flyer(kit)), G.replay.clips.length ? row('play', 'Make a video', open(() => import('./reel.js'), 'reel'), `${G.replay.clips[0].name}, ${metres(G.replay.clips[0].dist)}`) : null, G.selfie?.phone ? row('camera', `${G.selfie.phone.name}\u2019s phone`, open(() => import('./album.js'), 'album'), `${G.selfie.have} of ${G.selfie.total} pictures`) : null, quit);
    const special = R.daily ? G.daily.card(R) : null, facts = [special ? `${special.text}, ${special.title}` : `${SEASON[R.season] || 'Autumn'}, year ${R.year || 1}`, `level ${pr.level}`, R.stats?.hunters ? count(R.stats.hunters, 'hunter') + ' launched' : 'nobody launched yet', best ? `longest ${metres(best)}, ${R.stats.bestName}` : null].filter(Boolean).join(', ');
    const reward = G.wanted?.bounty?.().text; const who = (G.mayor?.title?.() || R.name || 'You') + (R.gen > 1 && !/ [IVX]+$/.test(R.name || '') ? ' ' + (ROMAN[R.gen] || R.gen) : '');
    const file = el('div.dossier', el('header', el('h2', who), el('p', facts), reward ? el('p.reward', icon('tag'), el('span', `Wanted. ${reward}`)) : null),
      el('div.kept', kept('On your antlers', 'Nothing yet. Charge through somebody\u2019s camp', tallied(pr.loot).map(([id, n]) => thing(lootIcon(id), ITEM[id], n))), kept('Instincts', 'None yet. Launch somebody', tallied(pr.perks).map(([id, n]) => thing(perkIcon(id), PERK[id], n))), pr.genes.length ? kept('In the blood', '', tallied(pr.genes).map(([id, n]) => thing('calf', GENE[id], n))) : null));
    const node = el('div.pause', menu, el('div.scroll', { tabindex: '-1' }, file));
    kit.screens.show({ node, first: go, back: () => leave('resume'), key: (code) => { if (code !== 'KeyP') return false; leave('resume'); return true; } });
    play(menu, [{ opacity: 0, transform: 'translateX(-1.2em)' }, { opacity: 1, transform: 'none' }], 240);
  });
}
