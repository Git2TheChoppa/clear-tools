// Everything you hear. Nothing is a recording: recipes.js lists the sounds, bank.js cooks them, foley.js decides who makes which noise when,
// film.js does the replays, ambience.js is the valley, band.js plays the music, talk.js lends people their voices, engine.js is the room it all happens in.
import { RECIPES } from './recipes.js';
import { createBank } from './bank.js';
import { createEngine } from './engine.js';
import { createVoices } from './voices.js';
import { createBand } from './music/band.js';
import { createTalk } from './talk.js';
import { createFoley } from './foley.js';
import { createFilm } from './film.js';
import { createAmbience } from './ambience.js';
import { createNarration } from './narration.js';

export function create(G, { sync = false } = {}) {
  const thin = G.quality?.tier === 'low' || !!G.quality?.mobile, bank = createBank({ thin, sync }), A = createEngine(G, bank, thin), V = createVoices(G, A, bank, thin ? 18 : 24), band = createBand(G, A, bank, V), talk = createTalk(G, A, bank, V), amb = createAmbience(G, A, bank, V), foley = createFoley(G, A, bank, V, band, talk, amb), film = createFilm(G, A, V, band, talk, foley), narr = createNarration(G, A);
  const E = G.events; let offline = false, wanted = false, errors = 0, scene = 'none', dealing = false;

  // ---------- what to cook, in which order ----------
  const want = (names, prio) => { for (const n of names) bank.want(n, prio); }, tune = (name, prio) => want(band.names(band.needs[name] || []), prio);
  /** What a stranger hears in his first seconds: the ground, his own lungs, a charge, a man, a landing, the wind. */
  const OPENING = ['hoof_forest', 'hoof_grass', 'breathOut', 'breathIn', 'snort', 'paw', 'stomp', 'whoosh', 'whump', 'smack', 'oof', 'thud', 'cloth', 'groan', 'windPine', 'windOpen', 'rumble'];
  /** Before the first click: that, the first charge, and the title. */
  function prepare() { want(OPENING, 0); tune('breakdown', 0); want(['stompFoot', 'clap', 'slam'], 0); want(Object.keys(RECIPES).filter((n) => RECIPES[n].first)); tune('title', 0); want(['spoons', 'hey'], 0); }
  /** Once somebody is listening: the rest of the everyday sounds, then (where there is memory for it) everything else. */
  function stock() { if (wanted) return; wanted = true; const all = Object.keys(RECIPES); want(all.filter((n) => !RECIPES[n].late && !RECIPES[n].music), 1); want(['box', 'brush', 'block', 'pizz', 'slide', 'stab', 'crash', 'snap', 'tamb'].flatMap((n) => (RECIPES[n] ? [n] : band.names([n]))), 1); if (!thin) want(all, 2); }
  E.on('day:dusk', () => tune('paper')); E.on('fight:challenge', () => { tune('fight', 0); want(['taiko'], 0); }); E.on('cow:call', () => tune('court')); E.on('court:start', () => tune('court', -1)); E.on('player:hurt', () => { if (G.player.hp < G.player.maxHp * 0.5) { tune('mounted'); want(['fire', 'tv']); } });
  E.on('season', ({ season }) => { if (wanted && season === 3) want(['murmur', 'radio', 'fire'], 1); });

  // ---------- being allowed to make a noise ----------
  /** An iPhone whose ring switch is off lets nothing through but films and songs, and most are off. Newer ones can be told that this is one; the others get a song: a second of nothing, round and round. */
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)); let song = null;
  function unmute() {
    if (!apple) return; const s = navigator.audioSession; if (s) { s.type = 'playback'; if (s.type === 'playback') return; }      // inside a frame it may shrug and stay as it was
    if (!song) {
      const n = 8000, wav = new DataView(new ArrayBuffer(44 + n)), bytes = new Uint8Array(wav.buffer).fill(128, 44); for (const [i, v] of [[0, 0x52494646], [8, 0x57415645], [12, 0x666d7420], [36, 0x64617461]]) wav.setUint32(i, v); for (const [i, v] of [[4, 36 + n], [16, 16], [20, 0x10001], [24, n], [28, n], [32, 0x80001], [40, n]]) wav.setUint32(i, v, true);
      song = new Audio('data:audio/wav;base64,' + btoa(String.fromCharCode(...bytes))); song.loop = true; song.disableRemotePlayback = true; song.setAttribute('x-webkit-airplay', 'deny');
    }
    if (song.paused) song.play().catch(() => { /* the next touch tries again */ });
  }
  /** Everything downstream of a context: used by a live one and by the offline ones in tests. */
  function wake() { V.build(); band.start(); amb.scene(scene); stock(); }
  function resume() {
    if (G.noRender) return; if (!A.ctx) { if (!A.open()) return; wake(); }
    if (document.hidden) return; unmute(); if (A.ctx.state !== 'running') A.ctx.resume?.().catch(() => { /* not yet */ });
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(type, () => { if (!A.ctx || A.ctx.state !== 'running' || song?.paused) resume(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { A.ctx?.suspend?.().catch(() => {}); song?.pause(); narr.stop(); } else if (A.ctx) resume(); });
  E.on('perk:open', () => { dealing = true; }); E.on('perk', () => { dealing = false; });      // the cards are on the table, but the game is not paused
  E.on('narrate', (e) => narr.say(e)); E.on('player:death', () => narr.stop()); E.on('day:start', () => { foley.clear(); talk.clear(); amb.clear(); });
  /** Somebody is moving a volume slider: let him hear what he is doing. */
  let was = {}, tried = 0, step = 0;
  function sample() { const s = { ...G.save.data.settings }, tune = s.music !== was.music; was = s; if (!A.ctx || A.t - tried < 0.25) return; tried = A.t; if (tune) band.note('banjo', [55, 59, 62, 67][step++ % 4], { gain: 0.9 }); else V.play('hoof_grass', { flat: true, bus: 'ui' }); }
  was = { ...G.save.data.settings }; prepare();

  const api = {
    /** Play one sound by name (see recipes.js). Without a position it plays in the listener's own head. */
    play: (name, o) => (foley.cue(name, o) ? null : V.play(name, A.indoors ? { flat: true, bus: 'room', ...o } : o)), cue: (name, o) => api.play(name, o),
    /** 'title' | 'ambient' | 'paper' | 'mounted' | 'silence' */
    music(state) { if (state === scene) return; scene = state; if (state === 'paper' || state === 'mounted' || state === 'title') tune(state, 0); if (state === 'mounted') want(['fire', 'tv', 'block', 'can', 'gulp', 'chew', 'brush', ...band.names(['croon'])]); band.music(state); if (A.ctx) amb.scene(state); if (state === 'silence') { A.duck('bed', 0, 3, 2); A.duck('world', 0.5, 2.5, 2); } },
    update(rdt) {
      bank.update(A.ctx && G.state === 'play' ? 0.15 : 0.35); if (!A.ctx) return; A.asleep = !offline && A.ctx.state !== 'running'; if (A.asleep || !(rdt > 0)) return;
      try { const dt = G.dt || 0; if (scene === 'none' && G.state === 'play') api.music('ambient'); const outside = !!G.replay?.stage?.reel; A.muffled = G.state === 'modal' && !outside; A.paused = A.muffled && scene === 'ambient' && !dealing; A.indoors = G.state === 'mounted' && !!G.flow?.room && !outside; A.update(rdt); talk.update(dt); foley.update(dt); film.update(rdt); amb.update(rdt, dt); band.update(rdt); V.update(rdt); } catch (e) { if (errors++ < 3) console.error('[audio]', e); }
    },
    resume, setVolumes() { A.setVolumes(); narr.refresh(); sample(); },
    /** The mix as a MediaStream (null without sound), so a saved launch film can be heard as well as seen. */
    tape: () => A.tape(),
    /** Render into a context of the caller's choosing, for example an OfflineAudioContext. */
    attach(ctx) { offline = true; A.attach(ctx); wake(); bank.finish(); }, bank, engine: A, voices: V, band, talk,
  };
  return api;
}
