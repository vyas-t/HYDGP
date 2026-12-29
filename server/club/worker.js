// Hyderabad GP, the club: players, lap times, daily challenge, friends and Google sign-in.
// Reached only through the website (service binding CLUB, paths /api/s/...). Everything a browser sends is checked here.
// Kept about a player: what they chose to show, their results, and, only if they sign in, Google's account number for them. No email, no real name.
import { LIMITS } from './limits.js';
import { TITLES, HELMETS, FLAGS, levelOf, dayOf, dailyOf } from './clubdata.js';

const DAY = 864e5, ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', HAND = { easy: 'e', real: 'r' }, LAPS = [2, 3, 5, 10], KINDS = ['solo', 'race', 'room', 'daily'], TOP = 50, XPDAY = 6000;
const LAPK = .93, SEGK = .84;                                   // how much quicker than the ideal driver a lap, and any 200 metres of it, may be
const rnd = n => { const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const word = n => Array.from({ length: n }, () => ABC[rnd(ABC.length)]).join('');
const b64u = a => btoa(String.fromCharCode(...a)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const secret = () => b64u(crypto.getRandomValues(new Uint8Array(24))), sha = async s => b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
class Stop extends Error { constructor(why, status = 400) { super(why); this.status = status; } }

// ---------------------------------------------------------------- names everybody can see
const FINE = /harshit|akshit|dikshit|lakshit|fukuda|scunthorpe/g, RUDE = /fuck|shit|bitch|cunt|nigg|fagg|whore|slut|rapist|penis|vagina|dildo|porn|hitler|nazi|chutiy|chootiy|madarch|behench|bhenchod|bhosd|gaand|randi(?!r)|lavd|laud[ae]|lanja|lanjak|dengu(?!e)|denge|modda|puku|gudda|sulli(?!v)|pichalanja|nakoduk|kodaka|erripuk|mutherf|motherf|fuk|phuck/, RUDEW = /^(ass|cock|dick|cum|sex|rape|isis|admin|moderator|official|kys|lund|gand|tits|anus|jihad)$/;
export const rude = s => { const l = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[0134578@$!]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' })[c]), j = l.replace(/[^a-z]/g, '').replace(FINE, ''); return RUDE.test(j) || RUDE.test(j.replace(/(.)\1+/g, '$1')) || l.split(/[^a-z]+/).some(w => RUDEW.test(w)) || RUDEW.test(j) || j === 'mc' || j === 'bc'; };
export const cleanName = v => { const s = (typeof v === 'string' ? v.slice(0, 200) : '').normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} _.\-]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\d{6,}/g, '').replace(/\s+/g, ' ').trim(); return [...s].slice(0, 14).join('').trim(); };
const NICK = ['Kirak', 'Josh', 'Masala', 'Mirchi', 'Turbo', 'Biryani', 'Chai', 'Samosa', 'Rocket', 'Pataka'], NICK2 = ['Rider', 'Anna', 'Akka', 'Racer', 'Pilot', 'Star'];
const nick = () => `${NICK[rnd(NICK.length)]} ${NICK2[rnd(NICK2.length)]}`.slice(0, 14);

// ---------------------------------------------------------------- is this lap possible?
export function lapOk(map, l) {
  const L = LIMITS[map]; if (!L || !l || !Number.isInteger(l.ms) || l.ms < L.ms * LAPK || l.ms > 9e5) return false; const t = l.tr; if (!Array.isArray(t) || Math.abs(t.length - L.n) > 1) return false;
  let p = -1; for (const x of t) { if (!Number.isInteger(x) || x < p || x > l.ms + 5) return false; p = x; } if (t[0] > 1500) return false;
  const n = Math.min(t.length, L.n) - 1; for (let i = 0; i < n; i++) if (t[i + 1] - t[i] < 225) return false;                       // 400 km/h
  for (let i = 0; i + 8 <= n; i++) { let e = 0; for (let k = 0; k < 8; k++) e += L.seg[i + k] * 10; if (t[i + 8] - t[i] < e * SEGK) return false; } return true;
}
const ghostOk = (g, map, hand, ms) => { if (!g || typeof g !== 'object') return ''; const s = JSON.stringify({ v: g.v, map: g.map, hand: g.hand, ms: g.ms, car: g.car, hz: g.hz, d: g.d }); return g.v === 1 && typeof g.map === 'string' && /^[a-z]{3,12}$/.test(g.map) && g.hand === hand && Math.abs(g.ms - ms) <= 20 && int(g.car, 0, 13, -1) >= 0 && int(g.hz, 1, 20, 0) && typeof g.d === 'string' && /^[A-Za-z0-9+/]+=*$/.test(g.d) && s.length <= 20480 ? s : ''; };

