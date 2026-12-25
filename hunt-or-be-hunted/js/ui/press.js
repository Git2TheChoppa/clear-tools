// The morning after: the front page lands on the table, still wet, with the picture on it still moving.
import { RNG, hashStr } from '../core/math.js';
import { frontPage, shareText } from '../content/press.js';
import { TERRITORIES } from '../world/layout.js';
import { canvas } from './textures.js';
import { drawLogo, fontsReady, GAME } from './logo.js';
import { el, play, reduced } from './dom.js';
import { btn, row, surfaces, printed, week, result } from './parts.js';
import { printPage, printCard, halftone, W, H, STRIP } from './paper.js';
import { portrait, engrave } from './studio.js';
import { save, picture, copy, shareButton, dare, flyer, slug, tally, toBlob } from './share.js';
import { post } from './album.js';
import { fans } from './feed.js';
import { reel } from './reel.js';
import { SEASON, metres } from './words.js';

const NEWSPRINT = [226, 216, 194];
/** For a day without a picture: an engraving of the suspect. */
function impression(G) { try { const a = G.player.antlers || {}; return engrave(portrait(G, { scale: G.player.scale, coat: G.run?.coat, antlers: { ...a, size: Math.max(0.5, a.size || 0.9) } }, { w: 800, h: 540, yaw: Math.PI * 0.42, y: 1.34, zoom: 1.02 }).canvas, { pitch: 3.6 }); } catch (e) { console.warn('[engraving]', e); return null; } }

