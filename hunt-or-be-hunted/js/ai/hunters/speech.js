// One mouth at a time. Every line a person says goes through this queue, so subtitles never overlap, the important line wins,
// nobody repeats what was just said, and nothing is wasted on a moose too far away to hear it.
import { BANTER } from '../../content/banter.js';
import { WORDS } from './words.js';

/** By manner of speaking: how far it carries (m), how much it matters, how long it may wait for its turn (s), how the voice does it. */
const MANNER = {
  scream: [300, 100, 0.4, 'scream'], alert: [120, 80, 1.2, 'shout'], warn: [120, 74, 0.8, 'shout'], panic: [80, 70, 0.7, 'shout'], shout: [100, 55, 1.4, 'shout'], react: [70, 58, 2.2], aside: [18, 64, 1.5], talk: [46, 40, 2],
  groan: [46, 46, 3, 'groan'], call: [170, 36, 2, 'falsetto'], megaphone: [130, 50, 2, 'megaphone'], whisper: [30, 45, 1.5, 'whisper'], mutter: [30, 20, 1, 'mumble'],
};
const length = (text) => 0.75 + text.length * 0.052;

export function createSpeech(H) {
  const { G } = H, P = G.player, pools = new Map(), used = new Map(); let queue = [], until = 0, now = null, mine = false, talk = null, chatT = 6;
  // Lines spoken by other parts of the game hold the floor too. Idle chatter also waits for the narrator, and for the end of a fight.
  let narrator = 0; G.events.on('say', (e) => { if (!mine) { until = G.real + length(String(e.text)); now = { prio: 60 }; } }); G.events.on('narrate', (e) => { narrator = G.real + (e.delay || 0) + (e.hold || 3.5); });

  /** Everything this person might say about `key`: their own words first, everybody's words if they have none. */
  function pool(a, key) {
    const id = (a.def.persona || a.def.id) + '.' + key; let p = pools.get(id); if (p) return p; const own = [...(a.def.barks?.[key] || []), ...(WORDS[a.def.id]?.[key] || [])];
    p = own.length ? own : (WORDS.any[key] || []); pools.set(id, p); return p;
  }
  /** Something from a list that nobody has said yet, or else one of those that were heard longest ago. */
  function fresh(list) { if (!list?.length) return null; const left = list.filter((t) => !used.has(t)); if (left.length) return G.rng.pick(left); const old = list.slice().sort((p, q) => used.get(p) - used.get(q)); return G.rng.pick(old.slice(0, Math.ceil(old.length / 3))); }

  function speak(q) {
    used.set(q.text, G.real); until = G.real + q.secs; now = q; q.from = G.real; mine = true; G.say(q.a, q.a.wording ? q.a.wording(q.text) : q.text, { kind: q.kind, secs: q.secs }); mine = false;
  }
  const idle = (prio, at) => prio < 28 && (at < narrator + 1 || !!G.hud.fight);
  const S = {
    /** Say this text. opts: {secs, prio, delay, still(): is it worth saying by now}. Returns false if nobody would hear it. */
    say(a, text, manner = 'talk', { secs, prio, delay = 0, still } = {}) {
      const [far, rank, wait, style = 'talk'] = MANNER[manner] || MANNER.talk; if (!text || a.dist > far || idle(prio ?? rank, G.real + delay)) return false; const q = { a, text, kind: style, prio: prio ?? rank, secs: secs ?? length(text), at: G.real + delay, dies: G.real + delay + wait, still };
      if (manner === 'scream') { const gap = now?.kind === 'scream' ? 0.45 - (G.real - now.from) : 0; if (gap <= 0) { speak(q); return true; } q.at += gap; q.dies += gap + 1; q.prio = 200; }
      // Nobody interrupts anybody, except screams, much bigger news, and people interrupting themselves.
      if (!delay && (G.real >= until || q.prio >= (now?.prio ?? 0) + 25 || (now?.a === a && q.prio >= now.prio - 12))) { speak(q); return true; }
      queue.push(q); if (queue.length > 5) queue.sort((p, r) => r.prio - p.prio).length = 5; return true;
    },
    /** Say one of their lines about something: alert, shoot, miss, idle, ... see words.js. */
    line(a, key, manner, opts) { const text = fresh(pool(a, key)); return text ? S.say(a, text, manner, opts) : false; },
    pick: (a, key) => { const t = fresh(pool(a, key)); if (t) used.set(t, G.real); return t || 'AAAAAH'; },
    /** Has this character got words of their own for it? */
    own: (a, key) => !!(a.def.barks?.[key]?.length || WORDS[a.def.id]?.[key]),
    /** Let two people have a conversation, line by line with natural gaps. lines: [[speaker index, text], ...] */
    converse(people, lines) { if (talk) return false; talk = { people, lines, i: 0, gap: 0.2 }; return true; },
    /** Nobody finishes a sentence in mid-air. */
    hush(a) { queue = queue.filter((q) => q.a !== a); if (talk?.people.includes(a)) talk = null; },
    clear() { queue.length = 0; talk = null; until = 0; now = null; chatT = 6; },
    update(dt) {
      if (G.real >= until) now = null;
      if (queue.length) {
        let pick = null; for (const q of queue) { if (q.at > G.real || (now && q.prio < now.prio + 25)) continue; if (!pick || q.prio > pick.prio) pick = q; }
        if (pick) { queue.splice(queue.indexOf(pick), 1); if (!pick.a.removed && (!pick.still || pick.still())) speak(pick); }
        for (let i = queue.length - 1; i >= 0; i--) if (queue[i].dies < G.real || queue[i].a.removed) queue.splice(i, 1);
      }
      if (talk) chat(dt); else if ((chatT -= dt) <= 0) { chatT = 1.5; eavesdrop(); }
    },
  };
  const relaxed = (a) => !a.removed && a.alive && a.stage === 'calm' && a.detect < 0.18;
  function chat(dt) {
    if (!talk.people.every(relaxed)) { talk = null; return; } if (now || G.real < narrator || G.hud.fight || (talk.gap -= dt) > 0) return;
    const [who, text] = talk.lines[talk.i++], a = talk.people[who], b = talk.people[1 - who]; if (a.dist < 60) speak({ a, text, kind: 'talk', prio: 40, secs: length(text) }); a.turnTo = b; b.turnTo = a; talk.gap = 0.3 + G.rng.next() * 0.55; if (talk.i >= talk.lines.length) { talk = null; chatT = 14 + G.rng.next() * 10; }
  }
  /** Two relaxed people close together, near enough to you: let them talk. */
  function eavesdrop() {
    for (const a of H.people) {
      if (!relaxed(a) || a.dist > 42 || a.alone) continue; const b = H.people.find((q) => q !== a && relaxed(q) && !q.alone && Math.hypot(q.pos.x - a.pos.x, q.pos.z - a.pos.z) < 5.5); if (!b) continue;
      const fits = (w, h) => w === null || w === undefined || w === h.def.id || w === h.def.persona; let ok = []; for (const c of BANTER) { const [p, q] = c.who; if (fits(p, a) && fits(q, b)) ok.push([c, a, b]); else if (fits(p, b) && fits(q, a)) ok.push([c, b, a]); }
      if (!ok.length) continue; const own = ok.filter(([c]) => c.who.some(Boolean) && (used.get(c.lines[0][1]) ?? -1e9) < G.real - 200); if (own.length && G.rng.chance(0.65)) ok = own;      // what only these two would say
      const text = fresh(ok.map(([c]) => c.lines[0][1])), [c, x, y] = ok.find(([k]) => k.lines[0][1] === text); S.converse([x, y], c.lines); return;
    }
  }
  return S;
}
