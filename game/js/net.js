// The live connection: rooms for online races, and the link to a phone. Works only on the public website, which has the server behind it.
const H = location.hostname; export const SITE = 'hydgp.pages.dev', LIVE = H === SITE || H.endsWith('.' + SITE) || H === 'localhost' || H === '127.0.0.1';
const store = (s, k, v) => { try { if (v === undefined) return JSON.parse(s.getItem(k)); if (v === null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch { } return null; };
export const tab = (k, v) => store(sessionStorage, k, v), keep = (k, v) => store(localStorage, k, v);
export const WHY = { none: 'No room has that number. Check it with your friend.', full: 'That room is full. Eight people can race together.', locked: 'The host has locked that room.', kicked: 'The host removed you from that room.', moved: 'This room is open in another tab.', closed: 'That room has closed.', busy: 'That room is busy. Try again in a moment.', slow: 'Too many tries. Wait a minute, then try again.', lost: 'The connection was lost. Check your internet, then join again.', offline: 'Could not reach the game server. Check your internet, then try again.' };

export async function make(kind) { let r; try { r = await fetch('/api/' + kind, { method: 'POST' }); } catch { throw new Error('offline'); } if (r.status === 429) throw new Error('slow'); if (!r.ok) throw new Error('offline'); return r.json(); }

// a WebSocket that comes back by itself after a dropout. on: hello(first) → first message, msg(object), bin(buffer), up(), down(), gone(reason)
export class Wire {
  constructor(path, on, patience = 45e3) { this.url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/' + path; this.on = on; this.patience = patience; this.tries = 0; this.dead = false; this.ok = false; this.lastUp = performance.now(); this.beat = setInterval(() => this.pulse(), 5000); this.back = () => { if (!document.hidden && !this.ok && !this.dead) this.open(); }; addEventListener('online', this.back); document.addEventListener('visibilitychange', this.back); this.open(); }
  open() {
    if (this.dead) return; clearTimeout(this.timer); if (this.ws && this.ws.readyState < 2) { if (this.ws.readyState === 0 && performance.now() - this.began < 8000) return; const o = this.ws; this.ws = null; try { o.close(); } catch { } } this.began = performance.now(); this.opened = 0; let ws; try { ws = this.ws = new WebSocket(this.url); } catch { this.again(); return; } ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (ws !== this.ws) return; this.opened = this.heard = performance.now(); ws.send(JSON.stringify(this.on.hello())); };
    ws.onmessage = e => { if (ws !== this.ws) return; this.heard = performance.now(); if (typeof e.data !== 'string') { this.on.bin?.(e.data); return; } if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'no') { this.end(m.why || 'closed'); return; } if (m.t === 'you') { this.ok = this.everUp = true; this.tries = 0; this.lastUp = performance.now(); this.on.msg(m); this.on.up?.(); return; } this.on.msg(m); };
    ws.onclose = () => { if (ws !== this.ws || this.dead) return; if (this.ok) { this.ok = false; this.lastUp = performance.now(); this.on.down?.(); } this.again(); };
  }
  again() { if (this.dead) return; if (performance.now() - this.lastUp > (this.everUp ? this.patience : 9000)) { this.end(this.everUp ? 'lost' : 'offline'); return; } const w = [250, 700, 1500, 2500, 4000][Math.min(4, this.tries++)]; clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), w); }
  pulse() { if (this.dead) return; const t = performance.now(), q = t - (this.heard || t); if (!this.ws || this.ws.readyState !== 1) { if (this.ws?.readyState === 0 && t - this.began > 9000) this.open(); return; } if (q > 26e3 || !this.ok && t - (this.opened || t) > 8000) { const o = this.ws; this.ws = null; try { o.close(); } catch { } if (this.ok) { this.ok = false; this.lastUp = t; this.on.down?.(); } this.again(); } else if (q > 12e3) this.ws.send('ping'); }
  send(o) { if (this.ok && this.ws?.readyState === 1) { this.ws.send(o instanceof ArrayBuffer ? o : JSON.stringify(o)); return true; } return false; }
  end(why) { if (this.dead) return; this.dead = true; this.ok = false; clearTimeout(this.timer); clearInterval(this.beat); removeEventListener('online', this.back); document.removeEventListener('visibilitychange', this.back); try { this.ws?.close(); } catch { } this.on.gone?.(why); }
  close(bye) { if (this.dead) return; if (bye) this.send(bye); this.on = { hello: () => ({}), msg() { } }; this.end('bye'); }
}

// one room, as this browser sees it. on: room(view), over(result), fins(message), stop(), down(), up(), gone(reason)
export class Room {
  constructor(code, me, on) {
    this.code = code; this.on = on; this.view = null; this.id = null; this.off = 0; this.best = []; const old = tab('kbp-room'); this.token = old && old.code === code ? old.token : ''; let dev = keep('kbp-dev'); if (!dev) keep('kbp-dev', dev = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''));
    this.wire = new Wire(`room/${code}/ws`, { hello: () => ({ t: 'join', name: me.name, car: me.car, look: me.look, token: this.token, dev, keep: this.view ? 1 : 0 }), msg: m => this.take(m), bin: b => on.bin?.(b), up: () => { this.sync(5); on.up?.(); }, down: () => on.down?.(), gone: w => { clearInterval(this.syncer); if (w !== 'lost' && w !== 'offline') tab('kbp-room', null); on.gone?.(w); } }, 45e3); this.syncer = setInterval(() => this.sync(1), 15e3);
  }
  take(m) { if (m.t === 'you') { this.id = m.id; this.max = m.max; if (m.token) { this.token = m.token; tab('kbp-room', { code: this.code, token: m.token }); } return; } if (m.t === 'clock') { const n = performance.now(), rtt = n - m.c; this.best.push([rtt, m.s + rtt / 2 - n]); if (this.best.length > 10) this.best.shift(); this.off = this.best.reduce((a, b) => b[0] < a[0] ? b : a)[1]; this.rtt = rtt; return; } if (m.t === 'room') { if (!this.best.length) this.off = m.now - performance.now(); this.view = m; this.on.room?.(m); return; } this.on[m.t]?.(m); }
  sync(n) { for (let i = 0; i < n; i++) setTimeout(() => this.wire.send({ t: 'clock', c: performance.now() }), i * 160); }
  now() { return performance.now() + this.off; }                                    // the server's clock, in milliseconds
  get me() { return this.view?.players.find(p => p.id === this.id); } get host() { return this.view && this.view.host === this.id; } get sim() { return this.view && this.view.sim === this.id; }
  send(o) { return this.wire.send(o); }
  leave() { tab('kbp-room', null); this.wire.close({ t: 'leave' }); clearInterval(this.syncer); }
}
