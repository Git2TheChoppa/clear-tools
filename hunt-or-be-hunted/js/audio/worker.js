// Cooks sounds away from the main thread, the most urgent one first. An order that is wanted sooner than the one on the stove pushes it aside.
import { cook } from './recipes.js';

const stove = [], bell = new MessageChannel(); let busy = false;
const put = (p) => { const i = stove.findIndex((q) => q.prio > p.prio); stove.splice(i < 0 ? stove.length : i, 0, p); };
function turn() {
  const end = performance.now() + 6;
  while (stove.length && performance.now() < end) {
    const { id, it } = stove[0]; try { const s = it.next(); if (!s.done) continue; postMessage({ id, ...s.value }, s.value.data.map((c) => c.buffer)); } catch (e) { postMessage({ id, error: String(e?.stack || e) }); } stove.shift();
  }
  if (stove.length) bell.port2.postMessage(0); else busy = false;      // new orders are read between turns
}
bell.port1.onmessage = turn;
/** {id, job, prio} is a new order. Without a job: that one has become more urgent. */
onmessage = ({ data: { id, job, prio } }) => {
  if (job) put({ id, prio, it: cook(job) }); else { const i = stove.findIndex((p) => p.id === id); if (i >= 0) put({ ...stove.splice(i, 1)[0], prio }); }
  if (!busy && stove.length) { busy = true; turn(); }
};
postMessage({ ready: true });
