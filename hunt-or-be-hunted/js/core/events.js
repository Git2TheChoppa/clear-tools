// One global event bus: G.events.on('launch:end', e => ...). Listeners never throw into the game loop.
export class Emitter {
  constructor() { this.map = new Map(); this.log = null; this.fault = (type, e) => console.error(`[event ${type}]`, e); }
  on(type, fn) { let a = this.map.get(type); if (!a) this.map.set(type, (a = [])); a.push(fn); return () => this.off(type, fn); }
  once(type, fn) { const un = this.on(type, (e) => { un(); fn(e); }); return un; }
  off(type, fn) { const a = this.map.get(type); if (a) { const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } }
  emit(type, e = {}) {
    if (this.log) this.log(type, e);
    const a = this.map.get(type); if (!a) return e;
    for (const fn of a.slice()) { try { fn(e); } catch (err) { this.fault(type, err); } }
    return e;
  }
}
