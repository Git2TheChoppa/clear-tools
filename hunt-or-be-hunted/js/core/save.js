// localStorage persistence. Never throws; the game plays fine with storage blocked.
const KEY = 'hobh.v1';
const blank = () => ({ v: 1, seen: {}, settings: { sens: 1, invertY: false, master: 0.8, music: 0.7, sfx: 1, voice: false, shakes: 1, bob: 1, quality: 'auto', subtitles: true, mooseVision: false }, records: { launch: 0, launchName: '', hunters: 0, gen: 0, respect: 0, days: 0, combo: 0, air: 0, territories: 0, calves: 0 }, trophies: {}, hall: [], daily: {}, run: null });
export function createSave(G) {
  let d = blank(); try { const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw), b = blank(); d = { ...b, ...o, settings: { ...b.settings, ...o.settings }, records: { ...b.records, ...o.records } }; } } catch { /* storage blocked */ }
  if (G.params.has('fresh')) d = blank();
  const S = { data: d, flush() { try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch { /* storage blocked */ } }, reset() { const s = S.data.settings; S.data = blank(); S.data.settings = s; S.flush(); }, record(k, v, extra) { if (v > (S.data.records[k] || 0)) { S.data.records[k] = v; if (extra) Object.assign(S.data.records, extra); S.flush(); return true; } return false; } };
  return S;
}
