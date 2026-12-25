// The first thing you see: dawn on the lake, a bull, and a sign somebody has shot at.
import { el, play, reduced } from './dom.js';
import { icon } from './icons.js';
import { logo, GAME } from './logo.js';
import { row, wake, week } from './parts.js';
import { createSign } from './sign.js';
import { nameField, bloodline } from './bloodline.js';
import { hall as hallPage, trophies } from './wall.js';
import { settings } from './settings.js';
import { howto } from './howto.js';
import { capability } from './share.js';
import { SEASON, metres, count } from './words.js';

export async function title(kit, { run, records = {}, hall = [] }) {
  const { G } = kit; let sign = null, over = false, swap = 0; const lettering = el('div.lettering', logo());
  createSign(G).then((s) => { if (over) s.dispose(); else { sign = s; swap = 3; } }).catch((e) => console.warn('[sign]', e)).finally(() => G.events.emit('title:ready')); capability('downloads'); // ask early: it can take a while to arrive
  return new Promise((resolve) => {
    const leave = (r) => { if (over) return; over = true; wake(G); if (G.input.device !== 'touch') G.input.lock(); kit.screens.clear(true); sign?.dispose(); resolve(r); };
    const c = G.challenge; const field = run ? null : nameField(undefined, 'as');
    const again = () => bloodline(kit, { name: field?.value, ending: run, choose: ({ name, bull }) => leave({ action: 'new', name, bull }) });
    const pick = !run && (records.days > 0 || G.flow.bulls.list().filter((b) => b.unlocked).length > 1);
    const go = run ? el('button.btn.main.start', { type: 'button', onclick: () => leave({ action: 'continue' }) }, el('span.lab', `Continue ${run.name}`), el('small', `${SEASON[run.season]}, year ${run.year}. ${run.stats?.hunters ? count(run.stats.hunters, 'hunter') + ' launched' : 'Nobody launched yet'}`))
      : el('button.btn.main.start', { type: 'button', onclick: () => leave({ action: 'new', name: field.value, bull: 'local' }) }, el('span.lab', 'Play'));
    const more = el('nav' + (run || pick ? '' : '.few'), run ? row('calf', 'New bloodline', again) : pick ? row('bull', 'Choose a bull', again) : null,
      row('trophy', 'Trophies', () => trophies(kit)), row('shield', 'Hall of ancestors', () => hallPage(kit, hall)), row('book', 'How to play', () => howto(kit)), row('gear', 'Settings', () => settings(kit)));
    const daily = row('sun', 'Daily hunt', () => leave({ action: 'new', daily: G.daily.today(), name: field?.value }), G.daily.blurb()); daily.classList.add('daily'); if (G.daily.streak()) daily.querySelector('.lab').after(week(G));
    const line = records.launch ? el('p.best', `Longest launch so far: ${metres(records.launch)}${records.launchName ? `, ${records.launchName}` : ''}`) : null;
    const node = el('div.title', el('h1.sr', GAME), lettering, el('div.home', c ? el('p.dare', icon('rack'), el('span', `Beat ${c.name}: ${metres(c.dist)}`)) : null, el('div.first', go, field?.node, daily), more), line);
    kit.screens.show({ node, first: go, update: () => { sign?.aim(); if (swap && !--swap) { const a = play(lettering, [{ opacity: 1 }, { opacity: 0 }], 300); if (a) a.onfinish = () => lettering.remove(); else lettering.remove(); } } }); if (!reduced()) play(node.querySelector('.home'), [{ opacity: 0, transform: 'translateY(1.2em)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 350 });
    node.addEventListener('pointerdown', () => wake(G), { once: true });
  });
}