// ---------------------------------------------------------------- players
const COLS = 'id, name, num, flag, helmet, title, xp', card = r => ({ id: r.id, name: r.name, num: r.num, flag: r.flag, helmet: r.helmet, title: r.title, lv: levelOf(r.xp) });
const stats = p => ({ r: 0, w: 0, p: 0, l: 0, c: 0, ds: 0, dn: 0, fw: 0, ch: 0, z: 0, k: 0, kd: '', x: 0, xd: '', ...JSON.parse(p.st || '{}') });
const self = p => { const s = stats(p); return { ...card(p), look: p.look, team: p.team, xp: p.xp, code: p.code, google: !!p.sub, stats: { r: s.r, w: s.w, p: s.p, l: s.l, c: s.c, ds: s.ds, dn: s.dn, fw: s.fw, ch: s.ch, z: s.z, k: s.kd >= dayOf(Date.now() - DAY) ? s.k : 0 } }; };
const isOpen = (L, id, p) => { const t = L.find(x => x.id === id); return !!t && t.ok(levelOf(p.xp), stats(p)); };

class Club {
  constructor(req, env, u) { this.req = req; this.env = env; this.db = env.DB; this.u = u; this.cookies = []; this.now = Date.now(); }
  q(s, ...a) { return this.db.prepare(s).bind(...a); }
  cookie(k) { for (const c of (this.req.headers.get('cookie') || '').split(';')) { const [a, b] = c.trim().split('='); if (a === k) return b || ''; } return ''; }
  set(k, v, age, site = 'Lax') { const s = this.u.protocol === 'https:' || site === 'None' ? '; Secure' : ''; this.cookies.push(`${k}=${v}; Path=/api/s; HttpOnly; SameSite=${site}; Max-Age=${age}${s}`); }
  async who() { const t = this.cookie('hs'); if (!t) return null; return this.q('SELECT p.*, s.exp AS sexp, s.h AS sh FROM sessions s JOIN players p ON p.id = s.pid WHERE s.h = ? AND s.exp > ?', await sha(t), this.now).first(); }
  async need() { const p = await this.who(); if (!p) throw new Stop('nobody', 401); return p; }
  async enter(pid) { const t = secret(); await this.q('INSERT INTO sessions (h, pid, exp) VALUES (?, ?, ?)', await sha(t), pid, this.now + 400 * DAY).run(); this.set('hs', t, 400 * 86400); }
  async fresh(sub = null, b = {}) { for (let i = 0; i < 4; i++) { const p = { id: word(10), name: this.name(b.name) || nick(), code: word(7), num: int(b.num, 0, 99, 1 + rnd(99)) }; const r = await this.q('INSERT OR IGNORE INTO players (id, name, num, code, sub, born, seen) VALUES (?, ?, ?, ?, ?, ?, ?)', p.id, p.name, p.num, p.code, sub, this.now, this.now).run(); if (r.meta.changes) return this.q('SELECT * FROM players WHERE id = ?', p.id).first(); } throw new Stop('busy', 503); }
  name(v) { const n = cleanName(v); return n && n !== 'Driver' && !rude(n) ? n : ''; }
  // a player is made the first time somebody races or saves a profile, never by just looking
  async make(b) { let p = await this.who(); if (p) return p; if (!await under(this.env.NEW, 'n' + this.ip)) throw new Stop('slow', 429); p = await this.fresh(null, b); await this.enter(p.id); return p; }
  get ip() { return this.req.headers.get('cf-connecting-ip') || 'local'; }
  today() { return dailyOf(dayOf(this.now)); }

