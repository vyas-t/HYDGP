// Racing together: the room panel, and everything a shared race needs on top of the normal one.
import * as THREE from 'three';
import { Room, make, tab, keep, WHY, SITE, LIVE } from './net.js';
import { NetCar, pack, unpack, own } from './netcar.js';
import { MAPS } from './maps.js';
import { defOf } from './design.js';
import { play } from './sfx.js';
import { clamp, fmtTime } from './util.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const SETS = [['laps', 'Laps', [[2, '2'], [3, '3'], [5, '5'], [10, '10']]], ['grid', 'Cars', [[0, 'Only us'], [8, 'Fill to 8'], [14, 'All 14']]], ['diff', 'Rivals', [[0, 'Sleepy'], [1, 'Normal'], [2, 'Mass']]], ['weather', 'Weather', [['dry', 'Dry'], ['rain', 'Rain'], ['change', 'Changing']]], ['time', 'Light', [['dusk', 'Night'], ['picture', 'Day'], ['golden', 'Golden'], ['sunset', 'Sunset'], ['noon', 'Noon']]]];
const SAY = { 'away': 'Not looking', 'off': 'Reconnecting' };

export class Online {
  // G: what the game offers. See main.js
  constructor(G) { this.G = G; this.room = null; this.run = null; this.sendT = 0; this.tagEl = new Map(); this.v3 = new THREE.Vector3(); this.panel(); }
  get inRoom() { return !!this.room; } get active() { return !!this.run?.live; }                       // live: this browser is in the shared race
  drives(k) { return k === this.run?.me || (k[0] === 'b' && this.room?.sim); }
  get grid() { const r = this.run; return r && !r.done ? r : null; }

  // ---------------------------------------------------------------- joining and leaving
  async create(name) { const { code } = await make('room'); return this.join(code, name); }
  join(code, name) {
    return new Promise((ok, no) => {
      this.leave(true); let settled = false; const G = this.G; const room = new Room(code, { name, car: G.opt.car, get look() { return G.look(); } }, {
        room: v => { if (!settled) { settled = true; this.room = room; G.entered(); ok(code); } if (this.room === room) this.view(v); }, bin: b => this.room === room && this.bin(b), say: m => this.room === room && this.G.hear(m), fins: m => this.room === room && this.fins(m), over: m => this.room === room && this.over(m), stop: () => this.room === room && this.cancel(),
        down: () => { if (this.room !== room) return; this.lostT = performance.now(); this.bar(); }, up: () => { if (this.room !== room) return; if (this.lostT) { this.lostT = 0; if (document.hidden) room.send({ t: 'away', v: true }); this.refin(); } this.bar(); },
        gone: why => { if (!settled) { settled = true; no(new Error(why)); return; } if (this.room !== room) return; this.room = null; const racing = this.run; this.run = null; this.clear(); G.left(WHY[why] || WHY.lost, !!racing); } });
    });
  }
  // your own design changed: tell the room, but not for every tap
  wear(s) { if (!this.room) return; clearTimeout(this.wearT); this.wearT = setTimeout(() => { if (this.room && (this.room.me?.look || '') !== s) this.room.send({ t: 'me', look: s }); }, 600); }
  leave(quiet) { const r = this.room; if (!r) return; this.room = null; this.run = null; r.leave(); this.clear(); if (!quiet) this.G.left(''); }
  clear() { $('netbar').classList.remove('on'); $('tags').replaceChildren(); this.tagEl.clear(); this.sig = ''; clearTimeout(this.pre); tab('kbp-run', null); if (!this.room) $('cars').querySelectorAll('.taken').forEach(b => b.classList.remove('taken')); }

