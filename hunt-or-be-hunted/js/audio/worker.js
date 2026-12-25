// Cooks sounds away from the main thread. Something that is wanted right now goes in front of whatever is on the stove.
import { cook } from './recipes.js';

const stove = [], bell = new MessageChannel(); let busy = false;
function turn() {
  const end = performance.now() + 6;
  while (stove.length && performance.now() < end) {
    const { id, it } = stove[0]; try { const s = it.next(); if (!s.done) continue; postMessage({ id, ...s.value }, s.value.data.map((c) => c.buffer)); } catch (e) { postMessage({ id, error: String(e?.stack || e) }); } stove.shift();
  }
  if (stove.length) bell.port2.postMessage(0); else busy = false;      // new orders are read between turns
}
bell.port1.onmessage = turn;
onmessage = ({ data: { id, job, now } }) => { const i = now ? stove.findIndex((p) => !p.now) : -1; stove.splice(i < 0 ? stove.length : i, 0, { id, now, it: cook(job) }); if (!busy) { busy = true; turn(); } };
postMessage({ ready: true });
