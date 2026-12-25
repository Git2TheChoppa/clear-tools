// Keeps every sound that has been cooked and decides what to cook next. Uses a worker; if the page is not allowed one, it cooks in thin
// slices between frames instead.
import { RECIPES, cook } from './recipes.js';

const NOW = -1, FIRST = 0, NORMAL = 1, LATE = 2, MORE = 0.5;      // MORE: everything after the first take of a sound waits until the others have had their first
export function createBank({ thin = false, sync = false } = {}) {
  const sounds = new Map(), queue = [], flying = new Map(), stove = [];      // queue: most urgent first. stove: what is being cooked on this thread, most urgent last
  let worker = null, ready = false, hired = 0, id = 0, errors = 0;
  const B = { cooked: 0, bytes: 0, get waiting() { return queue.length + flying.size + stove.length; }, get worker() { return ready; } };

  const store = (job, r) => { const buf = new AudioBuffer({ length: Math.max(1, r.data[0].length), numberOfChannels: r.data.length, sampleRate: r.sr }); r.data.forEach((c, i) => buf.copyToChannel(c, i)); if (r.loop?.[1]) buf.hold = r.loop; B.cooked++; B.bytes += buf.length * buf.numberOfChannels * 4; if (job.name) { const s = sounds.get(job.name); s.takes[job.take] = buf; } job.done?.(buf); };
  const fail = (job, e) => { if (errors++ < 5) console.warn('[audio] could not make', job.name || job.room || job.say?.text, e); job.done?.(null); };
  const push = (job, prio) => { job.prio = prio; let i = queue.length; while (i > 0 && queue[i - 1].prio > prio) i--; queue.splice(i, 0, job); feed(); };

  // ---------- the worker ----------
  function hire(url) {
    let w; try { w = new Worker(url, { type: 'module' }); } catch { return second(); } hired = performance.now(); worker = w;
    w.onmessage = ({ data }) => { if (data.ready) { ready = true; for (const p of stove.splice(0)) queue.unshift(p.job); feed(); return; } const job = flying.get(data.id); if (!job) return; flying.delete(data.id); if (data.error) fail(job, data.error); else store(job, data); feed(); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); if (worker !== w) return; worker = null; queue.push(...flying.values()); queue.sort((a, b) => a.prio - b.prio); flying.clear(); if (ready) { ready = false; return; } second(); };
  }
  let tried = false;
  /** Some pages refuse a worker from a file but accept one from memory that imports the file. */
  function second() { worker = null; if (tried) return; tried = true; try { hire(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL('./worker.js', import.meta.url).href)};`], { type: 'text/javascript' }))); } catch { /* main thread it is */ } }
  /** The worker gets the whole list at once: while the game is loading this thread has no time to hand it out piece by piece. */
  function feed() { if (!ready) return; for (const job of queue.splice(0)) { flying.set(++id, job); const { done, prio, ...plain } = job; worker.postMessage({ id, job: plain, prio }); } }
  if (!sync && typeof Worker !== 'undefined') hire(new URL('./worker.js', import.meta.url));

  /** Do one step of the most urgent thing there is. Returns false when there is nothing left to do. */
  function stir() {
    const top = () => stove[stove.length - 1]; if (queue.length && (!stove.length || (queue[0].prio === NOW && top().job.prio !== NOW))) { const job = queue.shift(); stove.push({ job, it: cook(job) }); }
    const pot = top(); if (!pot) return false; try { const s = pot.it.next(); if (s.done) { stove.pop(); store(pot.job, s.value); } } catch (e) { if (top() === pot) stove.pop(); fail(pot.job, e); } return true;
  }
  let debt = 0, last = 0;
  /** Called every frame. Without a worker, spends this share of the time between frames on cooking, and more while the first things are missing. Some steps take longer than that; the following frames are then left alone until it evens out. */
  B.update = (share) => {
    const t = performance.now(), gap = Math.min(400, t - last); last = t; if (ready) return; const next = Math.min(queue[0]?.prio ?? LATE, stove[stove.length - 1]?.job.prio ?? LATE), urgent = next === NOW; if (worker && performance.now() - hired < 2500 && !urgent) return;   // it is still putting its apron on
    const ms = gap * (next <= FIRST ? 0.45 : share); debt = Math.max(0, debt - ms); if (debt > 0 && !urgent) return; const end = t + ms; while (stir() && performance.now() < end); debt = Math.max(0, performance.now() - end);
  };
  /** Cook everything asked for so far, right now. For tests and for the very first moments. */
  B.finish = () => { while (stir()); };

  const entry = (name) => { let s = sounds.get(name); if (!s) { const d = RECIPES[name]; if (!d) return null; s = { d, takes: Array(thin && d.n > 2 && !d.pick ? Math.ceil(d.n / 2) : d.n).fill(null), asked: Array(d.n).fill(false), last: -1 }; sounds.set(name, s); } return s; };
  /** Ask for a sound to be made. Cheap to call again. */
  B.want = (name, prio) => { const s = entry(name); if (!s) return; for (let i = 0; i < s.takes.length; i++) if (!s.asked[i]) { s.asked[i] = true; push({ name, take: i, most: thin ? 24000 : 0 }, (prio ?? (s.d.first ? FIRST : s.d.late ? LATE : NORMAL)) + (i ? MORE : 0)); } };
  /** A take that is ready, or null (and then it is on its way, ahead of the queue). */
  B.get = (name, take) => {
    const s = entry(name); if (!s) return null; const n = s.takes.length; if (take !== undefined) { const b = s.takes[take % n]; if (b) return b; } else { let i = (s.last + 1 + Math.floor(Math.random() * Math.max(1, n - 1))) % n; for (let k = 0; k < n; k++, i = (i + 1) % n) if (s.takes[i] && (i !== s.last || n === 1 || k === n - 1)) { s.last = i; return s.takes[i]; } if (s.last >= 0) return s.takes[s.last]; }
    hurry(name, s, take === undefined ? 0 : take % n); return take !== undefined ? s.takes.find(Boolean) || null : null;
  };
  /** Is it there yet? Does not ask for it. */
  B.ready = (name, take) => { const s = sounds.get(name); return !!s && (take === undefined ? s.takes.some(Boolean) : !!s.takes[take % s.takes.length]); };
  function hurry(name, s, take) {
    B.want(name); const mine = (j) => j.name === name && j.take === take && j.prio !== NOW, q = queue.findIndex(mine); if (q >= 0) { push(queue.splice(q, 1)[0], NOW); return; }
    for (const [i, j] of flying) if (mine(j)) { j.prio = NOW; worker.postMessage({ id: i, prio: NOW }); }
  }
  /** A sentence nobody has said before. done(AudioBuffer | null) */
  B.say = (say, done, prio = NOW) => { const job = { say, done }; push(job, prio); return job; };
  /** An impulse response, made for one particular sample rate. */
  B.room = (room, sr, done) => push({ room, sr, done }, NOW);
  B.cancel = (job) => { job.done = null; let i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); i = stove.findIndex((p) => p.job === job); if (i >= 0) stove.splice(i, 1); };
  B.def = (name) => RECIPES[name];
  return B;
}
