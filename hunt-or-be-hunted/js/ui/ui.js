// The interface: builds the layers, decides what is visible in which state, and answers the calls game code makes.
//   title({run, records, hall})  dayCard  list  hint(kind|null, opts)  titleSlam  pickPerk(cards, info) -> id  newspaper(info)  mounted(info) -> {action, calf}
//   heirCard  pause() -> 'resume'|'quit'  map()  fade(to, secs)  update(rdt)
// With ?auto in the address every screen answers itself with its first option, for bots and tests.
import { clamp } from '../core/math.js';
import { el, sty, cls, createScreens } from './dom.js';
import { createHud } from './hud.js';
import { createCaptions } from './captions.js';
import { createTouch } from './touch.js';

export function create(G) {
  const auto = G.params.has('auto'); const root = el('div', { id: 'ui' }), touch = createTouch(G), hud = createHud(G, touch), captions = createCaptions(G), black = el('div.black'), modals = el('div.modals'); root.append(hud.node, touch.node, black, captions.node, modals); document.body.append(root);
  const screens = createScreens(G, modals), kit = { G, screens, hud, root }; let dev = '', fadeTo = 0, fadeV = 0, fadeR = 9, inked = 0, failed = 0, sized = false;

  function size() {
    const w = innerWidth || 1280, h = innerHeight || 720, thumbs = G.input.device === 'touch', em = clamp(w * 0.005 + h * 0.0135, thumbs ? 15 : 13, 30), tight = thumbs || h < 480 || w < em * 72; root.style.fontSize = em.toFixed(2) + 'px'; cls(root, 'tight', tight); cls(root, 'tall', h >= 480 && (w < h * 0.9 || w < em * 60)); cls(root, 'short', h < 480); cls(root, 'small', w < 560); G.width ||= w; G.height ||= h; sized = true; hud.size(em, w, h, tight);
  }
  addEventListener('resize', size); size(); document.fonts?.ready?.then(size);
  root.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('.keep')) e.preventDefault(); });

  /** Screens arrive on demand. If one fails, the game goes on with its first answer. */
  const screen = (name, get, first) => async (info, more) => {
    if (auto) { await new Promise((r) => setTimeout(r, 30)); return first(info, more); }
    try { return await (await get())[name](kit, info, more); } catch (e) { console.error(`[ui ${name}]`, e); screens.clear?.(); return first(info, more); }
  };
  return {
    root, screens, hud,
    title: screen('title', () => import('./title.js'), ({ run }) => ({ action: run ? 'continue' : 'new' })),
    pickPerk: screen('pickPerk', () => import('./perkcards.js'), (cards) => cards[0].id),
    newspaper: screen('newspaper', () => import('./press.js'), () => 1),
    mounted: screen('mounted', () => import('./mounted.js'), ({ heirs }) => (heirs.length ? { action: 'heir', calf: heirs[0] } : { action: 'end' })),
    heirCard: screen('heirCard', () => import('./mounted.js'), () => {}),
    pause: screen('pause', () => import('./pause.js'), () => 'resume'),
    map: screen('map', () => import('./map.js'), () => {}),
    dayCard: hud.dayCard, list: (l) => hud.list.show(l, 7), hint: hud.hint, titleSlam: hud.titleSlam,
    /** 1 = black. Resolves when the fade is over. */
    fade(to, secs = 0.5) { fadeTo = to; fadeR = 1 / Math.max(0.01, secs); if (secs <= 0) { fadeV = to; sty(black, 'opacity', to); cls(black, 'on', to > 0); } return G.waitReal(secs); },
    update(rdt) {
      try {
        if (!sized) size(); if (G.input.device !== dev) { dev = G.input.device; for (const d of ['mouse', 'touch', 'pad']) cls(root, d, d === dev); size(); } const live = G.state === 'play' && G.player.alive; if (fadeV !== fadeTo) fadeV += clamp(fadeTo - fadeV, -fadeR * rdt, fadeR * rdt); if (inked !== fadeV) { inked = fadeV; sty(black, 'opacity', fadeV.toFixed(3)); cls(black, 'on', fadeV > 0); }
        touch.update(live && !screens.open); hud.update(rdt, live); captions.update(rdt); screens.update(rdt);
      } catch (e) { if (!failed++) console.error('[ui]', e); }
    },
  };
}