  // ---------------------------------------------------------------- reading
  async me() {
    const p = await this.who(), d = this.today(), o = { me: null, google: !!this.env.GOOGLE_ID, daily: d, ends: Date.parse(d.day + 'T00:00:00Z') - 330 * 6e4 + DAY, now: this.now }; if (!p) return o; if (p.sexp - this.now < 200 * DAY) { this.set('hs', this.cookie('hs'), 400 * 86400); await this.q('UPDATE sessions SET exp = ? WHERE h = ?', this.now + 400 * DAY, p.sh).run(); }
    const [inv, ask, dl] = await this.db.batch([this.q('SELECT i.room, i.at, p.name, p.id FROM invites i JOIN players p ON p.id = i.src WHERE i.dst = ? AND i.at > ?', p.id, this.now - 15 * 6e4), this.q('SELECT COUNT(*) AS n FROM friends WHERE b = ? AND s = 0', p.id), this.q('SELECT ms FROM laps WHERE board = ? AND pid = ?', 'c:' + d.day, p.id)]);
    return { ...o, me: self(p), invites: inv.results, asks: ask.results[0].n, dailyMs: dl.results[0]?.ms || 0 };
  }
  key(b) { const map = int(+b.map, 0, LIMITS.length - 1, -1), h = HAND[b.hand]; if (b.span === 'daily') return 'c:' + this.today().day; if (map < 0 || !h) throw new Stop('board'); return b.span === 'day' ? `d:${dayOf(this.now)}:${map}:${h}` : `a:${map}:${h}`; }
  async board() {
    const b = Object.fromEntries(this.u.searchParams), key = this.key(b), p = await this.who(), F = b.who === 'friends', cols = COLS.split(', ').map(c => 'p.' + c).join(', '); if (F && !p) throw new Stop('nobody', 401);
    let rows = F ? null : hot.get(key); if (!rows || rows.t < this.now - 15e3) {
      const g = key[0] === 'a' ? ', (SELECT 1 FROM ghosts g WHERE g.board = l.board AND g.pid = l.pid) AS gh' : '';
      const r = await (F ? this.q(`SELECT ${cols}, l.ms${g} FROM laps l JOIN players p ON p.id = l.pid WHERE l.board = ? AND (l.pid = ? OR l.pid IN (SELECT b FROM friends WHERE a = ? AND s = 1)) ORDER BY l.ms, l.at LIMIT ${TOP}`, key, p.id, p.id) : this.q(`SELECT ${cols}, l.ms${g} FROM laps l JOIN players p ON p.id = l.pid WHERE l.board = ? ORDER BY l.ms, l.at LIMIT ${TOP}`, key)).all(); rows = { t: this.now, L: r.results.map(x => ({ ...card(x), ms: x.ms, gh: x.gh ? 1 : 0 })) }; if (!F) { if (hot.size > 200) hot.clear(); hot.set(key, rows); }
    }
    let mine = null; if (p) { const i = rows.L.findIndex(x => x.id === p.id); if (i >= 0 && !F) mine = { rank: i + 1, ms: rows.L[i].ms }; const m = await this.q('SELECT ms FROM laps WHERE board = ? AND pid = ?', key, p.id).first(); if (m && (!mine || mine.ms !== m.ms)) mine = { rank: F ? i + 1 : await this.rank(key, m.ms), ms: m.ms }; } return { rows: rows.L, mine, id: p?.id || '' };
  }
  async rank(key, ms) { return (await this.q('SELECT COUNT(*) AS n FROM (SELECT 1 FROM laps WHERE board = ? AND ms < ? LIMIT 3000)', key, ms).first()).n + 1; }
  async ghost() { const b = Object.fromEntries(this.u.searchParams), key = this.key({ ...b, span: 'all' }), r = await this.q('SELECT g.g, p.name FROM ghosts g JOIN players p ON p.id = g.pid WHERE g.board = ? AND g.pid = ?', key, String(b.p || '')).first(); if (!r) throw new Stop('none', 404); return { ghost: JSON.parse(r.g), name: r.name }; }

