// After a selfie the phone comes up for a few seconds: the picture, likes running up, strangers with opinions.
// It also keeps a tiny print of every new kind of picture in the save, for the album.
import { clamp } from '../core/math.js';
import { el, text, cls, play, reduced } from './dom.js';
import { icon } from './icons.js';

const HOLD = 5.2;
/** 940, 12.4K, 2.1M */
export const fans = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'K' : Math.round(n).toLocaleString('en-US'));
/** Copy the part of a post around the face. w, h = size wanted. */
function crop(cv, post, w, h) { const im = post.canvas, f = im.face || { x: 0.5, y: 0.6 }, sh = Math.min(im.height, (im.width * h) / w); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, clamp(f.y * im.height - sh * 0.6, 0, im.height - sh), im.width, sh, 0, 0, w, h); return cv; }

export function createFeed(G) {
  const pic = el('canvas'), face = el('canvas'), who = el('b'), crowd = el('span'), num = el('b'), by = el('b'), cap = el('span'), said = el('div.said'), chip = el('div.newshot'), heart = icon('heart');
  const phone = el('div.handset', el('div.glass', el('div.acct', face, el('div', who, crowd)), pic, el('div.likes', heart, num), el('p', by, cap), said), chip), node = el('div.feed', phone); let post = null, t = 0, shown = 0, side = false;
  /** Small enough that all 28 of them fit in the save. */
  function file(p) { try { const snaps = (G.save.data.snaps ??= {}); for (const id of p.fresh) snaps[id] = crop(el('canvas'), p, 120, 126).toDataURL('image/jpeg', 0.66); } catch (e) { console.warn('[album]', e); } }
  function show(p) {
    file(p); post = p; t = shown = 0; crop(pic, p, 420, 440); const im = p.canvas, f = im.face || { x: 0.5, y: 0.6 }, s = im.width * 0.4; face.width = face.height = 88; face.getContext('2d').drawImage(im, clamp(f.x * im.width - s / 2, 0, im.width - s), clamp(f.y * im.height - s * 0.55, 0, im.height - s), s, s, 0, 0, 88, 88);
    text(who, p.handle); text(crowd, `${fans(p.fans - p.gained)} followers`); text(by, p.handle); text(cap, p.caption); text(num, '0 likes'); said.replaceChildren(); cls(chip, 'on', false); if (p.fresh.length) chip.replaceChildren(el('b', `New: ${p.title}`), el('span', `${p.have} of ${p.total}`));
    side = G.input.device === 'touch'; cls(node, 'on', true); play(phone, side ? [{ transform: 'translateX(130%) rotate(9deg)' }, { transform: 'rotate(-2deg)' }] : [{ transform: 'translateY(108%) rotate(9deg)' }, { transform: 'translateY(-1.5%) rotate(-3.4deg)', offset: 0.72 }, { transform: 'rotate(-2.5deg)' }], 460);
  }
  function put() { post = null; const a = play(phone, side ? [{ transform: 'rotate(-2deg)', opacity: 1 }, { transform: 'translateX(130%) rotate(5deg)', opacity: 1 }] : [{ transform: 'rotate(-2.5deg)', opacity: 1 }, { transform: 'translateY(108%) rotate(6deg)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.6,0,.9,.4)' }); if (a) a.onfinish = () => { if (!post) cls(node, 'on', false); }; else cls(node, 'on', false); }
  G.events.on('selfie', show); for (const k of ['day:start', 'day:end']) G.events.on(k, () => { post = null; cls(node, 'on', false); });
  return {
    node, get busy() { return !!post; },
    update(rdt, on) {
      cls(node, 'off', !on); if (!post || !on) return; t += rdt; const k = reduced() ? 1 : 1 - (1 - clamp((t - 0.45) / 2.4)) ** 3, n = Math.round(post.likes * k); text(num, `${fans(n)} ${n === 1 ? 'like' : 'likes'}`); if (t > 2) text(crowd, `${fans(post.fans)} followers`);
      const c = post.comments[shown]; if (c && t > 0.9 + shown * 0.95) { shown++; const line = el('p', el('b', c.by), el('span', c.text)); said.append(line); while (said.children.length > 2) said.firstChild.remove(); play(line, [{ opacity: 0, transform: 'translateY(.7em)' }, { opacity: 1, transform: 'none' }], 200); play(heart, [{ transform: 'scale(1)' }, { transform: 'scale(1.4)', offset: 0.35 }, { transform: 'scale(1)' }], 260); }
      cls(chip, 'on', post.fresh.length > 0 && t > 1.2); if (t > HOLD) put();
    },
  };
}
