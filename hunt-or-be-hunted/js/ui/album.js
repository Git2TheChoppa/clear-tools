// Everything on the telephone: one print for each kind of picture, and an empty place with a hint for the ones he has not taken.
import { el } from './dom.js';
import { icon } from './icons.js';
import { page } from './parts.js';
import { fans } from './feed.js';
import { picture, slug } from './share.js';
import { GAME } from './logo.js';
import { count } from './words.js';

/** Look at one post, with everything you can do with it. */
export const post = (kit, p) => picture(kit, () => kit.G.selfie.card(p), { title: `${p.title}, ${count(p.likes, 'like')}`, filename: `selfie-${slug(p.title)}.png`, words: () => `${p.title}. ${count(p.likes, 'like')}, and nobody has noticed.\n${GAME}` });
export function album(kit, left) {
  const { G } = kit, S = G.selfie, ph = S.phone, snaps = G.save.data.snaps || {}, all = S.album();
  const print = (a) => {
    const p = S.posts.find((q) => q.ids.includes(a.id)); if (!a.count) return el('li.missing', el('div.unprinted', el('span', a.hint)));
    const face = snaps[a.id] ? el('img', { src: snaps[a.id], alt: '' }) : el('div.unprinted', icon('camera')), words = [el('b', a.name), el('span', p ? 'Today. Have a look' : a.count > 1 ? `${a.count} times` : 'Once')]; return el('li', p ? el('button', { type: 'button', onclick: () => post(kit, p) }, face, ...words) : [face, ...words]);
  };
  const got = all.filter((a) => a.count), body = [el('p.sub', `${ph.handle}. ${fans(ph.fans)} followers. ${got.length} of ${all.length} pictures`), el('ul.album', [...got, ...all.filter((a) => !a.count)].map(print))]; return page(kit, { title: `${ph.name}\u2019s phone`, cl: 'snaps', body, wide: true, left });
}