  // ---------------------------------------------------------------- driving
  // a run is opened when the lights go on. Laps are only taken from an open run, and never faster than real time
  async run(b) {
    const p = await this.make(b), map = int(b.map, 0, LIMITS.length - 1, -1), kind = KINDS.includes(b.kind) ? b.kind : '', h = HAND[b.hand]; if (map < 0 || !kind || !h) throw new Stop('run'); const d = this.today(); if (kind === 'daily' && (d.map !== map || b.hand !== d.hand || b.day !== d.day)) throw new Stop('day');
    const r = { id: word(8), map, h, kind, laps: LAPS.includes(b.laps) ? b.laps : 3, t0: this.now, used: 0, n: 0, day: d.day, fin: 0 }; await this.q('UPDATE players SET run = ?, seen = ? WHERE id = ?', JSON.stringify(r), this.now, p.id).run(); return { run: r.id, id: p.id };
  }
  async save(b) {
    const p = await this.need(); let r; try { r = JSON.parse(p.run); } catch { } if (!r || r.id !== b.run) throw new Stop('run', 409); const s = stats(p), day = dayOf(this.now), before = levelOf(p.xp), was = this.opened(p), gain = [], ranks = {}, W = []; let xp = 0; const add = (n, why) => { if (n > 0) { xp += n; gain.push([why, n]); } };
    const gone = this.now - r.t0 + 2500, hand = r.h === 'e' ? 'easy' : 'real'; const laps = Array.isArray(b.laps) ? b.laps.slice(0, 20) : []; let good = 0, best = null, refused = 0;
    for (const l of laps) { const ms = int(l?.ms, 1000, 36e5, 0); if (!ms || r.used + ms > gone || r.n >= 400) { refused++; continue; } r.used += ms; r.n++; if (!l.tr) { if (ms >= LIMITS[r.map].ms * LAPK) good++; continue; } if (!lapOk(r.map, l)) { refused++; continue; } good++; if (!best || ms < best.ms) best = l; }
    if (good) { s.l += good; add(good * 5, good === 1 ? 'Lap driven' : 'Laps driven'); if (!(s.c & 1 << r.map)) { s.c |= 1 << r.map; add(80, 'New circuit'); } }
    if (best) {
      const boards = [['all', `a:${r.map}:${r.h}`], ['day', `d:${day}:${r.map}:${r.h}`]]; if (r.kind === 'daily' && r.day === day) boards.push(['daily', 'c:' + day]);
      const have = await this.db.batch(boards.map(([, k]) => this.q('SELECT ms FROM laps WHERE board = ? AND pid = ?', k, p.id)));
      for (let i = 0; i < boards.length; i++) { const [n, k] = boards[i], old = have[i].results[0]?.ms; if (old && old <= best.ms) continue; W.push(this.q('INSERT INTO laps (board, pid, ms, at) VALUES (?, ?, ?, ?) ON CONFLICT (board, pid) DO UPDATE SET ms = excluded.ms, at = excluded.at WHERE excluded.ms < laps.ms', k, p.id, best.ms, this.now)); hot.delete(k); ranks[n] = k; if (n === 'all' && old) add(25, 'New personal best');
        if (n === 'daily' && !old) { s.k = s.kd === dayOf(this.now - DAY) ? s.k + 1 : 1; s.kd = day; s.ds = Math.max(s.ds, s.k); s.dn++; add(100, 'Daily challenge'); add(Math.min(5, s.k - 1) * 20, `${s.k} days in a row`); } }
    }
    const f = b.fin; if (f && !r.fin && (r.kind === 'race' || r.kind === 'room')) { const n = int(f.n, 1, 14, 0), pos = int(f.pos, 1, n || 1, 0); if (n && pos && gone >= r.laps * LIMITS[r.map].ms * LAPK && r.n >= 1) { r.fin = 1; s.r++; add(10 * r.laps, 'Race finished'); if (n > 1) { add(Math.round(60 * (n - pos) / (n - 1)), 'Position'); if (pos === 1) { s.w++; add(40, 'Win'); if (r.kind === 'room' && int(f.people, 1, 8, 1) > 1) { s.fw++; add(60, 'Beat your friends'); } } if (pos <= 3 && n >= 4) s.p++; if (pos === n && n >= 4) s.z++; } if (int(f.team, 0, 6, -1) >= 0) p.team = f.team; } }
    if (s.xd !== day) { s.xd = day; s.x = 0; } xp = Math.max(0, Math.min(xp, XPDAY - s.x)); s.x += xp; p.xp += xp; p.st = JSON.stringify(s); W.push(this.q('UPDATE players SET xp = ?, st = ?, run = ?, team = ?, seen = ? WHERE id = ?', p.xp, p.st, JSON.stringify(r), p.team, this.now, p.id)); await this.db.batch(W);
    for (const n in ranks) ranks[n] = await this.rank(ranks[n], best.ms);
    if (best && ranks.all && (p.sub || ranks.all <= 20)) { const g = ghostOk(best.ghost, r.map, hand, best.ms), k = `a:${r.map}:${r.h}`; if (g) await this.q('INSERT INTO ghosts (board, pid, ms, g) VALUES (?, ?, ?, ?) ON CONFLICT (board, pid) DO UPDATE SET ms = excluded.ms, g = excluded.g', k, p.id, best.ms, g).run(); else await this.q('DELETE FROM ghosts WHERE board = ? AND pid = ?', k, p.id).run(); }
    const lv = levelOf(p.xp); return { xp, gain: xp ? gain : [], level: lv, up: lv > before, news: this.opened(p).filter(x => !was.includes(x)), ranks, refused, me: self(p) };
  }
  opened(p) { const l = levelOf(p.xp), s = stats(p); return [...TITLES.filter(t => t.ok(l, s)).map(t => 't:' + t.id), ...HELMETS.filter(t => t.ok(l, s)).map(t => 'h:' + t.id)]; }
  // the end of a championship: once in 20 minutes at most, because the server cannot see it
  async champ(b) { const p = await this.need(), s = stats(p), n = int(b.n, 2, 14, 0), pos = int(b.pos, 1, n || 1, 0); if (!n || !pos || this.now - (s.ct || 0) < 20 * 6e4 || s.r < 2) return { xp: 0, me: self(p) }; const day = dayOf(this.now), was = this.opened(p), before = levelOf(p.xp); s.ct = this.now; if (s.xd !== day) { s.xd = day; s.x = 0; } const xp = Math.max(0, Math.min(Math.round(80 + 170 * (n - pos) / (n - 1)), XPDAY - s.x)); s.x += xp; if (pos === 1) s.ch++; p.xp += xp; p.st = JSON.stringify(s); await this.q('UPDATE players SET xp = ?, st = ? WHERE id = ?', p.xp, p.st, p.id).run(); return { xp, gain: [['Championship', xp]], level: levelOf(p.xp), up: levelOf(p.xp) > before, news: this.opened(p).filter(x => !was.includes(x)), ranks: {}, me: self(p) }; }

