// The daily hunt: which twist is on today, what it does to the day, how long you have kept it up, and what to send to the group chat.
import { RNG, hashStr } from '../core/math.js';
import { person } from '../content/hunters.js';
import { TWISTS } from '../content/twists.js';

const FIRST = Date.UTC(2026, 11, 24), DAY = 864e5, pad = (n) => String(n).padStart(2, '0');
const parts = (date) => date.split('-').map(Number), days = (date) => { const [y, m, d] = parts(date); return Math.round((Date.UTC(y, m - 1, d) - FIRST) / DAY); };
const shift = (date, n) => { const [y, m, d] = parts(date), t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
/** The order of one round through all twists. No twist comes twice in a row, not even across two rounds. */
function round(n) { let a = TWISTS, last = null; for (let i = 0; i <= n; i++) { if (i) { a = new RNG(hashStr('round ' + i)).shuffle(TWISTS); if (a[0] === last) a.push(a.shift()); } last = a[a.length - 1]; } return a; }

export function createDaily(G) {
  const S = G.save, E = G.events, P = G.player;
  const T = {
    /** Today by the player's own calendar: everybody gets a new one at their own midnight. */
    today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    number: (date = T.today()) => Math.max(1, days(date) + 1),
    twist(date = T.today()) { const forced = G.params.get('twist'), n = Math.max(0, days(date)), k = TWISTS.length; return TWISTS.find((t) => t.id === forced) || round(Math.floor(n / k))[n % k]; },
    /** Days in a row, counting today if it is done. 0 once a day was missed. */
    streak() { const s = S.data.streak, d = T.today(); return s && (s.last === d || s.last === shift(d, -1)) ? s.n : 0; },
    done: (date = T.today()) => S.data.daily[date] || null,

    // ---------- words ----------
    /** One line under "Daily hunt" on the title screen. */
    blurb() { const n = T.streak(), best = T.done(); return `${T.twist().name}. ${best ? (n > 1 ? `Done, ${n} days running` : `You got ${best.launched ?? best.hunters} of ${best.of ?? 'them'}`) : n ? `Would be day ${n + 1} in a row` : 'One day only'}`; },
    /** The last seven days, oldest first: {date, on: played it, today}. */
    week() { const d = T.today(), s = S.data.streak; return Array.from({ length: 7 }, (_, i) => { const date = shift(d, i - 6), k = days(date) - days(s?.last || '2000-01-01'); return { date, on: !!T.done(date) || (k <= 0 && k > -(s?.n || 0)), today: i === 6 }; }); },
    /** For the card at the start of the day and the line above the headline. */
    card(run = G.run) { return { title: T.twist(run.daily).name, text: `Daily hunt ${T.number(run.daily)}` }; },
    /** A reason to come back. */
    tomorrow(date = G.run?.daily || T.today()) { return { title: `Tomorrow: ${T.twist(shift(date, 1)).name}`, text: T.streak() > 1 ? `Same valley for everyone. That would make it ${T.streak() + 1} days running.` : 'Same valley for everyone. A new one every midnight.' }; },
    /** What people paste into a group chat. */
    words(day = G.director.day, run = G.run) {
      const list = day?.list || [], up = list.filter((e) => e.status === 'launched').length, st = day?.stats || {}, r = T.done(run.daily), n = T.streak();
      return [`Hunt or be Hunted, daily ${T.number(run.daily)}`, T.twist(run.daily).name, `${G.director.grid(list)} ${up}/${list.length}`, st.best > 1 ? `Furthest: ${st.bestName}, ${st.best.toFixed(1)} m` : 'Nobody left the ground. It is harder than it looks', [r?.tries === 1 ? 'First try' : '', n > 1 ? `${n} days running` : ''].filter(Boolean).join('. ')].filter(Boolean).join('\n');
    },

    // ---------- the day itself ----------
    /** Everybody on today's list, with the name and clothes the twist gives them. Changes the entries. */
    dress(t, list) {
      const n = {}; for (const e of list) {
        const mine = t.cast?.[e.id], c = mine && mine[(n[e.id] = (n[e.id] ?? -1) + 1) % mine.length]; if (!c && t.armed !== false) continue; if (c) delete e.persona; const base = person(e);
        if (c) { e.name = c.name; if (c.title) e.title = c.title; } e.def = { ...base, ...c, id: base.id, outfit: { ...base.outfit, ...c?.outfit }, ...(t.armed === false ? { weapon: 'none' } : {}) };
        if (c?.she) e.def.voice = { ...base.voice, pitch: 200 };
      }
    },
    /** You, the weather and the goose. Runs when the day starts, after the season has had its say about your antlers. */
    apply(t, day) {
      const run = G.run, pr = G.progression; run.size = t.size || 1; if (t.kg) P.mass = t.kg; if (t.rack) { P.antlers.size = t.rack; P.antlers.points = Math.round(8 + t.rack * 11); } if (t.goose) { run.goose = { met: 5, wins: 3, robbed: 0, ally: true }; day.gooseAt = 0.02; }
      G.env.force = t.force ? { ...t.force } : null; G.env.fog = t.fog || 0; if (t.mods) pr.temp.twist = t.mods; pr.syncAntlers(); P.hp = P.maxHp; G.trailcam?.refreshSelf(); E.emit('daily', { twist: t, date: run.daily });
    },
    /** Put the world back the way it was. */
    clear() { G.env.force = null; G.env.fog = 0; },
    /** The day is over, one way or the other. Keeps the best try, counts the tries and the days in a row. */
    keep() {
      const run = G.run, day = G.director.day, pr = G.progression; if (!run?.daily || !day || day.kept) return; day.kept = true; const o = S.data.daily[run.daily], tries = (o?.tries || 0) + 1, launched = day.list.filter((e) => e.status === 'launched').length;
      const v = { respect: pr.respect, best: run.stats.best, bestName: run.stats.bestName, hunters: run.stats.hunters, launched, of: day.list.length, name: run.name, grid: G.director.grid() }; S.data.daily[run.daily] = { ...(!o || v.respect > o.respect ? v : o), tries };
      const ks = Object.keys(S.data.daily).sort(); while (ks.length > 30) delete S.data.daily[ks.shift()];
      const s = (S.data.streak ??= { last: '', n: 0 }); if (s.last !== run.daily) { s.n = s.last === shift(run.daily, -1) ? s.n + 1 : 1; s.last = run.daily; S.record('streak', s.n); } S.flush(); E.emit('daily:done', { date: run.daily, result: v, tries, streak: s.n });
    },
  };
  return T;
}
