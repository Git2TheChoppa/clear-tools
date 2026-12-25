// On the wall, with the evening ahead of you. The room is the picture, so the words keep to the edges.
import { GENE } from '../game/progression.js';
import { plaque, shareText } from '../content/press.js';
import { ROMAN } from '../content/names.js';
import { RNG } from '../core/math.js';
import { TERRITORIES } from '../world/layout.js';
import { el, cls, play, reduced } from './dom.js';
import { icon, perkIcon, personIcon } from './icons.js';
import { btn, row, surfaces, week, result } from './parts.js';
import { shield } from './wall.js';
import { portrait } from './studio.js';
import { printCard } from './paper.js';
import { blackEdition } from './press.js';
import { drawLogo, fontsReady, GAME } from './logo.js';
import { reel } from './reel.js';
import { copy, dare, flyer, picture, shareButton, slug } from './share.js';
import { SEASON, metres } from './words.js';

const genes = (list) => (list || []).map((g) => GENE[g]).filter(Boolean);
/** Who did it, in the fewest words that are still true. */
function verdict({ entry, killer }) {
  if (killer) return `${entry.by} got you. This is ${/s$/.test(entry.by) ? entry.by + '\u2019' : entry.by + '\u2019s'} living room`; if (/wol/i.test(entry.by)) return 'Wolves do not do taxidermy. The park service stepped in'; if (/bear/i.test(entry.by)) return 'The bear did not want you. The park museum did'; return 'Nobody can say exactly what happened. The park museum has you now';
}
export function mounted(kit, info) {
  const { G } = kit, { entry, heirs = [], run = {}, photo, hasRoom, bounty } = info; surfaces();
  return new Promise((resolve) => {
    let gone = false, sure = 0; const leave = (r) => { if (gone) return; gone = true; kit.screens.clear(true); resolve(r); }; const moose = G.mayor?.title?.(run) || entry.name, reward = bounty?.text || entry.bounty;
    let lines; try { lines = plaque(entry); } catch { lines = [entry.name, `Taken by ${entry.by}`]; }
    const brass = el('div.brass', el('b', lines[0]), lines.slice(1).map((l) => el('span', l)), reward ? el('span', `Reward: ${reward}`) : null);
    const top = G.save.data.records, record = entry.best > 5 && entry.best >= (top.launch || 0) - 0.05 ? el('p.best', `${metres(entry.best)} is the longest launch this family has managed`) : null;
    // ---- who carries on ----
    const card = (c) => el('button.heir', { type: 'button', onclick: () => leave({ action: 'heir', calf: c }) }, icon('calf'), el('span.calfname', el('b', c.name), el('i', c.unborn ? `Not born yet. ${c.mother} is expecting` : `Raised by ${c.mother}. Saw everything`)), el('span.genes', genes(c.genes).map((g) => g.name).join(', ')));
    const cards = heirs.map(card); const end = run.daily || !heirs.length ? btn(run.daily ? 'Back to the lake' : 'Start a new bloodline', () => leave({ action: 'end' }), { main: true }) : row('close', 'End the line here', () => { if (sure && Date.now() - sure < 5000) return leave({ action: 'end' }); sure = Date.now(); end.querySelector('.lab').textContent = 'Press again to disown them'; cls(end, 'armed', true); setTimeout(() => { end.querySelector('.lab').textContent = 'End the line here'; cls(end, 'armed', false); }, 5000); });
    const soon = run.daily ? G.daily.tomorrow(run.daily) : null, tale = soon ? result(G) : heirs.length ? '' : `No calves. The line stops here${hasRoom ? ', across from the television' : ''}`;
    const next = el('div.next' + (cards.length ? '' : '.last'), el('h3', heirs.length ? 'Play on as' : soon ? soon.title : 'Nobody left to play on as'), tale ? el('p', tale) : null, soon ? week(G, true) : null, cards.length ? el('div.heirs', cards) : null, end);
    // ---- show somebody ----
    const words = () => { let t; if (soon) t = G.daily.words(); else try { t = shareText('death', { run, entry, photo, day: G.director.day, rec: photo?.rec, rng: new RNG(run.seed || 1) }); } catch { t = `${moose} is on a wall\n${GAME}`; } const link = entry.best > 1 ? dare(G, entry.best, moose) : ''; return t + (link ? '\n' + link : ''); };
    const copyBtn = row('copy', soon ? 'Copy result' : 'Copy text', () => copy(kit, words(), copyBtn)); const acts = el('div.acts', row('paper', 'Black edition', () => blackEdition(kit, { ...info, reward, words })), row('tag', 'Wanted flyer', () => flyer(kit)), photo ? row('camera', 'Postcard', () => picture(kit, async () => { await fontsReady(600); return printCard(photo.canvas, { dist: photo.dist || 0, name: photo.name, moose, place: `${TERRITORIES[0].name}. ${soon ? G.daily.card(run).title : `${SEASON[run.season] || 'Autumn'}, year ${run.year || 1}`}` }, drawLogo); }, { title: `${photo.name}, ${metres(photo.dist || 0)}`, filename: `${slug(photo.name)}-${Math.round(photo.dist || 0)}m.jpg`, words })) : null, G.replay.clips.length ? row('play', 'Make a video', () => reel(kit), `${G.replay.clips[0].name}, ${metres(G.replay.clips[0].dist)}`) : null, copyBtn, shareButton(G, 'Share game', () => entry.best > 1 && G.flow?.dare?.(entry.best, moose)));
    cls(acts, 'five', acts.children.length > 4); cls(acts, 'six', acts.children.length > 5);
    const node = el(`div.mounted${hasRoom ? '' : '.bare'}`, el('header', el('h2', 'Mounted'), el('p', verdict(info)), record), hasRoom ? null : el('div.wall', shield(entry)), el('div.scroll', brass, next, acts));
    kit.screens.show({ node, first: cards[0] || end, back() {} }); if (!reduced()) { play(brass, [{ opacity: 0, transform: 'translateY(1.4em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 900 }); play(next, [{ opacity: 0, transform: 'translateY(1.4em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 1250 }); play(acts, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 1600 }); }
  });
}

/** Two years later: who you are now, what came with you, and who has your father. */
export async function heirCard(kit, { run, calf, keep = [] }) {
  const { G } = kit; await fontsReady(400); let pic = null; try { const a = G.player.antlers || {}; const spec = { scale: G.player.scale, coat: run.coat, antlers: { left: true, right: true, points: a.points || 12, seed: a.seed || 4, size: Math.max(0.8, a.size || 1) } }; pic = portrait(G, spec, { w: 900, h: 900, yaw: Math.PI * 0.74, zoom: 1.62, x: -0.72, y: 1.5, light: 'night' }).canvas; } catch (e) { console.warn('[heir]', e); }
  return new Promise((resolve) => {
    let gone = false; const leave = () => { if (gone) return; gone = true; kit.screens.clear(true); resolve(); }; const k = run.killer; const go = btn(k ? `Go and see ${k.name}` : 'Get up', leave, { main: true }); const trait = (glyph, it, sub) => el('li', icon(glyph), el('div', el('b', it.name), el('span', sub)));
    const list = (title, items) => (items.length ? el('section', el('h3', title), el('ul', items)) : null); const bred = genes(calf?.genes || run.genes);
    const node = el('div.heircard', pic ? el('div.likeness', pic) : null, el('div.scroll', el('div.bio', el('p.later', 'Two years later'), el('h2', run.name), el('p.descent', `Generation ${ROMAN[run.gen] || run.gen}. Child of ${run.father}${calf?.mother ? ` and ${calf.mother}` : ''}`), k ? el('p.grudge', icon(personIcon(k.id)), el('span', `${k.name} still has your father on the wall`)) : null, el('div.kept', list('Born with', bred.map((g) => trait('calf', g, g.desc))), list('Watched and learned', keep.filter(Boolean).slice(0, 6).map((p) => trait(perkIcon(p.id), p, p.effect)))), go)));
    kit.screens.show({ node, first: go, back: leave }); if (!reduced()) { const bio = node.querySelector('.bio'); [...bio.children].forEach((n, i) => play(n, [{ opacity: 0, transform: 'translateY(.8em)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 200 + i * 160 })); if (pic) play(pic, [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'none' }], { duration: 1400, delay: 100 }); }
  });
}