  // ---------------------------------------------------------------- profile
  async profile(b) {
    const p = await this.make(b); if (b.name !== undefined) { const n = cleanName(b.name); if (!n) throw new Stop('empty'); if (rude(n)) throw new Stop('rude'); p.name = n; } p.num = int(b.num, 0, 99, p.num); if (b.flag === '' || Object.hasOwn(FLAGS, String(b.flag))) p.flag = b.flag; if (typeof b.look === 'string' && /^[A-Za-z0-9.]{0,40}$/.test(b.look)) p.look = b.look; if (b.helmet !== undefined && isOpen(HELMETS, b.helmet, p)) p.helmet = b.helmet; if (b.title !== undefined && isOpen(TITLES, b.title, p)) p.title = b.title;
    await this.q('UPDATE players SET name = ?, num = ?, flag = ?, look = ?, helmet = ?, title = ?, seen = ? WHERE id = ?', p.name, p.num, p.flag, p.look, p.helmet, p.title, this.now, p.id).run(); hot.clear(); return { me: self(p) };
  }
  async out() { const p = await this.who(); if (p) await this.q('DELETE FROM sessions WHERE h = ?', p.sh).run(); this.set('hs', '', 0); return { ok: 1 }; }
  wipe(id) { return [this.q('DELETE FROM laps WHERE pid = ?', id), this.q('DELETE FROM ghosts WHERE pid = ?', id), this.q('DELETE FROM friends WHERE a = ? OR b = ?', id, id), this.q('DELETE FROM invites WHERE dst = ? OR src = ?', id, id), this.q('DELETE FROM sessions WHERE pid = ?', id), this.q('DELETE FROM states WHERE pid = ?', id), this.q('DELETE FROM players WHERE id = ?', id)]; }
  async remove(b) { const p = await this.need(); if (b.sure !== true) throw new Stop('sure'); await this.db.batch(this.wipe(p.id)); hot.clear(); this.set('hs', '', 0); return { ok: 1 }; }

