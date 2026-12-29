// Kill Bill Pitstop, the live part: rooms for online races, and the link between a phone controller and a screen.
// Reached only through the website (a service binding). Everything a browser sends is checked here before it goes on.
import { DurableObject } from 'cloudflare:workers';

const MAPS = [3700, 5600, 5000, 4700, 5000], CARS = 14, MAX = 8, LAPS = [2, 3, 5, 10], WEATHER = ['dry', 'rain', 'change'], TIMES = ['dusk', 'picture', 'golden', 'sunset', 'noon'], GRID = [0, 8, 14];
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', GRACE = 45e3, INTRO = 11500, LIGHTS = 5200, LOAD = 100e3, TAIL = 90e3, RACEMAX = 45 * 60e3, ROOMMAX = 8 * 3600e3, PADWAIT = 10 * 60e3, PADKEEP = 2 * 60e3;
const rnd = n => { const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const secret = () => { const a = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]); };
const roomCode = () => String(100000 + rnd(900000)), padCode = () => Array.from({ length: 6 }, () => ABC[rnd(ABC.length)]).join('');
// a car design is a short row of numbers. What they mean is checked by every browser that shows it
const cleanLook = v => typeof v === 'string' && /^1(\.\d{1,3}){11}$/.test(v) && v.length <= 40 ? v : '';
const str = (v, n) => typeof v === 'string' && v.length <= n ? v : '', int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d;
const cleanName = v => { let s = str(v, 200).normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} _.\-]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim(); return [...s].slice(0, 14).join('').trim() || 'Driver'; };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const say = (ws, o) => { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; } catch { return false; } };
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { } };

export default {
  async fetch(req, env) {
    const u = new URL(req.url), ip = req.headers.get('cf-connecting-ip') || 'local', P = u.pathname.split('/').filter(Boolean); if (P[0] !== 'api') return json({ error: 'not found' }, 404);
    // only pages of this site may open connections
    const o = req.headers.get('origin'); let same = false; try { const h = new URL(o).host; same = h === u.host || h === 'kbpitstop.pages.dev' || h.endsWith('.kbpitstop.pages.dev'); } catch { } if (!same) return json({ error: 'origin' }, 403);
    const under = async (rl, key) => { try { return !rl || (await rl.limit({ key })).success; } catch { return true; } };
    if (req.method === 'POST' && P.length === 2 && (P[1] === 'room' || P[1] === 'pad')) {
      if (!await under(env.MAKE, P[1] + ip)) return json({ error: 'slow' }, 429);
      const ns = P[1] === 'room' ? env.ROOMS : env.PADS; for (let i = 0; i < 6; i++) { const code = P[1] === 'room' ? roomCode() : padCode(), r = await ns.getByName(code).open(code); if (r) return json({ code, ...r }); } return json({ error: 'busy' }, 503);
    }
    if (req.method === 'GET' && P.length === 4 && P[3] === 'ws' && req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      const code = P[2].toUpperCase(); if (P[1] === 'room' ? !/^\d{6}$/.test(code) : P[1] === 'pad' ? !/^[2-9A-HJ-NP-Z]{6}$/.test(code) : true) return json({ error: 'code' }, 400);
      if (!await under(env.JOIN, ip)) return json({ error: 'slow' }, 429); return (P[1] === 'room' ? env.ROOMS : env.PADS).getByName(code).fetch(req);
    }
    return json({ error: 'not found' }, 404);
  }
};

// a small allowance per connection, so nobody can flood a room
class Meter { constructor(rate, burst) { this.r = rate; this.b = this.n = burst; this.t = Date.now(); this.bad = 0; } ok() { const t = Date.now(); this.n = Math.min(this.b, this.n + (t - this.t) / 1000 * this.r); this.t = t; if (this.n < 1) { this.bad++; return false; } this.n--; return true; } }

