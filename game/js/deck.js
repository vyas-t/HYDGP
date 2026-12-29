// The driving controls for a thumb on each side: wheel, pedals, buttons and the race display.
// The phone controller page and the game itself (when it is played on a phone) both use this one.
import { left, RING, show as showTyre, place as placeTyre } from './tyres.js';
import { Says } from './react.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), NS = 'http://www.w3.org/2000/svg';
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
export const clock = t => { if (t == null || !(t >= 0)) return '–:––.–––'; const ms = Math.floor(t * 1000 + .5), m = Math.floor(ms / 60000); return `${m}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
// TURN: how far the wheel is seen to turn at full lock. RIM: how far a thumb has to go round the rim for that
const TURN = 170, RIM = 78, LEDS = 9;
// a time with its thousandths dimmed
export const timed = (n, v) => { if (!n.ms) { const a = document.createTextNode(''), b = el('span', 'ms'); n.replaceChildren(a, b); n.ms = [a, b]; } const i = v.lastIndexOf('.'); n.ms[0].data = i < 0 ? v : v.slice(0, i); n.ms[1].textContent = i < 0 ? '' : v.slice(i); };
const I = {
  view: '<path d="M6 9.5h9v7H6zM15 12l4-2.2v6.4L15 14z"/><path d="M4.5 19.4c2 1.3 4.6 2 7.5 2s5.500-.7 7.500-2M17.200 21.900l2.500-2.500-3.300-1.200"/>',
  back: '<path d="M12 20V6M6.500 11.500 12 6l5.500 5.500"/><path d="M5 3h14"/>', reset: '<path d="M5.200 9A7.500 7.500 0 1 1 4.500 13.500"/><path d="M4.500 4.500V9.200H9.200"/>', horn: '<path d="M4 10v4h3l9 4.500v-13L7 10zM19 9.500c.9 1.500.9 3.500 0 5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', wing: '<path d="M3 8h18M5 13h14M6 8v9M18 8v9"/>', pause: '<path d="M9 6v12M15 6v12"/>', say: '<path d="M4 5h16v11h-8l-4.500 4v-4H4z"/><path d="M8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01"/>', gear: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.300"/><circle cx="8.500" cy="17" r="2.300"/>', left: '<path d="M19 12H5M11 6l-6 6 6 6"/>', right: '<path d="M5 12h14M13 6l6 6-6 6"/>'
};
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const HTML = `
<div class="d-tower pane"><div class="hd"><span>Pos</span><span>Driver</span><span>Gap</span></div><ol></ol></div>
<div class="d-map pane"><div class="hd"><b></b><span></span></div><svg viewBox="0 0 240 140" aria-hidden="true"><path class="edge"/><path class="todo"/><path class="done" pathLength="1000"/><path class="line"/><g class="tyre" style="display:none">${RING}</g><g class="num"></g><g class="cars"></g><circle class="me" r="7"/></svg></div>
<div class="d-lap pane"><b class="n"></b><p class="now"><span>This lap</span><b></b></p><p class="best"><span>Best lap</span><b></b></p><p class="delta"><span>Delta</span><b></b></p></div>
<div class="d-steer" aria-label="Steering wheel"><button type="button" class="arr" data-dir="-1" aria-label="Steer left">${ico('left')}</button><div class="d-wheel"><div class="turn"><img src="./img/wheel.webp" alt="" draggable="false">${Array.from({ length: 9 }, (_, i) => { const a = (122 - i * 8) * Math.PI / 180; return `<i class="${['lg', 'lg', 'lg', 'lg', 'ly', 'ly', 'lr', 'lr', 'lr'][i]}" style="left:${(50 + 24.7 * Math.cos(a)).toFixed(2)}%;top:${(50 - 24.7 * Math.sin(a)).toFixed(2)}%"></i>`; }).join('')}</div><div class="hub"><b class="g">N</b><span class="v">0</span><small>km/h</small></div></div><button type="button" class="arr" data-dir="1" aria-label="Steer right">${ico('right')}</button></div>
<div class="d-mid"><button type="button" data-hold="back">${ico('back')}<span>Look back</span></button><button type="button" data-once="reset">${ico('reset')}<span>Reset car</span></button><button type="button" data-once="horn">${ico('horn')}<span>Horn</span></button><button type="button" class="man" data-once="down">${ico('down')}<span>Gear −</span></button><button type="button" class="man" data-once="up">${ico('up')}<span>Gear +</span></button><button type="button" class="man" data-once="aero">${ico('wing')}<span>Wings</span></button></div>
<button type="button" class="d-boost round"><svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="45"/><circle class="lvl" r="45" pathLength="100" transform="rotate(-90)"/></svg><b>Boost</b><span></span></button>
<button type="button" class="d-view round" data-once="view">${ico('view')}<b>View</b></button>
<div class="d-feet"><div class="ped brake" data-ped="brk"><span>Brake</span><div><img src="./img/brake.webp" alt="" draggable="false"><img class="lit" src="./img/brake.webp" alt="" draggable="false"><b>0%</b></div></div><div class="ped gas" data-ped="thr"><span>Gas</span><div><img src="./img/gas.webp" alt="" draggable="false"><img class="lit" src="./img/gas.webp" alt="" draggable="false"><b>0%</b></div></div></div>
<div class="d-foot"><span class="bt">Battery <b></b></span><span class="ot">Overtake</span><span class="wg">Wings</span></div>
<div class="d-sys"><button type="button" class="say" aria-label="Quick reactions" aria-expanded="false">${ico('say')}</button><button type="button" class="set" aria-label="Setup">${ico('gear')}</button><button type="button" class="stop" data-once="pause" aria-label="Pause">${ico('pause')}</button></div>`;

export class Deck {
  // on: once(name), setup(), feel(ms)
  constructor(root, on) {
    this.root = root; this.on = on; root.classList.add('deck'); root.innerHTML = HTML; this.S = { steer: 0, thr: 0, brk: 0, boost: false, back: false, analog: true }; this.set = { steer: 'slide', sens: 1, auto: false }; this.d = 0; this.held = null; this.dir = 0; this.latch = false; this.was = {}; this.laps = null; this.rel = [];
    const q = s => root.querySelector(s); this.q = q; this.turn = q('.turn'); this.hubs = root.querySelectorAll('b.g'); this.vs = root.querySelectorAll('.v'); this.wl = [...root.querySelectorAll('.turn i')]; this.steering(q('.d-steer')); this.feet(q('.d-feet')); this.buttons(); if (on.say) this.says = new Says(root, q('.say'), on.say);
    let t0 = performance.now(); const loop = t => { requestAnimationFrame(loop); const dt = Math.min(.05, (t - t0) / 1000); t0 = t; if (root.offsetParent !== null || root.getClientRects().length) this.frame(dt); }; requestAnimationFrame(loop);
  }
  put(k, n, v) { if (this.was[k] === v) return; this.was[k] = v; if (n.forEach) n.forEach(e => { e.textContent = v; }); else if (k === 't' || k === 'best') timed(n, v); else n.textContent = v; }
  flag(n, v) { v = !!v; if (this.was['.' + n] !== v) { this.was['.' + n] = v; this.root.classList.toggle(n, v); } }
  options(o) { Object.assign(this.set, o); for (const m of ['slide', 'btn', 'tilt']) this.root.classList.toggle('m-' + m, this.set.steer === m); this.root.classList.toggle('m-auto', !!this.set.auto); this.root.style.setProperty('--k', { small: .8, large: 1.3 }[this.set.size] || 1); if (this.set.steer !== 'tilt') this.d = 0; }
  // everything let go: on pause, on a lost connection, when the phone is put away
  rest() { this.rel.forEach(f => f()); this.held = null; this.dir = 0; this.d = 0; this.latch = false; this.says?.hide(); Object.assign(this.S, { steer: 0, thr: 0, brk: 0, boost: false, back: false }); this.flag('boosting', false); }

  // ---------------------------------------------------------------- the wheel
  // Two ways to hold it, picked by how the thumb first moves. Along the rim: the wheel turns with the thumb, like a real one. Sideways, from anywhere: slide right to go right.
  steering(z) {
    const w = this.q('.d-wheel'); let id = null, how = '', x0 = 0, y0 = 0, a0 = 0, px = 0, c = null; const R = () => clamp(w.clientWidth * .36, 50, 84) / this.set.sens, full = () => RIM / this.set.sens; let RL = 60, RR = 60;
    const end = () => { if (id === null) return; id = null; this.held = null; w.classList.remove('grab'); }; this.rel.push(end);
    z.addEventListener('pointerdown', e => { if (e.target.closest('.arr')) return; e.preventDefault(); if (this.set.steer === 'tilt') { this.center(); return; } if (this.set.steer === 'btn' || id !== null) return; id = e.pointerId; z.setPointerCapture?.(id); const r = w.getBoundingClientRect(); c = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r: r.width / 2 }; x0 = px = e.clientX; y0 = e.clientY; how = ''; this.held = this.d; /* full left is always inside the screen, however close to the edge the thumb starts */ RR = R(); RL = Math.min(RR, Math.max(26, (x0 - 10) * .9)); w.classList.add('grab'); this.on.feel?.(8); });
    z.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const x = e.clientX, y = e.clientY;
      if (!how) { const dx = x - x0, dy = y - y0, l = Math.hypot(dx, dy); if (l < 5) return; const rx = x0 - c.x, ry = y0 - c.y, rr = Math.hypot(rx, ry) || 1, along = Math.abs(dx * -ry + dy * rx) / (l * rr), low = ry > rr * .8; how = rr > c.r * .55 && rr < c.r * 1.35 && along > .82 && !low ? 'rim' : 'slide'; a0 = Math.atan2(ry, rx); px = x0; }
      if (how === 'rim') { const a = Math.atan2(y - c.y, x - c.x); let k = a - a0; k = Math.atan2(Math.sin(k), Math.cos(k)); if (Math.hypot(x - c.x, y - c.y) > c.r * .22) { this.held = clamp(this.held + k * 180 / Math.PI / full(), -1, 1); a0 = a; } } else { this.held = clamp(this.held + (x - px) / (this.held + (x - px) / RR < 0 ? RL : RR), -1, 1); } px = x;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(t, e => { if (e.pointerId === id) end(); });
    const down = new Map(); this.rel.push(() => { down.clear(); z.querySelectorAll('.arr').forEach(b => b.classList.remove('on')); }); const sum = () => { this.dir = clamp([...down.values()].reduce((a, b) => a + b, 0), -1, 1); };
    z.querySelectorAll('.arr').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); down.set(e.pointerId, +b.dataset.dir); b.classList.add('on'); this.on.feel?.(8); sum(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (down.delete(e.pointerId)) { b.classList.remove('on'); sum(); } }); });
  }
  // tilt: works out which way is up from the motion sensors, whatever way round the phone is held
  async askTilt() { this.tilting ||= (addEventListener('deviceorientation', e => { if (e.beta == null) return; const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180; this.lean = Math.asin(clamp(ux * -Math.cos(a) + uy * Math.sin(a), -1, 1)); if (!this.sensed) { this.sensed = true; this.center(true); } }), true); try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return 'Tilt is not allowed on this phone.'; } catch { return 'Tilt is not allowed on this phone.'; } for (let i = 0; i < 15 && !this.sensed; i++) await new Promise(r => setTimeout(r, 100)); return this.sensed ? '' : 'This phone does not share its tilt.'; }
  center(quiet) { this.zero = clamp(this.lean || 0, -.6, .6); if (!quiet) this.on.feel?.(20); }

  // ---------------------------------------------------------------- the pedals
  // The top half of a pedal is flat to the floor, lower down is gentler. A thumb can roll from one pedal to the other without lifting.
  feet(z) {
    const P = [...z.querySelectorAll('.ped')], who = new Map(), lvl = { thr: 0, brk: 0 }, near = x => { let b = P[0], d = 1e9; for (const p of P) { if (!p.offsetWidth) continue; const r = p.getBoundingClientRect(), k = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; if (k < d) { d = k; b = p; } } return b; };
    const sum = () => { for (const p of P) { const k = p.dataset.ped; let v = 0; for (const o of who.values()) if (o.k === k) v = Math.max(v, o.v); if (lvl[k] !== v) { lvl[k] = this.S[k] = v; p.classList.toggle('on', v > 0); p.style.setProperty('--v', v.toFixed(2)); p.querySelector('b').textContent = Math.round(v * 100) + '%'; } } }; this.rel.push(() => { who.clear(); sum(); });
    const put = (e, first) => { const p = near(e.clientX), r = p.lastElementChild.getBoundingClientRect(), k = p.dataset.ped, o = who.get(e.pointerId); if (o && o.k !== k || first) this.on.feel?.(k === 'brk' ? 14 : 9); who.set(e.pointerId, { k, v: clamp(.34 + (r.bottom - e.clientY) / r.height * 1.32, .34, 1) }); if (k === 'brk') this.latch = false; sum(); };
    z.addEventListener('pointerdown', e => { e.preventDefault(); z.setPointerCapture?.(e.pointerId); put(e, true); }); z.addEventListener('pointermove', e => { if (who.has(e.pointerId)) put(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(t, e => { if (who.delete(e.pointerId)) sum(); });
  }
  buttons() {
    const r = this.root; r.querySelectorAll('button').forEach(b => { b.dataset.sfx = ''; }); r.querySelectorAll('[data-once]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); this.on.feel?.(14); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); this.on.once(b.dataset.once); }));
    r.querySelectorAll('[data-hold]').forEach(b => { const k = b.dataset.hold, stop = () => { this.S[k] = false; b.classList.remove('on'); }; this.rel.push(stop); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); this.S[k] = true; b.classList.add('on'); this.on.feel?.(10); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, stop); });
    // boost: hold it, or tap once to keep it on until the battery is empty, the brake is pressed, or a second tap
    const b = this.q('.d-boost'); let at = 0, off = false, hold = false; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); at = performance.now(); off = this.latch; this.latch = false; hold = true; this.press = !off; this.on.feel?.(18); }); const up = () => { if (!hold) return; hold = false; this.press = false; if (!off && performance.now() - at < 260) this.latch = true; }; this.rel.push(() => { hold = false; this.press = false; }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    this.q('.set').addEventListener('click', () => this.on.setup?.());
  }

  // ---------------------------------------------------------------- every picture
  frame(dt) {
    const S = this.S, m = this.set.steer; let d = this.d;
    if (m === 'tilt' && this.sensed) { const k = clamp((this.lean - this.zero) / (.50 / this.set.sens), -1, 1); d = Math.abs(k) < .035 ? 0 : Math.sign(k) * (Math.abs(k) - .035) / .965; }
    else if (this.dir) { const go = this.dir * dt / (d * this.dir < 0 ? .10 : .24) * Math.sqrt(this.set.sens); d = clamp(d + go, -1, 1); }
    else if (this.held != null) d = this.held;
    else { d *= Math.exp(-dt / .045); if (Math.abs(d) < .012) d = 0; }
    this.d = d; S.steer = Math.sign(d) * Math.abs(d) ** 1.25; const a = (d * TURN).toFixed(1); if (this.was.a !== a) { this.was.a = a; this.turn.style.transform = `rotate(${a}deg)`; }
    if (this.latch && this.batt <= 1) this.latch = false; S.boost = !!(this.press || this.latch); this.flag('boosting', S.boost); if (this.lapT != null && !this.frozen) this.put('t', this.now ||= this.q('.now b'), clock(this.lapT + (performance.now() - this.lapAt) / 1000));
  }
  // d: speed, gear, revs, battery and lap, as sent by the game
  show(d) {
    const q = this.q; this.put('sp', this.vs, String(d.sp | 0)); this.put('g', this.hubs, String(d.g).slice(0, 1)); this.batt = d.b | 0; const n = Math.round(clamp(((d.r | 0) - 44) / 54) * LEDS); if (this.was.n !== n) { this.was.n = n; this.wl.forEach((e, i) => e.classList.toggle('lit', i < n)); } this.flag('shift', (d.r | 0) > 97);
    this.put('lap', q('.d-lap .n'), d.of ? `Lap ${d.lap | 0} / ${d.of | 0}` : `Lap ${d.lap | 0}`); this.lapT = +d.lt >= 0 ? +d.lt : 0; this.lapAt = performance.now(); this.frozen = !(+d.lt > 0); if (this.frozen) this.put('t', this.now ||= q('.now b'), clock(0)); this.put('best', q('.best b'), clock(d.bl || null)); const dl = d.d; this.put('delta', q('.delta b'), typeof dl === 'number' ? (dl < 0 ? '−' : '+') + Math.abs(dl).toFixed(3) : '–'); this.flag('ahead', dl < 0); const ty = d.ty > 0 ? Math.min(100, d.ty | 0) : 0; if (this.was.ty !== ty) { this.was.ty = ty; showTyre(q('.tyre'), ty); } this.flag('behind', dl > 0);
    this.put('b', q('.bt b'), this.batt + '%'); this.put('b2', q('.d-boost span'), this.batt + '%'); if (this.was.lv !== this.batt) { this.was.lv = this.batt; q('.lvl').style.strokeDasharray = this.batt + ' 200'; } this.flag('open', d.w === 2); this.flag('canopen', d.w === 1); this.flag('chase', d.o); this.flag('manual', d.man);
    if (d.pg != null) { const p = clamp(d.pg / 1000); this.put('pg', q('.d-map .hd span'), `${Math.round(p * 100)}%`); this.place(p); }
  }
  // rows: [place, number, name, colour, gap, me]; cars: how far round everyone else is, 0 to 999
  tower(rows, cars) {
    const ol = this.q('.d-tower ol'); while (ol.children.length < rows.length) { const li = el('li'); li.append(el('b'), el('i'), el('span'), el('em')); ol.append(li); } [...ol.children].forEach((li, i) => { const r = rows[i]; li.hidden = !r; if (!r) return; const key = r.join('|'); if (li.dataset.k === key) return; li.dataset.k = key; const c = li.children; c[0].textContent = r[0]; c[1].textContent = '#' + r[1]; c[1].style.color = /^#[0-9a-f]{6}$/i.test(r[3]) ? r[3] : ''; c[2].textContent = r[2]; c[3].textContent = r[4]; li.classList.toggle('me', !!r[5]); }); this.flag('solo', rows.length < 2);
    if (!this.pts) return; const g = this.q('.cars'); while (g.children.length < cars.length) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 3.6); g.append(c); } while (g.children.length > cars.length) g.lastChild.remove(); cars.forEach((v, i) => { const p = this.at(v / 1000), c = g.children[i]; c.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; });
  }
  // pts: the circuit as [x, y] in a 240 by 140 box, evenly spaced from the line; corners: how far round each one is
  circuit(name, pts, corners) {
    const key = name + pts.length; if (this.was.map === key) return; this.was.map = key; this.pts = pts; placeTyre(this.q('.tyre'), pts, 1.3); const s = 'M' + pts.map(p => p.join(' ')).join('L') + 'Z', q = this.q; q('.d-map .hd b').textContent = name; for (const c of ['.edge', '.todo', '.done']) q('.d-map ' + c).setAttribute('d', s); const a = pts[0], b = pts[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * 7, ny = (b[0] - a[0]) / l * 7; q('.d-map .line').setAttribute('d', `M${a[0] + nx} ${a[1] + ny}L${a[0] - nx} ${a[1] - ny}`);
    let mx = 0, my = 0; pts.forEach(p => { mx += p[0] / pts.length; my += p[1] / pts.length; }); const g = q('.num'); g.replaceChildren(...corners.map((v, i) => { const p = this.at(v / 1000), o = this.at(v / 1000 + .012), n = this.at(v / 1000 - .012), tx = o[0] - n[0], ty = o[1] - n[1], k = Math.hypot(tx, ty) || 1; let ox = -ty / k, oy = tx / k; if (ox * (p[0] - mx) + oy * (p[1] - my) < 0) { ox = -ox; oy = -oy; } const t = document.createElementNS(NS, 'text'); t.setAttribute('x', (p[0] + ox * 11).toFixed(1)); t.setAttribute('y', (p[1] + oy * 10 + 3.6).toFixed(1)); t.textContent = i + 1; return t; }));
  }
  at(f) { const P = this.pts, k = ((f % 1) + 1) % 1 * P.length, i = Math.floor(k), a = P[i % P.length], b = P[(i + 1) % P.length], t = k - i; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  place(p) { if (!this.pts) return; const a = this.at(p); this.q('.d-map .me').style.transform = `translate(${a[0].toFixed(1)}px,${a[1].toFixed(1)}px)`; this.q('.done').style.strokeDasharray = `${Math.round(p * 1000)} 2000`; }
}

// ---------------------------------------------------------------- what the game tells the display (G: the running game)
export const fast = G => { const c = G.car, solo = G.fields() < 2, L = G.T.L, p = G.player; return { sp: Math.round(c.kmh), g: c.reverse ? 'R' : c.hold ? 'N' : c.gear, r: Math.round(c.rpm / 125), b: Math.round(c.batt * 100), lap: Math.max(1, Math.min(p.lap + 1, solo ? 999 : G.opt.laps)), of: solo ? 0 : G.opt.laps, lt: G.race.phase === 'race' && p.lap >= 0 ? +p.lt.toFixed(2) : 0, d: G.race.delta == null ? null : +G.race.delta.toFixed(3), bl: G.best ? +G.best.toFixed(3) : 0, w: c.aero > .5 ? 2 : c.zone ? 1 : 0, o: c.overtake && G.race.phase === 'race' && !solo ? 1 : 0, pg: p.lap < 0 ? 0 : Math.floor((((c.p.s / L) % 1) + 1) % 1 * 1000), man: G.opt.hand === 'easy' ? 0 : 1, ty: G.opt.mode === 'race' && !c.net ? left(c.fresh || 0) : 0 }; };
const lum = c => { const n = parseInt(String(c).slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; }, bright = d => [d.a, d.b, d.nose].filter(c => /^#[0-9a-f]{6}$/i.test(c)).reduce((x, c) => x && lum(x) > 105 ? x : !x || lum(c) > lum(x) ? c : x, '') || '#ffffff';
export const slow = G => { const O = G.order(), L = G.T.L, me = O.indexOf(G.player), lead = O[0], prog = e => (((e.car.p.s / L) % 1) + 1) % 1; const pick = me < 5 ? O.slice(0, 5) : [O[0], O[1], O[me - 1], O[me], O[me + 1]].filter(Boolean); return { S: G.cansay ? 1 : 0, R: pick.map(e => { const i = O.indexOf(e), d = (lead.lap * L + lead.car.p.s) - (e.lap * L + e.car.p.s); return [i + 1, e.def.n, e.name || (e.me ? e.def.tname.replace(/ Racing$/, '') : e.def.code), bright(e.def), i === 0 ? '–' : G.race.phase === 'grid' ? '' : '+' + (d / Math.max(lead.car.v, 30)).toFixed(1), e.me ? 1 : 0]; }), C: [...O.filter(e => !e.me).map(e => Math.floor(prog(e) * 1000)), ...(G.ghost?.() || [])] }; };
export const track = G => { const P = G.mapPts, n = 64, L = G.T.L; let s = ''; for (let i = 0; i < n; i++) { const p = P[Math.floor(i * P.length / n)]; s += String.fromCharCode(48 + Math.round(p[0] / 2)) + String.fromCharCode(48 + Math.round(p[1] / 2)); } return { n: G.W.M.name, p: s, c: G.T.corners.map(c => Math.round(c.s / L * 1000)) }; };
export const untrack = m => { const s = String(m.p || ''), P = []; for (let i = 0; i + 1 < s.length && i < 400; i += 2) P.push([(s.charCodeAt(i) - 48) * 2, (s.charCodeAt(i + 1) - 48) * 2]); return P; };
