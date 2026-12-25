// Getting a picture, a film or a sentence out of the game and into somebody else's day.
// Everything degrades: no download service -> the picture is shown full size to press and hold; no clipboard -> the text is shown to copy by hand.
import { el, play, text } from './dom.js';
import { icon } from './icons.js';
import { GAME } from './logo.js';

const asked = {};
/** Look a page capability up once. Resolves to it, or null. May take many seconds. */
export const capability = (name) => (asked[name] ??= Promise.resolve().then(() => window.claude?.use?.(name) ?? null).catch(() => null));
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

/** Change a button's words for a moment, so every press gets an answer. */
export function answer(btn, words, ms = 1900) {
  if (!btn) return; const lab = btn.querySelector('.lab') || btn; btn._was ??= lab.textContent; clearTimeout(btn._timer); text(lab, words); play(btn, [{ transform: 'scale(1.05)' }, { transform: 'none' }], 220);
  btn._timer = setTimeout(() => { text(lab, btn._was); btn._was = undefined; }, ms);
}
export const toBlob = (canvas, type = 'image/png', q) => new Promise((ok, no) => { try { canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty picture'))), type, q); } catch (e) { no(e); } });

/** Full-size picture or film on black, for saving by hand. */
export function viewer(kit, blob, { alt = '', note = true } = {}) {
  const url = URL.createObjectURL(blob), film = blob.type.startsWith('video'), touch = kit.G.input.device === 'touch';
  const pic = film ? el('video.keep', { src: url, controls: true, loop: true, autoplay: true, playsinline: true, 'aria-label': alt }) : el('img.keep', { src: url, alt }); if (film) pic.muted = true;
  const back = el('button.btn', { type: 'button', onclick: () => leave() }, 'Done'), node = el('div.viewer', el('div.scroll', pic), el('footer', note ? el('p', `${touch ? 'Press and hold' : 'Right-click'} the ${film ? 'video' : 'picture'} to save it`) : null, back));
  const close = kit.screens.show({ node, first: back, back: () => leave() }); const leave = () => { close(); setTimeout(() => URL.revokeObjectURL(url), 4000); }; return leave;
}
/** Save a canvas or blob under a name. btn gets the answer. */
export async function save(kit, source, filename, btn, alt) {
  let blob; try { blob = source instanceof Blob ? source : await toBlob(source); } catch (e) { console.warn('[save]', e); answer(btn, 'That did not work'); return; }
  const service = await within(capability('downloads'), 500); if (!service) { viewer(kit, blob, { alt }); return; }
  try { await service.save({ filename, data: blob }); answer(btn, 'Saved'); } catch { viewer(kit, blob, { alt }); }
}
/** One finished picture, big, with everything you can do with it. make() -> canvas. words() -> text to copy along with it. */
export async function picture(kit, make, { title, filename, words, alt = title } = {}) {
  const box = el('div.scroll', el('p.wait', 'Developing')), done = el('button.btn', { type: 'button', onclick: () => leave() }, el('span.lab', 'Done')), foot = el('footer'); const node = el('div.viewer', box, foot); const close = kit.screens.show({ node, first: done, back: () => leave() }); let gone = false; const leave = () => { gone = true; close(); }; foot.append(done);
  let cv; try { cv = await make(); } catch (e) { console.warn('[picture]', e); box.replaceChildren(el('p.wait', 'The film jammed. Try once more')); return; } if (gone) return; cv.classList.add('keep'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', alt); box.replaceChildren(cv); play(cv, [{ opacity: 0, transform: 'translateY(1.5em) rotate(1.2deg)' }, { opacity: 1, transform: 'none' }], 320);
  const keep = el('button.btn.main', { type: 'button', onclick: () => save(kit, cv, filename, keep, alt) }, icon('save'), el('span.lab', 'Save picture')); foot.prepend(keep, ...(words ? [el('button.btn', { type: 'button', onclick: (e) => copy(kit, words(), e.currentTarget) }, icon('copy'), el('span.lab', 'Copy text'))] : [])); keep.focus({ preventScroll: true });
}
/** The poster with your face on it. */
export const flyer = (kit) => { const { G } = kit, name = G.run?.name || 'moose'; return picture(kit, () => G.wanted.flyer(), { title: `Wanted: ${name}`, filename: `wanted-${slug(name)}.png`, words: () => `Wanted: ${name}. Reward: ${G.wanted.bounty().text}.\n${GAME}` }); };
/** Slip today's row of results into a text for the group chat: a symbol per hunter, and how many of them flew. */
export function tally(words, grid, list = []) { if (!grid || words.includes(grid)) return words; const lines = words.split('\n'); lines.splice(-1, 0, `${grid} ${list.filter((e) => e.status === 'launched').length}/${list.length}`); return lines.join('\n'); }
/** Copy a few lines. Shows them for copying by hand where the clipboard is off limits. */
export async function copy(kit, words, btn) {
  try { await navigator.clipboard.writeText(words); answer(btn, 'Copied'); } catch {
    const box = el('textarea', { rows: 4, readonly: true, 'aria-label': 'Text to copy' }); box.value = words; const back = el('button.btn', { type: 'button', onclick: () => leave() }, 'Done'); const node = el('div.viewer.words', el('p', 'Copy this by hand'), box, back); const leave = kit.screens.show({ node, first: back, back: () => leave() }); box.focus(); box.select();
  }
}
/** The page's own share menu, where there is one. The button stays hidden until it can do something. */
export function shareButton(G, label, before) {
  const btn = el('button.row', { type: 'button', hidden: true }, icon('share'), el('span.lab', label)); let share = null, state = null;
  btn.addEventListener('click', () => { before?.(); if (state) share?.set({ open: !state.open }); });
  capability('ui').then(async (ui) => { if (!ui?.share) return; try { share = await ui.share({ at: btn, change(s) { state = s; btn.hidden = !s; } }); } catch { /* stays hidden */ } }); return btn;
}
/** Where this page lives, if the player can actually open that address. Inside an embed the address bar shows something else. */
export function address() { try { return window.top === window.self && /^https?:$/.test(location.protocol) ? location.href.split('#')[0].split('?')[0] : null; } catch { return null; } }
/** Put a dare in the address. -> {link, how}: a full link where we know it, else what to press. */
export function dare(G, dist, name) { const tag = G.flow?.dare?.(dist, name) || '', page = address(); return { link: page ? page + tag : null, how: page ? '' : 'The dare is in this page\u2019s address. Share, then copy link, sends it' }; }
export const slug = (s) => String(s || 'moose').normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moose';