class Base extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.s = null; this.m = new WeakMap(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get('s') || null; }); }
  keep() { return this.ctx.storage.put('s', this.s); }
  tag(ws) { try { return ws.deserializeAttachment() || {}; } catch { return {}; } }
  meters(ws) { let m = this.m.get(ws); if (!m) this.m.set(ws, m = { bin: new Meter(45, 70), txt: new Meter(8, 30) }); return m; }
  async wake(t) { const a = await this.ctx.storage.getAlarm(); if (a === null || t < a - 200 || a < Date.now() - 1000) await this.ctx.storage.setAlarm(Math.max(t, Date.now() + 200)); }
  async fetch(req) {
    const pair = new WebSocketPair(), [a, b] = Object.values(pair); this.ctx.acceptWebSocket(b); b.serializeAttachment({ t: Date.now() });
    if (!this.s) { say(b, { t: 'no', why: 'none' }); shut(b, 4004, 'none'); } else if (this.ctx.getWebSockets().length > 40) { say(b, { t: 'no', why: 'busy' }); shut(b, 4008, 'busy'); } else await this.wake(Date.now() + 12e3);
    return new Response(null, { status: 101, webSocket: a });
  }
  // strangers who connect and never say who they are
  idle() { const now = Date.now(); let left = false; for (const ws of this.ctx.getWebSockets()) { const a = this.tag(ws); if (a.who === undefined && ws.readyState === 1) { if (now - (a.t || 0) > 11e3) shut(ws, 4001, 'silent'); else left = true; } } return left; }
  read(ws, m) { const k = this.meters(ws), bin = typeof m !== 'string', M = bin ? k.bin : k.txt; if (!M.ok()) { if (M.bad > 400) shut(ws, 4008, 'too fast'); return null; } if (bin) return m.byteLength <= 480 ? m : null; if (m.length > 9000) { shut(ws, 4009, 'too big'); return null; } try { const o = JSON.parse(m); return o && typeof o === 'object' && typeof o.t === 'string' ? o : null; } catch { return null; } }
  async webSocketError(ws) { await this.webSocketClose(ws, 1006, ''); }
}