  // ---------------------------------------------------------------- every change in the room arrives here
  view(v) {
    const G = this.G, r = this.room, me = r.me; if (!me) return; const before = this.last; this.last = v; G.champ.take(v); if (before) { const a = new Set(before.players.map(p => p.id)), b = new Set(v.players.map(p => p.id)); for (const p of v.players) if (!a.has(p.id)) { play('join'); this.G.toast(`${p.name} joined the room`); } for (const p of before.players) if (!b.has(p.id) && p.id !== r.id) { play('leave'); this.G.toast(`${p.name} left the room`); } if (before.host !== v.host && v.host === r.id) this.G.toast('You are the host now'); }
    if (v.race && v.race.E.some(e => e.k === 'p' + r.id)) { if (this.run?.id !== v.race.id) this.begin(v.race); else { Object.assign(this.run, { lights: v.race.lights, go: v.race.go, endBy: v.race.endBy }); this.fins(v.race); } if (this.run && v.phase === 'race' && this.run.ready && !this.run.live) this.launch(); }
    else if (this.run && !this.run.done && v.phase === 'lobby') setTimeout(() => { if (this.run && !this.run.done && this.run.id === this.run.id && this.room?.view.phase === 'lobby') this.cancel(); }, 600);
    if (v.phase === 'lobby' && !this.run) { if (me.car !== G.opt.car) G.setCar(me.car); this.settle(v.cfg); } if (this.active) this.handover(); this.draw(v); this.bar();
  }
  // follow the host's choices, and load that circuit quietly so the race can start quickly
  settle(c) { const G = this.G, o = G.opt; if (o.map !== c.map) G.picture(c.map); const same = o.map === c.map && o.time === c.time && o.weather === c.weather; Object.assign(o, { map: c.map, laps: c.laps, weather: c.weather, time: c.time, diff: c.diff, mode: 'race' }); if (same && G.ready()) return; clearTimeout(this.pre); this.pre = setTimeout(() => { if (this.room && !this.run) G.prepare(true); }, 1400); }

  // ---------------------------------------------------------------- a race: load, wait for the others, one start for everybody
  async begin(race) {
    clearTimeout(this.pre); const G = this.G, o = G.opt, me = 'p' + this.room.id, mine = race.E.find(e => e.k === me), run = this.run = { ...race, me, live: false, ready: false, done: false, slot: race.E.indexOf(mine) }; Object.assign(o, { map: race.cfg.map, laps: race.cfg.laps, weather: race.cfg.weather, time: race.cfg.time, diff: race.cfg.diff, mode: 'race' }); G.closeAll(); G.stopFilm(); this.bar(); const saved = tab('kbp-run'); run.resume = saved && saved.id === race.id ? saved : null;
    if (mine.car !== o.car) G.setCar(mine.car); const good = await G.prepare(false); if (this.run !== run) return; if (!good) { this.leave(); return; } run.ready = true; this.room.send({ t: 'loaded', id: run.id }); this.bar(); if (this.room.view.phase === 'race') this.launch();
  }
  launch() { const run = this.run; if (!run || run.live || !run.lights) return; run.live = true; this.room.send({ t: 'loaded', id: run.id }); const left = run.lights - this.room.now(); this.bar(); if (left > 5000 && !run.resume) this.G.film(() => { if (this.run === run && !run.done) this.G.go(); }); else this.G.go(run.resume); }
  cancel() { if (!this.run) return; this.run = null; this.G.stopFilm(); this.G.toRoom(); this.bar(); }

