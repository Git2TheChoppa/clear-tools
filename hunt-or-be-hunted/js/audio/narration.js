// The narrator, out loud. Off unless the player asks for it. Uses the page's own reading voice if there is one, else the browser's.
const clean = (t) => String(t).replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();

export function createNarration(G, A) {
  const queue = []; let busy = false, page = null, asked = false, voice = null, serial = 0; const on = () => !!G.save.data.settings.voice, synth = globalThis.speechSynthesis;
  const find = () => { if (asked) return; asked = true; Promise.resolve(globalThis.claude?.use?.('tts')).then((t) => { page = t || null; }).catch(() => { page = null; }); };

  /** The calmest English voice this machine owns. */
  function pick() {
    if (voice || !synth) return voice; const all = synth.getVoices?.() || []; const good = [/daniel/i, /google uk english male/i, /(ryan|george|thomas).*(natural|online)/i, /arthur|oliver|malcolm/i, /natural/i, /en-GB/i];
    const en = all.filter((v) => /^en/i.test(v.lang)); for (const re of good) { const v = en.find((q) => re.test(q.name + ' ' + q.lang)); if (v) return (voice = v); } return (voice = en[0] || null);
  }
  const aloud = (text) => new Promise((done) => {
    const limit = setTimeout(done, 1500 + text.length * 110), end = () => { clearTimeout(limit); done(); };
    const browser = () => { if (!synth) return end(); try { const u = new SpeechSynthesisUtterance(text), v = pick(); if (v) u.voice = v; u.lang = v?.lang || 'en-GB'; u.rate = 0.88; u.pitch = 0.82; u.volume = Math.min(1, G.save.data.settings.master ?? 0.8); u.onend = u.onerror = end; synth.speak(u); } catch { end(); } };
    if (page) page.speak(text, { voice: 'rounded', rate: 0.95, language: 'en' }).then(end, (e) => { if (e?.code === 'unavailable' || e?.code === 'unsupported') page = null; browser(); }); else browser();
  });
  async function next() { if (busy) return; busy = true; const mine = serial; while (queue.length && mine === serial) { const q = queue.shift(); if (q.at > performance.now()) await new Promise((r) => setTimeout(r, q.at - performance.now())); if (mine !== serial || !on() || document.hidden) continue; const secs = 0.6 + q.text.length * 0.07; A.duck('music', 0.32, secs, 0.8); A.duck('bed', 0.6, secs, 0.8); await aloud(q.text); } if (mine === serial) busy = false; }

  const N = {
    say({ text, delay = 0 }) { if (!on()) return; find(); text = clean(text); if (!text) return; if (queue.length > 2) queue.shift(); queue.push({ text, at: performance.now() + delay * 1000 }); next(); },
    stop() { serial++; queue.length = 0; busy = false; try { page?.stop?.(); synth?.cancel?.(); } catch { /* nothing was playing */ } },
    /** The setting was switched. */
    refresh() { if (on()) { find(); pick(); } else N.stop(); },
  };
  if (synth && 'onvoiceschanged' in synth) synth.addEventListener?.('voiceschanged', () => { voice = null; }); return N;
}