// ------------------------------------------------------------------ a room: up to eight people, one race at a time
// Championship: a race on each circuit in turn. The score belongs to a car, and a car remembers whose it is, so somebody who drops out finds their points again
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], CUPWAIT = 10 * 60e3, who = p => p.dev || p.token;
export class Room extends Base {
  get cupOn() { const c = this.s?.champ; return !!c && c.round > 0 && c.round < MAPS.length; }
  cup() { const c = this.s.champ; return c ? { round: c.round, n: MAPS.length, done: c.round >= MAPS.length, E: Object.entries(c.E).map(([car, e]) => [+car, e.res.reduce((a, p) => a + (p > 0 ? POINTS[p - 1] || 0 : 0), 0), e.res, e.name]) } : null; }
  newCup() { this.s.champ = { id: rnd(1e9), round: 0, E: {} }; this.s.cfg.map = 0; }
  // the result counts only if a person finished. rows: the finishing order
  scoreCup(r, rows) { const c = this.s.champ; if (!c || r.cup !== c.id || !r.fins.some(f => f.k[0] === 'p')) return; const n = c.round; rows.forEach((w, i) => { const e = c.E[r.E.find(x => x.k === w.k).car]; if (e) e.res[n] = w.dnf ? -(i + 1) : i + 1; }); c.round++; for (const e of Object.values(c.E)) for (let i = 0; i < c.round; i++) e.res[i] ??= 0; if (c.round < MAPS.length) this.s.cfg.map = c.round; }
  async open(code) { if (this.s) return null; const now = Date.now(); this.s = { code, born: now, empty: now, host: null, sim: null, locked: false, phase: 'lobby', cfg: { map: 1, laps: 3, weather: 'dry', time: 'dusk', grid: 14, diff: 1 }, P: {}, ban: [], race: null }; await this.keep(); await this.wake(now + 60e3); return {}; }
  // ---- who is here
  list() { return Object.values(this.s.P); }
  sockets(id) { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && this.tag(w).who === id); }
  all(o, not) { const m = o instanceof ArrayBuffer ? o : JSON.stringify(o); for (const w of this.ctx.getWebSockets()) { const id = this.tag(w).who; if (id !== undefined && id !== not && w.readyState === 1) try { w.send(m); } catch { } } }
  view() { const s = this.s, r = s.race; return { t: 'room', code: s.code, host: s.host, sim: s.sim, locked: s.locked, phase: s.phase, cfg: s.cfg, champ: this.cup(), now: Date.now(), players: this.list().map(p => ({ id: p.id, name: p.name, car: p.car, look: p.look || '', ready: p.ready, on: p.on, away: p.away, loaded: p.loaded, racing: !!(r && r.E.some(e => e.k === 'p' + p.id)) })), race: r && { id: r.id, cfg: r.cfg, E: r.E, lights: r.lights, go: r.go, fins: r.fins, endBy: r.endBy } }; }
  async push(save = true) { this.pick(); if (save) await this.keep(); this.all(this.view()); }
  // one browser drives the computer cars. It moves to somebody else at once if that browser leaves or hides the game
  pick() { const s = this.s, ok = p => p && p.on && !p.away && (s.phase === 'lobby' || s.race?.E.some(e => e.k === 'p' + p.id)); if (!ok(s.P[s.sim]) || (s.P[s.sim] && s.phase === 'race' && !s.P[s.sim].loaded)) { const L = this.list().filter(ok).sort((a, b) => (b.loaded - a.loaded) || (b.id === s.host) - (a.id === s.host) || a.since - b.since); if (L[0]) s.sim = L[0].id; } }
  freeCar(want, me) { const used = new Set(this.list().filter(p => p.id !== me).map(p => p.car)); if (Number.isInteger(want) && want >= 0 && want < CARS && !used.has(want)) return want; for (let i = 0; i < CARS; i++) if (!used.has(i)) return i; return 0; }
  heir() { const L = this.list().filter(p => p.on).sort((a, b) => a.away - b.away || a.since - b.since); return L[0]?.id ?? null; }
  async drop(id) { const s = this.s, p = s.P[id]; if (!p) return; delete s.P[id]; if (s.host === id) s.host = this.heir(); if (!this.list().length) { s.empty = Date.now(); s.host = null; if (s.phase !== 'lobby') { s.phase = 'lobby'; s.race = null; } } await this.push(); await this.advance(); }

  async webSocketMessage(ws, raw) {
    const s = this.s; if (!s) return shut(ws, 4004, 'none'); const m = this.read(ws, raw), a = this.tag(ws); if (!m) return; if (m instanceof ArrayBuffer) return this.cars(ws, a, m);
    if (m.t === 'clock') return say(ws, { t: 'clock', c: +m.c || 0, s: Date.now() }); if (a.who === undefined) return m.t === 'join' ? this.join(ws, m) : undefined;
    const p = s.P[a.who]; if (!p) return shut(ws, 4003, 'gone'); const host = s.host === p.id, r = s.race;
    switch (m.t) {
      case 'leave': shut(ws, 1000, 'bye'); return this.drop(p.id);
      case 'me': { if (m.name !== undefined) p.name = cleanName(m.name); if (m.look !== undefined) p.look = cleanLook(m.look); if (m.car !== undefined && s.phase === 'lobby' && !this.cupOn) p.car = this.freeCar(m.car, p.id) === m.car ? m.car : p.car; if (typeof m.ready === 'boolean' && s.phase === 'lobby') p.ready = m.ready; return this.push(); }
      case 'away': { const v = !!m.v; if (p.away === v) return; p.away = v; return this.push(); }
      case 'loaded': if (s.phase === 'load' && m.id === r?.id) { p.loaded = true; await this.push(); return this.advance(); } if (s.phase === 'race' && m.id === r?.id) { p.loaded = true; return this.push(); } return;
      case 'fin': return this.fin(p, m);
      // a quick reaction: only its number in the game's fixed list, at most one every four seconds
      case 'say': { const now = Date.now(), i = int(m.i, 0, 31, -1); this.said ||= {}; if (i < 0 || !r || now - (this.said[p.id] || 0) < 4000) return; this.said[p.id] = now; return this.all({ t: 'say', id: p.id, i }, p.id); }
      // ---- the host's controls
      case 'cfg': { if (!host || s.phase !== 'lobby' || !m.cfg || typeof m.cfg !== 'object') return; const c = m.cfg, d = s.cfg; s.cfg = { map: int(c.map, 0, MAPS.length - 1, d.map), laps: LAPS.includes(c.laps) ? c.laps : d.laps, weather: WEATHER.includes(c.weather) ? c.weather : d.weather, time: TIMES.includes(c.time) ? c.time : d.time, grid: GRID.includes(c.grid) ? c.grid : d.grid, diff: int(c.diff, 0, 2, d.diff) }; if (s.champ && s.champ.round < MAPS.length) s.cfg.map = d.map; if (this.cupOn) Object.assign(s.cfg, { laps: d.laps, grid: d.grid, diff: d.diff }); return this.push(); }
      case 'champ': if (!host || s.phase !== 'lobby') return; if (m.v) this.newCup(); else s.champ = null; return this.push();
      case 'lock': if (host) { s.locked = !!m.v; return this.push(); } return;
      case 'host': if (host && s.P[m.id]?.on) { s.host = m.id; return this.push(); } return;
      case 'kick': { const q = s.P[m.id]; if (!host || !q || q.id === p.id) return; s.ban = [...s.ban, q.dev, q.net].filter(Boolean).slice(-60); for (const w of this.sockets(q.id)) { say(w, { t: 'no', why: 'kicked' }); shut(w, 4003, 'kicked'); } return this.drop(q.id); }
      case 'start': if (host && s.phase === 'lobby') return this.start(); return;
      case 'end': if (host && s.phase !== 'lobby') { if (s.phase === 'load') { s.phase = 'lobby'; s.race = null; this.all({ t: 'stop' }); return this.push(); } return this.over(); } return;
    }
  }
  async join(ws, m) {
    const s = this.s, now = Date.now(), token = str(m.token, 40), dev = str(m.dev, 40); let p = token && this.list().find(q => q.token === token); const no = why => { say(ws, { t: 'no', why }); shut(ws, 4003, why); };
    if (!p) {
      if (dev && s.ban.includes(dev)) return no('kicked'); const seat = dev && this.cupOn ? Object.entries(s.champ.E).find(([k, e]) => e.who === dev && !this.list().some(q => q.car === +k)) : null; if (s.locked && !seat) return no('locked'); if (this.list().length >= MAX) { const gone = this.list().find(q => !q.on && now - q.lost > 5e3); if (!gone) return no('full'); await this.drop(gone.id); }
      let id = 0; while (s.P[id]) id++; p = s.P[id] = { id, token: secret(), dev, since: now, ready: false, loaded: false, away: false, car: 0, name: '' }; p.car = seat ? +seat[0] : this.freeCar(m.car, id); p.look = cleanLook(m.look); if (this.cupOn && !seat) { const kept = k => !!s.champ.E[k]?.who, used = new Set(this.list().filter(q => q !== p).map(q => q.car)); if (kept(p.car)) for (let i = 0; i < CARS; i++) if (!used.has(i) && !kept(i)) { p.car = i; break; } } p.name = cleanName(m.name); const names = new Set(this.list().filter(q => q !== p).map(q => q.name)); if (names.has(p.name)) { let i = 2; const b = [...p.name].slice(0, 11).join(''); while (names.has(b + ' ' + i)) i++; p.name = b + ' ' + i; }
    } else for (const w of this.sockets(p.id)) if (w !== ws) { say(w, { t: 'no', why: 'moved' }); shut(w, 4005, 'moved'); }
    p.on = true; p.away = false; p.lost = 0; if (s.race && !m.keep) p.loaded = false; ws.serializeAttachment({ who: p.id }); if (s.host === null || !s.P[s.host]) s.host = p.id; s.empty = 0; say(ws, { t: 'you', id: p.id, token: p.token, max: MAX }); await this.push();
  }
  async webSocketClose(ws, code) {
    shut(ws, code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, ''); const s = this.s, id = this.tag(ws).who; if (!s || id === undefined) return; const p = s.P[id]; if (!p || !p.on || this.ctx.getWebSockets().some(w => w !== ws && w.readyState === 1 && this.tag(w).who === id)) return;
    p.on = false; p.lost = Date.now(); p.ready = false; await this.push(); await this.advance(); await this.wake(p.lost + 8e3);
  }

  // ---- a race: everybody loads, the lights go out at one agreed moment, the finishing times come in
  async start() {
    const s = this.s, now = Date.now(), here = this.list().filter(p => p.on); if (!here.length) return; if (s.champ) { if (s.champ.round >= MAPS.length) this.newCup(); s.cfg.map = s.champ.round; } const c = { ...s.cfg }, mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const used = new Set(this.list().map(p => p.car)), bots = mix([...Array(CARS).keys()].filter(i => !used.has(i))).sort((a, b) => s.champ ? !!s.champ.E[b] - !!s.champ.E[a] : 0).slice(0, Math.max(0, c.grid - here.length)), men = mix(here.map(p => ({ k: 'p' + p.id, car: p.car, look: p.look || '', name: p.name }))), half = Math.floor(bots.length / 2), B = bots.map(i => ({ k: 'b' + i, car: i })); const E = [...B.slice(0, half), ...men, ...B.slice(half)];
    if (s.champ) for (const e of E) { const p = e.k[0] === 'p' ? s.P[+e.k.slice(1)] : null, F = s.champ.E; if (!F[e.car] || p && F[e.car].who !== who(p)) F[e.car] = { res: Array(s.champ.round).fill(0), who: p ? who(p) : '', name: '' }; if (p) F[e.car].name = p.name; }
    here.forEach(p => { p.loaded = false; p.ready = false; }); s.phase = 'load'; s.race = { id: rnd(1e9), cup: s.champ?.id, cfg: c, E, loadBy: now + LOAD, lights: 0, go: 0, fins: [], out: [], endBy: 0 }; this.prog = {}; await this.push(); await this.wake(now + LOAD + 100);
  }
  // records of 28 bytes: which car, then where it is. A browser may only move its own car, and the computer cars if it drives them
  cars(ws, a, b) {
    const s = this.s, r = s.race; if (a.who === undefined || s.phase !== 'race' || !r || b.byteLength < 36 || (b.byteLength - 8) % 28) return; const v = new DataView(b); if (v.getUint8(0) !== 1) return; const n = (b.byteLength - 8) / 28; v.setUint8(1, a.who); v.setUint8(2, n); this.prog ||= {}; const seen = new Set(); if (v.getUint8(3) !== (r.id & 255)) return;
    for (let i = 0; i < n; i++) { const o = 8 + i * 28, id = v.getUint8(o), k = id < 100 ? 'p' + id : 'b' + (id - 100); if (seen.has(id) || (id < 100 ? id !== a.who : s.sim !== a.who) || !r.E.some(e => e.k === k)) return; seen.add(id); for (const q of [2, 6, 10]) { const f = v.getFloat32(o + q, true); if (!Number.isFinite(f) || Math.abs(f) > 1e6) return; } this.prog[k] = v.getFloat32(o + 2, true); }
    this.all(b, a.who);
  }
  async fin(p, m) {
    const s = this.s, r = s.race; if (s.phase !== 'race' || !r || m.id !== r.id) return; const k = str(m.k, 4), own = k === 'p' + p.id; if (!(own || k[0] === 'b' && s.sim === p.id) || !r.E.some(e => e.k === k) || r.fins.some(f => f.k === k)) return; const now = Date.now() - r.go, min = r.cfg.laps * MAPS[r.cfg.map] * .88 / 95 * 1000; if (now < min) return;
    let ms = Number.isFinite(m.ms) ? Math.round(m.ms) : now; if (ms > now + 500 || ms < now - 4000) ms = now; ms = Math.max(ms, Math.round(min)); const best = Number.isFinite(m.best) && m.best > MAPS[r.cfg.map] * .88 / 95 * 1000 && m.best <= ms ? Math.round(m.best) : 0; r.fins.push({ k, ms, best }); r.fins.sort((a, b) => a.ms - b.ms); if (own && !r.endBy) { r.endBy = Date.now() + TAIL; await this.wake(r.endBy); } await this.keep(); this.all({ t: 'fins', fins: r.fins, endBy: r.endBy }); await this.advance();
  }
  // move on when everybody who is still here is ready, or has finished
  async advance() {
    const s = this.s, r = s?.race, now = Date.now(); if (!r) return; const men = r.E.filter(e => e.k[0] === 'p').map(e => s.P[+e.k.slice(1)]).filter(p => p && p.on);
    if (s.phase === 'load') { if (men.length && men.every(p => p.loaded) || now >= r.loadBy) { if (!men.length) { s.phase = 'lobby'; s.race = null; return this.push(); } s.phase = 'race'; r.lights = now + INTRO; r.go = r.lights + LIGHTS + 500 + rnd(1300); this.prog = {}; await this.push(); await this.wake(r.go + RACEMAX); } }
    else if (s.phase === 'race') { const left = r.E.some(e => e.k[0] === 'p' && s.P[+e.k.slice(1)] && !r.fins.some(f => f.k === e.k) && (s.P[+e.k.slice(1)].on || now - s.P[+e.k.slice(1)].lost < GRACE)); if (now > r.go && (!left || r.endBy && now >= r.endBy) || now > r.go + RACEMAX) return this.over(); }
  }
  async over() {
    const s = this.s, r = s.race; if (!r) return; const P = this.prog || {}, done = new Set(r.fins.map(f => f.k)), rows = r.fins.map(f => ({ ...f })), rest = r.E.filter(e => !done.has(e.k)).map(e => ({ k: e.k, ms: 0, best: 0, p: P[e.k] ?? -1e9, dnf: e.k[0] === 'p' && !s.P[+e.k.slice(1)]?.on })); rest.sort((a, b) => a.dnf - b.dnf || b.p - a.p); s.phase = 'lobby'; const race = { id: r.id, cfg: r.cfg, E: r.E }; s.race = null; this.list().forEach(p => { p.ready = false; p.loaded = false; }); const all = [...rows, ...rest.map(({ k, dnf }) => ({ k, ms: 0, best: 0, dnf }))], n = s.champ?.round; this.scoreCup(r, all); this.all({ t: 'over', race, rows: all, champ: s.champ && s.champ.round !== n ? this.cup() : null }); await this.push();
  }
  async alarm() {
    const s = this.s, now = Date.now(); if (!s) { this.idle(); return; } let next = this.idle() ? now + 12e3 : Infinity; const at = t => { if (t > now) next = Math.min(next, t); };
    if (!this.list().length && now - s.empty >= (this.cupOn ? CUPWAIT : 55e3) || now - s.born > ROOMMAX) { for (const w of this.ctx.getWebSockets()) { say(w, { t: 'no', why: 'closed' }); shut(w, 4004, 'closed'); } this.s = null; await this.ctx.storage.deleteAll(); return; }
    let moved = false; for (const p of this.list()) if (!p.on) { if (now - p.lost >= GRACE) { await this.drop(p.id); continue; } if (p.id === s.host && now - p.lost >= 7.5e3) { const h = this.heir(); if (h !== null) { s.host = h; moved = true; } } else if (p.id === s.host) at(p.lost + 8e3); at(p.lost + GRACE + 100); }
    if (moved) await this.push(); await this.advance(); const r = s.race; if (r) at(s.phase === 'load' ? r.loadBy + 100 : r.endBy ? r.endBy + 50 : r.go + RACEMAX); if (!this.list().length) at(s.empty + (this.cupOn ? CUPWAIT + 5e3 : 60e3)); at(s.born + ROOMMAX + 1000); if (next < Infinity) await this.ctx.storage.setAlarm(Math.max(next, now + 300));
  }
}