  // race time comes from the shared clock. Small differences are eased away, so nothing jumps
  fix(t, grid) { const run = this.run, now = this.room ? this.room.now() : run.lastNow + (performance.now() - run.lastAt); run.lastNow = now; run.lastAt = performance.now(); const want = (now - (grid ? run.lights : run.go)) / 1000, d = want - t; return Math.abs(d) > .25 ? want : t + d * .08; }
  get goT() { return (this.run.go - this.run.lights) / 1000; }
  // computer cars move to another player's browser when their driver leaves or hides the game
  handover() {
    const { race, T } = this.G, sim = this.room.sim; if (!['grid', 'race', 'finish'].includes(race.phase)) return;
    for (const e of race.list) { if (e.me || e.k[0] !== 'b') continue; if (sim && e.car.net) { const n = e.car, lap = n.got ? n.lapOf(T.L) : null; if (lap === null && race.phase !== 'grid') { const far = clamp(race.t * 52 * e.pilot.base - e.slot * 9, 0, T.L * this.run.cfg.laps - 300), c = e.car = own(n, T); if (race.t > 3) { c.reset(far % T.L, T.line[Math.round((far % T.L) / T.ds) % T.n], 40); e.lap = Math.floor(far / T.L); } } else { e.car = own(n, T); e.lap = lap ?? -1; } e.car.hold = race.phase === 'grid'; e.ps = e.car.p.s; e.lt = 0; } else if (!sim && !e.car.net) { const c = e.car, n = new NetCar(T); n.reset(c.p.s, c.p.lat, c.vx); Object.assign(n.b, { x: c.x, z: c.z, yaw: c.yaw, vx: c.vx, vy: c.vy, r: c.r, prog: e.lap * T.L + c.p.s }); n.age = 0; n.got = 1; n.hold = c.hold; e.car = n; } }
  }
  bin(b) { const run = this.run; if (!run?.live) return; const m = unpack(b); if (!m || m.race !== (run.id & 255)) return; const list = this.G.race.list, now = this.room.now() - run.go; for (const d of m.cars) { const e = list.find(x => x.k === d.k); if (e?.car?.net) { d.ms = m.ms; e.car.take(d, (now - m.ms) / 1000); } } }
  // called once per drawn frame while a shared race is on
  frame(dt) {
    const run = this.run, { race, T } = this.G; if (!run?.live || !this.room) return; const on = ['grid', 'race', 'finish'].includes(race.phase) && !run.done, n = performance.now(); if (!on) return;
    const hz = race.phase === 'grid' ? 3 : this.room.view.players.length > 4 ? 12 : 15; if (n - this.sendT >= 1000 / hz - 4) { this.sendT = n; const L = race.list.filter(e => !e.car.net && this.drives(e.k)); if (L.length) this.room.send(pack(L, T.L, run.id, this.room.now() - run.go)); }
    if (race.phase !== 'grid' && n - (this.saveT || 0) > 1000) { this.saveT = n; const p = race.list.find(e => e.me); if (!p.done) tab('kbp-run', { id: run.id, lap: p.lap, s: Math.round(p.car.p.s), pit: this.G.memo?.() || 0 }); } if (n - (this.barT || 0) > 400) { this.barT = n; this.bar(); }
  }
  finished(e) { const run = this.run; if (!run) return; const o = { t: 'fin', id: run.id, k: e.k, ms: Math.round(this.G.race.t * 1000), best: e.best ? Math.round(e.best * 1000) : 0 }; e.done = Math.max(1, o.ms); (run.sent ||= new Map()).set(e.k, o); this.room?.send(o); this.bar(); }
  refin() { const run = this.run; if (run?.sent) for (const o of run.sent.values()) if (!run.fins?.some(f => f.k === o.k)) this.room.send(o); }
  fins(m) { const run = this.run; if (!run) return; run.fins = m.fins; run.endBy = m.endBy; if (run.live) for (const f of m.fins || []) { const e = this.G.race.list.find(x => x.k === f.k); if (!e) continue; if (!e.done && !e.me && f.k[0] === 'p') this.G.toast(`${e.name} finished in ${fmtTime(f.ms / 1000)}`); e.done = f.ms; if (f.best) e.best = f.best / 1000; } this.bar(); }
  over(m) {
    const run = this.run; if (!run || m.race.id !== run.id) return; tab('kbp-run', null); const { race, T } = this.G; if (!run.live || race.phase === 'menu' || race.phase === 'film') { this.cancel(); this.G.toast('That race has finished'); return; }
    run.done = true; this.G.champ.over(m); const L = m.rows.map(r => { const e = race.list.find(x => x.k === r.k); if (!e) return null; e.done = r.ms; e.dnf = !!r.dnf; e.time = r.ms; if (r.best) e.best = r.best / 1000; if (!e.me && e.car.net) e.car = own(e.car, T); return e; }).filter(Boolean); this.bar(); this.G.podium(L); setTimeout(() => { if (this.run === run && this.room) this.view(this.room.view); }, 50);
  }
  home() { this.run = null; this.clear(); if (this.room) { this.sig = ''; this.view(this.room.view); } }