  // ---------------------------------------------------------------- friends
  async friends() {
    const p = await this.need(), [a, r] = await this.db.batch([this.q(`SELECT ${COLS.split(', ').map(c => 'p.' + c).join(', ')}, p.seen FROM friends f JOIN players p ON p.id = f.b WHERE f.a = ? AND f.s = 1 ORDER BY p.seen DESC LIMIT 100`, p.id), this.q(`SELECT ${COLS.split(', ').map(c => 'p.' + c).join(', ')} FROM friends f JOIN players p ON p.id = f.a WHERE f.b = ? AND f.s = 0 ORDER BY f.at DESC LIMIT 30`, p.id)]);
    return { code: p.code, friends: a.results.map(x => ({ ...card(x), days: Math.floor((this.now - x.seen) / DAY) })), asks: r.results.map(card) };
  }
  // with a friend code (somebody gave it to you) it counts at once. From a leaderboard it is a request
  async friend(b) {
    const p = b.code ? await this.make(b) : await this.need(), o = b.code ? await this.q('SELECT id, name FROM players WHERE code = ?', String(b.code).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 7)).first() : await this.q('SELECT id, name FROM players WHERE id = ?', String(b.id || '')).first(); if (!o) throw new Stop('code', 404); if (o.id === p.id) throw new Stop('self');
    const L = (await this.q('SELECT a, b, s FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', p.id, o.id, o.id, p.id).all()).results; if (L.some(x => x.a === p.id && x.s === 1)) return { name: o.name, state: 'friends' }; if ((await this.q('SELECT COUNT(*) AS n FROM friends WHERE a = ?', p.id).first()).n >= 100) throw new Stop('many');
    const both = !!b.code || L.some(x => x.a === o.id), put = 'INSERT INTO friends (a, b, s, at) VALUES (?, ?, ?, ?) ON CONFLICT (a, b) DO UPDATE SET s = excluded.s'; await this.db.batch(both ? [this.q(put, p.id, o.id, 1, this.now), this.q(put, o.id, p.id, 1, this.now)] : [this.q(put, p.id, o.id, 0, this.now)]); return { name: o.name, state: both ? 'friends' : 'asked' };
  }
  async unfriend(b) { const p = await this.need(), id = String(b.id || ''); await this.q('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', p.id, id, id, p.id).run(); return { ok: 1 }; }
  async newcode() { const p = await this.need(), code = word(7); await this.q('UPDATE players SET code = ? WHERE id = ?', code, p.id).run(); return { code }; }
  async invite(b) { const p = await this.need(), id = String(b.id || ''); if (!/^\d{6}$/.test(b.room)) throw new Stop('room'); if (!await this.q('SELECT 1 FROM friends WHERE a = ? AND b = ? AND s = 1', p.id, id).first()) throw new Stop('friend'); await this.q('INSERT INTO invites (dst, src, room, at) VALUES (?, ?, ?, ?) ON CONFLICT (dst, src) DO UPDATE SET room = excluded.room, at = excluded.at', id, p.id, b.room, this.now).run(); return { ok: 1 }; }

  // ---------------------------------------------------------------- Google sign-in. Only the account number is asked for, and it comes signed, so no key has to be kept here
  async google() {
    const id = this.env.GOOGLE_ID; if (!id) throw new Stop('off', 404); const p = await this.who(), n = secret(); await this.q('INSERT INTO states (n, pid, exp) VALUES (?, ?, ?)', await sha(n), p?.id || '', this.now + 10 * 6e4).run(); this.set('gs', n, 600, 'None');
    return this.go('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: this.u.origin + '/api/s/google/back', response_type: 'id_token', response_mode: 'form_post', scope: 'openid', state: n, nonce: n, prompt: 'select_account' }));
  }
  go(to) { return new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store' } }); }
  async back() {
    const home = w => { this.set('gs', '', 0, 'None'); return this.go('/?signin=' + w); }; let f; try { f = await this.req.formData(); } catch { return home('no'); } const n = this.cookie('gs'), state = String(f.get('state') || ''); if (!n || n !== state) return home('no'); const s = await this.q('DELETE FROM states WHERE n = ? AND exp > ? RETURNING pid', await sha(n), this.now).first(); if (!s) return home('no'); const sub = await verify(String(f.get('id_token') || ''), this.env, n, this.now); if (!sub) return home(f.get('error') === 'access_denied' ? 'off' : 'no');
    const g = s.pid ? await this.q('SELECT * FROM players WHERE id = ?', s.pid).first() : null; let own = await this.q('SELECT * FROM players WHERE sub = ?', sub).first(), how = 'ok';
    if (!own) { if (g && !g.sub) { await this.q('UPDATE players SET sub = ? WHERE id = ?', sub, g.id).run(); own = g; } else { own = await this.fresh(sub); how = 'new'; } } else if (g && g.id !== own.id && !g.sub) { await this.merge(g, own); how = 'joined'; } await this.enter(own.id); return home(how);
  }
  // what a guest did on this device goes to the account: the better lap stays, XP and results add up
  async merge(g, o) {
    const a = stats(g), b = stats(o); for (const k of ['r', 'w', 'p', 'l', 'fw', 'ch', 'z']) b[k] += a[k]; b.c |= a.c; b.ds = Math.max(a.ds, b.ds); b.dn = Math.max(a.dn, b.dn); if (a.kd > b.kd) { b.k = a.k; b.kd = a.kd; } b.x += a.xd === b.xd ? a.x : 0;
    await this.db.batch([this.q('INSERT INTO laps (board, pid, ms, at) SELECT board, ?, ms, at FROM laps WHERE pid = ? ON CONFLICT (board, pid) DO UPDATE SET ms = excluded.ms, at = excluded.at WHERE excluded.ms < laps.ms', o.id, g.id), this.q('INSERT INTO ghosts (board, pid, ms, g) SELECT board, ?, ms, g FROM ghosts WHERE pid = ? ON CONFLICT (board, pid) DO UPDATE SET ms = excluded.ms, g = excluded.g WHERE excluded.ms < ghosts.ms', o.id, g.id),
      this.q('INSERT OR IGNORE INTO friends (a, b, s, at) SELECT ?, b, s, at FROM friends WHERE a = ? AND b <> ?', o.id, g.id, o.id), this.q('INSERT OR IGNORE INTO friends (a, b, s, at) SELECT a, ?, s, at FROM friends WHERE b = ? AND a <> ?', o.id, g.id, o.id), this.q('UPDATE players SET xp = xp + ?, st = ?, look = CASE WHEN look = \'\' THEN ? ELSE look END WHERE id = ?', g.xp, JSON.stringify(b), g.look, o.id), ...this.wipe(g.id)]); hot.clear();
  }
}
const hot = new Map();                                                       // leaderboards just read, for a few seconds
const under = async (rl, key) => { try { return !rl || (await rl.limit({ key })).success; } catch { return true; } };

let keys = null, keysT = 0; async function verify(t, env, nonce, now) {
  try {
    const [h, c, s] = t.split('.'), dec = x => JSON.parse(new TextDecoder().decode(un64(x))), H = dec(h), C = dec(c); if (H.alg !== 'RS256') return ''; const find = () => keys?.find(k => k.kid === H.kid);
    if (!find() && now - keysT > 6e4 || now - keysT > 6 * 36e5) { keysT = now; keys = (await (await fetch(env.JWKS || 'https://www.googleapis.com/oauth2/v3/certs')).json()).keys; } const k = find(); if (!k) return '';
    const K = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', K, un64(s), new TextEncoder().encode(h + '.' + c))) return '';
    return ['https://accounts.google.com', 'accounts.google.com'].includes(C.iss) && C.aud === env.GOOGLE_ID && C.exp * 1000 > now - 6e4 && C.nonce === nonce && typeof C.sub === 'string' && C.sub.length <= 255 ? C.sub : '';
  } catch { return ''; }
}

const GET = new Set(['me', 'board', 'ghost', 'friends', 'google']), POST = new Set(['run', 'save', 'champ', 'profile', 'out', 'remove', 'friend', 'unfriend', 'newcode', 'invite']);
export default {
  async fetch(req, env) {
    const u = new URL(req.url), P = u.pathname.split('/').filter(Boolean), c = new Club(req, env, u), what = P[2], end = r => { for (const k of c.cookies) r.headers.append('set-cookie', k); return r; };
    try {
      if (P[0] !== 'api' || P[1] !== 's') throw new Stop('not found', 404); if (!await under(env.ASK, c.ip)) throw new Stop('slow', 429);
      if (what === 'google' && P[3] === 'back' && req.method === 'POST') return end(await c.back()); if (P.length !== 3) throw new Stop('not found', 404);
      if (req.method === 'GET' && GET.has(what)) { const r = await c[what](); return end(r instanceof Response ? r : json(r)); }
      if (req.method === 'POST' && POST.has(what)) {
        let same = false; try { same = new URL(req.headers.get('origin')).host === u.host; } catch { } if (!same) throw new Stop('origin', 403); if (+req.headers.get('content-length') > 1e5) throw new Stop('big', 413); const t = await req.text(); if (t.length > 1e5) throw new Stop('big', 413); let b; try { b = t ? JSON.parse(t) : {}; } catch { throw new Stop('json'); } if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Stop('json'); return end(json(await c[what](b)));
      }
      throw new Stop('not found', 404);
    } catch (e) { if (e instanceof Stop) return end(json({ error: e.message }, e.status)); console.error(e?.stack || e); return end(json({ error: /exceeded|limit/i.test(e?.message) ? 'full' : 'server' }, 503)); }
  },
  // once a day: yesterday's boards, old sessions, and guests who never came back
  async scheduled(ev, env) {
    const now = Date.now(), q = (s, ...a) => env.DB.prepare(s).bind(...a), old = dayOf(now - 9 * DAY); await env.DB.batch([q("DELETE FROM laps WHERE board >= 'd:' AND board < ?", 'd:' + old), q("DELETE FROM laps WHERE board >= 'c:' AND board < ?", 'c:' + old), q('DELETE FROM sessions WHERE exp < ?', now), q('DELETE FROM states WHERE exp < ?', now), q('DELETE FROM invites WHERE at < ?', now - DAY)]);
    const c = new Club(new Request('https://x/'), env, new URL('https://x/')), L = (await q('SELECT id FROM players WHERE sub IS NULL AND seen < ? LIMIT 40', now - 180 * DAY).all()).results; for (const p of L) await env.DB.batch(c.wipe(p.id));
  }
};