// ------------------------------------------------------------------ one screen and one phone
const FROM_PHONE = new Set(['btn', 'rtc', 'away', 'cfg']), FROM_SCREEN = new Set(['ui', 'buzz', 'rtc']);
export class Pad extends Base {
  async open(code) { if (this.s) return null; const now = Date.now(); this.s = { code, key: secret(), born: now, token: '', seen: now }; await this.keep(); await this.wake(now + PADWAIT + 500); return { key: this.s.key, until: now + PADWAIT }; }
  of(who) { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && this.tag(w).who === who); }
  other(who) { return this.of(who === 'phone' ? 'screen' : 'phone'); }
  async webSocketMessage(ws, raw) {
    const s = this.s; if (!s) return shut(ws, 4004, 'none'); const m = this.read(ws, raw), who = this.tag(ws).who; if (!m) return;
    if (m instanceof ArrayBuffer) { if (who && m.byteLength >= 2 && m.byteLength <= 24) for (const w of this.other(who)) try { w.send(m); } catch { } return; }
    if (who === undefined) return this.hello(ws, m);
    if (m.t === 'unlink') { for (const w of this.ctx.getWebSockets()) if (w !== ws) { say(w, { t: 'no', why: 'unlinked' }); shut(w, 4003, 'unlinked'); } shut(ws, 1000, 'bye'); this.s = null; await this.ctx.storage.deleteAll(); return; }
    if ((who === 'phone' ? FROM_PHONE : FROM_SCREEN).has(m.t) && JSON.stringify(m).length < (m.t === 'rtc' ? 8500 : 700)) for (const w of this.other(who)) say(w, m);
  }
  async hello(ws, m) {
    const s = this.s, now = Date.now(), no = why => { say(ws, { t: 'no', why }); shut(ws, 4003, why); };
    if (m.t === 'screen') { if (str(m.key, 40) !== s.key) return no('none'); for (const w of this.of('screen')) shut(w, 4005, 'moved'); ws.serializeAttachment({ who: 'screen' }); say(ws, { t: 'you', until: s.token ? 0 : s.born + PADWAIT, linked: this.of('phone').length > 0 }); if (this.of('phone').length) for (const w of this.of('phone')) say(w, { t: 'linked' }); return; }
    if (m.t !== 'phone') return; const known = s.token && str(m.token, 40) === s.token; if (!known) { if (s.token) return no('taken'); if (now > s.born + PADWAIT) return no('expired'); if (!this.of('screen').length) return no('none'); s.token = secret(); } for (const w of this.of('phone')) { say(w, { t: 'no', why: 'moved' }); shut(w, 4005, 'moved'); }
    ws.serializeAttachment({ who: 'phone' }); s.seen = now; await this.keep(); say(ws, { t: 'you', token: s.token, linked: this.of('screen').length > 0 }); for (const w of this.of('screen')) say(w, { t: 'linked' });
  }
  async webSocketClose(ws, code) { shut(ws, code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, ''); const who = this.tag(ws).who; if (!this.s || !who || this.of(who).some(w => w !== ws)) return; for (const w of this.other(who)) say(w, { t: 'lost' }); this.s.seen = Date.now(); await this.keep(); await this.wake(Date.now() + PADKEEP); }
  async alarm() { const s = this.s, now = Date.now(); if (!s) { this.idle(); return; } let next = this.idle() ? now + 12e3 : Infinity; const scr = this.of('screen').length, ph = this.of('phone').length; const dead = !s.token ? now >= s.born + PADWAIT : !scr && !ph ? now - s.seen >= PADKEEP - 500 : now - s.born > ROOMMAX; if (dead) { for (const w of this.ctx.getWebSockets()) { say(w, { t: 'no', why: 'expired' }); shut(w, 4004, 'expired'); } this.s = null; await this.ctx.storage.deleteAll(); return; } next = Math.min(next, !s.token ? s.born + PADWAIT + 500 : !scr && !ph ? s.seen + PADKEEP : s.born + ROOMMAX + 1000); await this.ctx.storage.setAlarm(Math.max(next, now + 300)); }
}