  // ---------------------------------------------------------------- names above the cars, and the line that says what everybody waits for
  tags(cam, w, h) {
    const run = this.run, G = this.G, box = $('tags'), on = run?.live && !run.done && ['grid', 'race', 'finish'].includes(G.race.phase); if (!on) { if (this.tagEl.size) { box.replaceChildren(); this.tagEl.clear(); } return; }
    for (const e of G.race.list) { if (e.me || e.k[0] !== 'p') continue; let t = this.tagEl.get(e.k); if (!t) { t = el('b', '', e.name); t.style.setProperty('--a', e.def.a); box.append(t); this.tagEl.set(e.k, t); } const c = e.car; if (!!c.ghost !== t.inpit) { t.inpit = !!c.ghost; t.classList.toggle('pit', t.inpit); if (c.ghost) G.toast(`${e.name} is in the pits`); } const v = this.v3.set(c.x, (c.y || 0) + 1.55, c.z), d = v.distanceTo(cam.position); v.project(cam); const see = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && d < 260 && e.m.root.visible && d > 4 && e !== G.watched?.(); t.style.opacity = see ? clamp(1.5 - d / 200) : 0; if (see) t.style.transform = `translate(-50%,-100%) translate(${((v.x * .5 + .5) * w).toFixed(1)}px,${((.5 - v.y * .5) * h).toFixed(1)}px) scale(${clamp(1.15 - d / 260, .6, 1).toFixed(2)})`; }
  }
  bar() {
    const b = $('netbar'), run = this.run, r = this.room, v = r?.view; let s = ''; const P = this.G.race.phase, names = L => L.length === 1 ? L[0].name : L.length + ' drivers';
    if (r && this.lostT) s = 'Connection lost. Reconnecting…'; else if (run && v && !run.done) { if (!run.ready) s = ''; else if (v.phase === 'load') { const w = v.players.filter(p => p.racing && p.on && !p.loaded); s = w.length ? `Waiting for ${names(w)} to load the circuit` : 'Everybody is ready'; } else if (run.live && P === 'grid' && run.lights - r.now() > 0) s = `Lights in ${Math.ceil((run.lights - r.now()) / 1000)}`; else if (P === 'finish') { const L = v.players.filter(p => p.racing && !(run.fins || []).some(f => f.k === 'p' + p.id)), t = Math.max(0, Math.ceil((run.endBy - r.now()) / 1000)); s = L.length ? `Waiting for ${names(L)} to finish` + (run.endBy ? `, ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} left` : '') : ''; } }
    if (this.barS !== s) { this.barS = s; if (s) b.textContent = s; b.classList.toggle('on', !!s); }
  }