export async function newspaper(kit, info) {
  const { G } = kit, { run, day, photos = [] } = info; await fontsReady(900); surfaces(); const seed = (hashStr(`${run.name}${run.gen}`) + run.year * 40 + run.season * 7) | 0, moose = G.mayor?.title?.(run) || run.name; const reward = info.bounty?.text || G.wanted?.bounty?.().text || '', today = run.daily ? G.daily.card(run) : null;
  let photo = info.photo, film = info.film, print = null, sketch = null; const page = () => ({ ...frontPage({ ...info, photo, film, rng: new RNG(seed) }), ...(info.page || {}) });
  const make = () => { let p; try { p = page(); } catch (e) { console.error('[front page]', e); p = { headline: `${moose} at large`, side: [], lead: [] }; } print = printPage(p, { photo: photo?.canvas, drawing: photo ? null : (sketch ??= impression(G)), reward, claim: `Reward for ${moose}`, next: info.next || (run.daily ? G.daily.tomorrow(run.daily) : null), special: today ? `${today.text}: ${today.title}` : p.special }); };
  make();
  return new Promise((resolve) => {
    // ---- the paper ----
    const face = el('canvas.face', { width: 600, height: 750, role: 'img', 'aria-label': 'Front page' }), moving = halftoneScreen(), leaf = el('button.leaf', { type: 'button', 'aria-label': 'Read the paper', onclick: (e) => read(e) }, face, moving.node), stage = el('div.stage', leaf);
    let ink = () => {}; const lay = () => { ink(); const b = print.photo; Object.assign(moving.node.style, { left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, height: `${(b.h / H) * 100}%` }); moving.node.hidden = !film; };
    // opens on the spot that was pressed
    function read(e) { const r = leaf.getBoundingClientRect(), [u, v] = e.detail ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : [0.5, 0]; const big = canvas(W, H); big.getContext('2d').drawImage(print.canvas, 0, 0); big.className = 'broadsheet'; const done = btn('Done', () => shut()), box = el('div.scroll', { tabindex: '0', 'aria-label': 'Front page' }, big); const shut = kit.screens.show({ node: el('div.viewer.reading', box, el('footer', done)), first: done, back: () => shut(), key: (code) => { const d = { ArrowDown: [0, 90], ArrowUp: [0, -90], ArrowLeft: [-90, 0], ArrowRight: [90, 0] }[code]; if (!d) return false; box.scrollBy(...d); return true; } }); requestAnimationFrame(() => { box.scrollTo(big.offsetLeft + u * big.offsetWidth - box.clientWidth / 2, v * big.offsetHeight - box.clientHeight / 2); }); }
    // ---- what you can do with it ----
    const name = slug(moose), when = today ? `${today.text}, ${today.title}` : `${SEASON[run.season] || 'Autumn'}, year ${run.year}`, best = () => photo || null; const words = () => { if (today) return G.daily.words(day, run); let t; try { t = shareText('day', { ...info, photo, rec: photo?.rec, rng: new RNG(seed) }); } catch { t = `${moose}\n${GAME}`; } return tally(t, info.grid, day.list); };
    const withDare = () => { const p = best(), link = p?.dist ? dare(G, p.dist, moose) : ''; return words() + (link ? '\n' + link : ''); };
    const next = btn(run.daily ? 'Back to the lake' : `On to ${(SEASON[(run.season + 1) % 4] || '').toLowerCase()}`, () => leave(), { main: true });
    const paperBtn = row('paper', 'Front page', async () => save(kit, await toBlob(print.canvas, 'image/jpeg', 0.93), `${name}-front-page.jpg`, paperBtn, 'Front page'));
    const cardBtn = row('camera', 'Postcard', () => { const p = best(); if (p) picture(kit, async () => printCard(p.canvas, { dist: p.dist || 0, name: p.name, moose, place: `${TERRITORIES[0].name}. ${when}` }, drawLogo), { title: `${p.name}, ${metres(p.dist || 0)}`, filename: `${slug(p.name)}-${Math.round(p.dist || 0)}m.jpg`, words: withDare }); }, 'The picture, the distance, your name');
    const clip = () => G.replay.forPhoto?.(photo), filmBtn = row('play', 'Make a video', () => { film = null; G.replay.end(); reel(kit, clip(), () => { film = G.flow.film?.(clip()) || null; lay(); }); }, 'Your own eyes, then the trail cam'); filmBtn.hidden = !clip();
    const wanted = row('tag', 'Wanted flyer', () => flyer(kit)), copyBtn = row('copy', today ? 'Copy result' : 'Copy text', () => copy(kit, withDare(), copyBtn)), shareBtn = shareButton(G, 'Share the game', () => { const p = best(); if (p?.dist) G.flow?.dare?.(p.dist, moose); }); cardBtn.hidden = !photo; const top = G.selfie?.best?.(), selfie = top ? row('heart', 'Best selfie', () => post(kit, top), `${top.title}, ${fans(top.likes)} likes`) : null;
    const thumbs = el('div.thumbs-row', photos.slice(0, 10).map((p) => { const t = canvas(150, 94); t.getContext('2d').drawImage(p.canvas, 0, 0, p.canvas.width, p.canvas.height * (1 - STRIP), 0, 0, 150, 94); return el('button.thumb', { type: 'button', 'aria-label': p.dist ? `${p.name}, ${metres(p.dist)}` : p.name, 'aria-pressed': String(p === photo), onclick: (e) => choose(p, e.currentTarget) }, t, p.dist ? el('span', metres(p.dist)) : null); }));
    function choose(p, b) {
      if (p === photo) return; photo = p; for (const n of thumbs.children) n.setAttribute('aria-pressed', String(n === b)); if (film) { G.replay.end(); film = null; } make(); film = G.flow.film?.(G.replay.forPhoto?.(p)) || null; lay(); cardBtn.hidden = false; filmBtn.hidden = !clip(); G.events.emit('ui', { what: 'pick' }); if (!reduced()) play(leaf, [{ transform: 'rotate(-1.1deg) scale(.985)' }, { transform: 'rotate(-1.1deg)' }], 200);
    }
    const panel = el('div.desk', el('div.next', next), today ? el('section.today', el('h3', result(G, day)), week(G, true), el('p', G.daily.tomorrow(run.daily).title)) : null, el('section', el('h3', 'Show somebody'), el('div.acts', today ? copyBtn : null, filmBtn, paperBtn, cardBtn, selfie, wanted, today ? null : copyBtn, shareBtn)), photos.length > 1 ? el('section', el('h3', 'Other pictures from today'), thumbs) : null);
    let gone = false; const leave = () => { if (gone) return; gone = true; kit.screens.clear(true); resolve(1); };
    const node = el(`div.press${today ? '.oneday' : ''}`, el('div.scroll', stage, panel)); kit.screens.show({ node, first: next, back() {}, update: () => { if (film && !moving.node.hidden) moving.draw(film.canvas); } }); ink = printed(face, () => print.canvas); lay();
    // ---- it arrives ----
    if (reduced()) play(leaf, [{ opacity: 0 }, { opacity: 1 }], 300);
    else { play(leaf, [{ transform: 'rotate(-1100deg) scale(.04)', opacity: 0.6 }, { transform: 'rotate(-1.1deg) scale(1.06)', opacity: 1, offset: 0.86 }, { transform: 'rotate(-1.1deg) scale(1)', opacity: 1 }], { duration: 1050, easing: 'cubic-bezier(.22,.7,.3,1)' }); play(panel, [{ opacity: 0, transform: 'translateX(1.5em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 1000 }); setTimeout(() => { if (!gone) G.events.emit('ui', { what: 'land' }); }, 900); }
  });
}
/** The edition after your last day, to keep or to send. */
export function blackEdition(kit, { entry, run, photo, killer, reward, words }) {
  const { G } = kit; return picture(kit, async () => {
    await fontsReady(900); const p = frontPage({ entry, run, photo, day: G.director.day });
    return printPage(p, { photo: photo?.canvas, drawing: photo ? null : impression(G), reward, claim: killer ? `Reward, paid to ${entry.by}` : 'Reward, never claimed', next: p.nextHeadline ? { title: p.nextHeadline } : null, special: p.special, black: true }).canvas;
  }, { title: `The front page about ${entry.name}`, filename: `${slug(entry.name)}-black-edition.jpg`, words });
}
/** The moving photograph: the replay, printed again 24 times a second. */
function halftoneScreen() {
  const w = 480, h = 312, node = el('canvas.moving', { width: w, height: h, 'aria-hidden': 'true' }); let last = 0;
  return { node, draw(src) { const now = performance.now(); if (now - last < 40) return; last = now; halftone(src, w, h, { pitch: 3.2, into: node, ground: NEWSPRINT }); } };
}
