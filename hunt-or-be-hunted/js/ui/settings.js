// Settings. Every change applies at once and is saved at once.
import { el, cls } from './dom.js';
import { page, btn } from './parts.js';

const pct = (v) => Math.round(v * 100) + '%';
const TIERS = [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];

/** The rows only, so the pause screen can use them too. left() is called after a reset, when there is nothing to go back to. */
function settingsRows(kit, { onReset } = {}) {
  const { G } = kit, S = () => G.save.data.settings; const keep = () => G.save.flush(); const say = (what) => G.events.emit('ui', { what });
  const slider = (label, key, min, max, step, show, apply) => { const out = el('output', show(S()[key])), n = el('input', { type: 'range', min, max, step, 'aria-label': label }); n.value = S()[key]; const fill = () => n.style.setProperty('--v', (((S()[key] - min) / (max - min)) * 100).toFixed(1) + '%'); fill(); n.addEventListener('input', () => { S()[key] = +n.value; out.textContent = show(+n.value); fill(); apply?.(+n.value); keep(); }); n.addEventListener('change', () => say('tick')); return el('label.set', el('span', label), n, out); };
  const toggle = (label, key, apply, note) => { const n = el('button.set.switch', { type: 'button', role: 'switch' }, el('span', label, note ? el('small', note) : null), el('i')); const show = () => { n.setAttribute('aria-checked', String(!!S()[key])); cls(n, 'on', S()[key]); }; show(); n.addEventListener('click', () => { S()[key] = !S()[key]; show(); apply?.(S()[key]); keep(); say('tick'); }); return n; };
  const loud = () => G.audio.setVolumes?.();
  const tiers = el('div.tiers', { role: 'radiogroup', 'aria-label': 'Picture quality' }, TIERS.map(([id, name]) => el('button', { type: 'button', role: 'radio', 'data-id': id, onclick: () => { S().quality = id; keep(); if (id === 'auto') { G.quality.detect(); G.quality.set(G.quality.tier, true); } else G.quality.set(id, false); mark(); say('tick'); } }, name))); const mark = () => { for (const n of tiers.children) n.setAttribute('aria-checked', String(n.dataset.id === S().quality)); }; mark();
  const full = document.documentElement.requestFullscreen ? el('button.set.switch', { type: 'button', role: 'switch', onclick: () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => { full.querySelector('small').textContent = 'Not possible on this page'; }); } }, el('span', 'Full screen', el('small', '')), el('i')) : null; if (full) { const show = () => { full.setAttribute('aria-checked', String(!!document.fullscreenElement)); cls(full, 'on', !!document.fullscreenElement); }; show(); document.addEventListener('fullscreenchange', show); }
  let armed = 0; const wipe = btn('Reset progress', () => { const lab = wipe.querySelector('.lab'); if (Date.now() - armed > 6000) { armed = Date.now(); lab.textContent = 'Press again to forget everything'; cls(wipe, 'armed', true); setTimeout(() => { if (Date.now() - armed >= 5900) { lab.textContent = 'Reset progress'; cls(wipe, 'armed', false); } }, 6000); return; } G.save.reset(); lab.textContent = 'Forgotten. All of it'; wipe.disabled = true; onReset?.(); }, { cl: '.danger-btn' });
  return el('div.settings',
    el('section', el('h3', 'Steering'), slider('Look speed', 'sens', 0.2, 3, 0.05, (v) => v.toFixed(2), (v) => { G.input.sens = v; }), toggle('Invert up and down', 'invertY', (v) => { G.input.invertY = v; }), slider('Camera shake', 'shakes', 0, 1, 0.05, pct), slider('Head bob', 'bob', 0, 1, 0.05, pct)),
    el('section', el('h3', 'Sound'), slider('Everything', 'master', 0, 1, 0.05, pct, loud), slider('Music', 'music', 0, 1, 0.05, pct, loud), slider('Effects', 'sfx', 0, 1, 0.05, pct, loud), toggle('Narrator reads aloud', 'voice'), toggle('Subtitles', 'subtitles')),
    el('section', el('h3', 'Picture'), tiers, full, toggle('Moose vision', 'mooseVision', null, 'Moose do not see orange. Neither will you')),
    el('section.last', el('h3', 'Progress'), el('p', 'Your bloodline, records, trophies and everybody on the wall'), wipe));
}
export function settings(kit, left) { const rows = settingsRows(kit); return page(kit, { title: 'Settings', cl: 'plain', body: rows, first: rows.querySelector('input'), left }); }