  // ---------------------------------------------------------------- the glass panel
  panel() {
    const G = this.G; $('rleave').onclick = () => this.leave(); $('rlock').onclick = () => this.room?.send({ t: 'lock', v: !this.room.view.locked }); $('rstart').onclick = () => { if (this.room?.view.phase === 'lobby') this.room.send({ t: 'start' }); }; $('rready').onclick = () => { const m = this.room?.me; if (m) this.room.send({ t: 'me', ready: !m.ready }); };
    $('rcopy').onclick = async () => { const u = this.invite; try { if (matchMedia('(pointer: coarse)').matches && navigator.share) await navigator.share({ title: 'Hyderabad GP', text: `Race with me, room ${this.room.code}`, url: u }); else { await navigator.clipboard.writeText(u); G.toast('Invite link copied'); } } catch (e) { if (e?.name !== 'AbortError') G.toast(u); } };
    $('room').querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { document.body.dataset.tab = b.dataset.tab; this.tabs(); }; }); document.body.dataset.tab = 'room'; this.tabs();
    $('rplayers').onclick = e => { const b = e.target.closest('[data-do]'); if (!b || !this.room) return; const id = +b.dataset.id; if (b.dataset.do === 'more') { this.more = this.more === id ? null : id; this.sig = ''; this.draw(this.room.view); $('rplayers').querySelector(`[data-do=more][data-id="${id}"]`)?.focus(); } else { this.more = null; this.room.send({ t: b.dataset.do, id }); } };
    $('rcfg').onclick = e => { const b = e.target.closest('[data-cfg]'); if (!b || !this.room?.host) return; const k = b.dataset.cfg, v = b.dataset.v; this.room.send({ t: 'cfg', cfg: { ...this.room.view.cfg, [k]: k === 'weather' || k === 'time' ? v : +v } }); };
    document.addEventListener('visibilitychange', () => { this.room?.send({ t: 'away', v: document.hidden }); });
  }
  tabs() { $('room').querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === document.body.dataset.tab)); }
  get invite() { return (LIVE ? location.origin : 'https://' + SITE) + '/?room=' + this.room?.code; }
  draw(v) {
    const sig = JSON.stringify([v.players, v.host, v.locked, v.phase, v.cfg, v.champ, this.more]); if (sig === this.sig) return; this.sig = sig; const r = this.room, host = r.host, me = r.me; $('rcode').textContent = v.code.slice(0, 3) + ' ' + v.code.slice(3); $('rcount').textContent = `Drivers, ${v.players.length} of ${r.max || 8}`; $('rlock').hidden = !host; $('rlock').textContent = v.locked ? 'Unlock room' : 'Lock room'; $('rlock').setAttribute('aria-pressed', v.locked);
    $('rplayers').replaceChildren(...v.players.map(p => { const c = defOf(p.car, p.look), li = el('li', p.id === r.id ? 'me' : ''), sw = el('i'); sw.style.cssText = `--a:${c.a};--b:${c.b}`; const n = el('b', '', p.name), t = el('span', '', `${c.tname} ${c.n}`), s = el('em', p.ready ? 'ok' : '', !p.on ? SAY.off : p.id === v.host ? 'Host' : v.phase !== 'lobby' && p.racing ? 'Racing' : p.away ? SAY.away : p.ready ? 'Ready' : 'Not ready'); const w = el('div'); w.append(n, t); li.append(sw, w, s); if (host && p.id !== r.id) { const b = el('button', 'dots', '⋯'); b.type = 'button'; b.dataset.do = 'more'; b.dataset.id = p.id; b.setAttribute('aria-label', 'Manage ' + p.name); b.setAttribute('aria-expanded', this.more === p.id); li.append(b); if (this.more === p.id) { const m = el('div', 'act'); for (const [d, x] of [['host', 'Make host'], ['kick', 'Remove from room']]) { const q = el('button', 'plain', x); q.type = 'button'; q.dataset.do = d; q.dataset.id = p.id; if (d === 'kick') q.dataset.sfx = 'leave'; m.append(q); } li.append(m); } } return li; }));
    const used = new Set(v.players.filter(p => p.id !== r.id).map(p => p.car)); $('cars').querySelectorAll('[data-car]').forEach(b => b.classList.toggle('taken', used.has(+b.dataset.car))); const box = $('rcfg'), foc = document.activeElement?.dataset?.cfg && [document.activeElement.dataset.cfg, document.activeElement.dataset.v]; box.replaceChildren(); box.className = host ? 'host' : ''; $('rwho').textContent = host ? 'You are the host, so you choose.' : `${v.players.find(p => p.id === v.host)?.name || 'The host'} chooses the race.`;
    const cup = this.G.champ.room(box, v, host, r.id), maps = el('div', 'rmaps'); if (cup) maps.hidden = true; else if (host) MAPS.forEach((m, i) => { const b = el('button'); b.type = 'button'; b.dataset.cfg = 'map'; b.dataset.v = i; b.dataset.sfx = 'pick'; b.setAttribute('aria-pressed', i === v.cfg.map); b.innerHTML = `<svg viewBox="0 0 120 68" aria-hidden="true"><path d="${this.G.outline(m)}"/></svg>`; b.append(el('span', '', m.name)); maps.append(b); }); else { const d = el('div', 'one'); d.innerHTML = `<svg viewBox="0 0 120 68" aria-hidden="true"><path d="${this.G.outline(MAPS[v.cfg.map])}"/></svg>`; d.append(el('b', '', MAPS[v.cfg.map].name)); maps.append(d); } box.append(maps);
    for (const [k, label, O] of SETS) { if (k === 'diff' && v.cfg.grid === 0) continue; const row = el('div', 'row'); row.append(el('span', '', label)); if (host && !this.G.champ.locks(k)) { const g = el('div', 'seg'); for (const [x, y] of O) { const b = el('button', '', y); b.type = 'button'; b.dataset.cfg = k; b.dataset.v = x; b.setAttribute('aria-pressed', v.cfg[k] === x); g.append(b); } row.append(g); } else row.append(el('b', '', O.find(q => q[0] === v.cfg[k])?.[1] || '')); box.append(row); }
    if (foc) box.querySelector(`[data-cfg="${foc[0]}"][data-v="${foc[1]}"]`)?.focus({ preventScroll: true });
    const going = v.phase !== 'lobby', wait = v.players.filter(p => p.id !== v.host && p.on && !p.ready).length; $('rstart').hidden = !host || going; $('rstart').textContent = this.G.champ.button(v); $('rready').hidden = host || going; $('rready').textContent = me.ready ? 'Ready' : "I'm ready"; $('rready').setAttribute('aria-pressed', me.ready); $('rnote').classList.toggle('keep', going); $('rnote').textContent = going ? (this.run && !this.run.done ? '' : 'A race is on. You join the next one.') : host ? (v.players.length < 2 ? 'Share the number, or start alone.' : wait ? `${wait} not ready yet. You can start anyway.` : 'Everybody is ready.') : me.ready ? `Waiting for ${v.players.find(p => p.id === v.host)?.name || 'the host'}, the host, to start the race.` : `Tell the host you are ready. ${v.players.find(p => p.id === v.host)?.name || 'The host'} starts the race.`; $('rstart').classList.toggle('hot', v.players.length > 1 && !wait);
  }
}
