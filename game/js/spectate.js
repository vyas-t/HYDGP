// Watching the race after your own finish: pick any car that is still out there, change the camera, follow the order live.
// main.js asks `spect.car` which car the camera, the sound and the display belong to. Your own car, your result and the room are not touched.
import { Watch } from './voice.js';
import { fillPose, poseRoot } from './rivals.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const VIEWS = [[0, 'Chase'], [4, 'Onboard'], [9, 'Looking back'], [7, 'Helicopter'], [8, 'Trackside']];
const arrow = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;

export class Spectate {
  // G: race, opt, net, cams, T, order(), clock(), speak(id), done() for the end of a race of your own
  constructor(G) {
    this.G = G; this.e = null; this.cam = 0; this.rows = []; const w = this.box = el('div'); w.id = 'watch'; w.setAttribute('aria-label', 'Watching the race');
    w.innerHTML = `<ol id="wlist" aria-label="Choose a car to watch"></ol><div id="wbar"><button type="button" id="wprev" data-sfx="pick" aria-label="Previous car">${arrow(-1)}</button><div id="wwho"><b></b><span></span></div><button type="button" id="wnext" data-sfx="pick" aria-label="Next car">${arrow(1)}</button><button type="button" id="wcam" data-sfx="pick"><small>Camera</small><b></b></button><button type="button" id="wres" data-sfx="next">See results</button></div>`;
    $('hud').append(w); $('wprev').onclick = () => this.step(-1); $('wnext').onclick = () => this.step(1); $('wcam').onclick = () => this.view(); $('wres').onclick = () => this.end();
    $('wlist').onclick = e => { const b = e.target.closest('button'); if (b?.e) this.pick(b.e); };
    this.tv = new Watch(m => { if (m === 'speed' || /\d$/.test(m)) G.speak(m); }, G.can);   // only lines that fit any driver: corners and top speed
  }
  get on() { return !!this.e && this.G.race.phase === 'finish'; }
  get car() { return this.on ? this.e.car : null; }
  get model() { return this.e.m; }
  get shared() { return !!this.G.net.active; }
  name(e = this.e) { return e.name || `${e.def.tname.replace(/ Racing$/, '')} ${e.def.n}`; }
  get cars() { return this.G.order().filter(e => !e.me && !e.off && e.car); }
  // who is worth watching first: other people before computer cars, then whoever is furthest ahead
  best() { const L = this.cars.filter(e => !e.done); return L.find(e => e.k?.[0] === 'p') || L[0] || null; }

  // from your finish on. Returns false when nobody is left on the circuit
  open() { this.armed = this.shared; const e = this.G.race.phase === 'finish' && this.best(); if (!e) return false; this.over = 0; this.tv.reset(); this.tv.spoke(5); document.body.classList.add('watching'); this.pick(e, true); return true; }
  close() { this.armed = false; if (!this.e) return; this.e = null; document.body.classList.remove('watching'); this.sig = ''; }
  end() { if (!this.on || this.shared) return; this.close(); this.G.done(); }
  pick(e, auto) { if (this.e !== e) { this.e = e; this.gone = 0; this.G.cams.set(VIEWS[this.cam][0]); } this.mine = !auto; this.draw(true); }
  step(d) { const L = this.cars; if (!L.length) return; const i = L.indexOf(this.e); this.pick(L[i < 0 ? 0 : (i + d + L.length) % L.length]); }
  view() { this.cam = (this.cam + 1) % VIEWS.length; this.G.cams.set(VIEWS[this.cam][0]); this.draw(true); }
  // keyboard. True when the key was used here
  key(e) {
    if (!this.on || document.body.classList.contains('pause') || e.target.closest?.('input,select,textarea') || document.querySelector('dialog[open]')) return false;
    const f = { ArrowLeft: () => this.step(-1), KeyA: () => this.step(-1), ArrowUp: () => this.step(-1), KeyW: () => this.step(-1), ArrowRight: () => this.step(1), KeyD: () => this.step(1), ArrowDown: () => this.step(1), KeyS: () => this.step(1), KeyC: () => this.view(), Enter: e.target.closest?.('button') ? null : () => this.end() }[e.code]; if (!f) return false; e.preventDefault(); if (!e.repeat) f(); return true;
  }
  // the phone controller's arrows, OK and Back
  nav(b) { if (!this.on || this.G.paused()) return false; if (b === 'left' || b === 'up') this.step(-1); else if (b === 'right' || b === 'down') this.step(1); else if (b === 'ok') this.view(); else if (b === 'back') this.shared ? this.G.pause() : this.end(); else return false; return true; }
  get hint() { return this.on ? { w: this.name(), wr: this.shared ? 0 : 1 } : null; }
  pad() { const p = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); if (!p) return; const now = p.buttons.map(b => b.pressed), was = this.was || now, hit = i => now[i] && !was[i]; this.was = now; if (this.G.paused()) { if (hit(9) || hit(1)) this.G.pause(false); return; } if (hit(4) || hit(14)) this.step(-1); if (hit(5) || hit(15)) this.step(1); if (hit(3)) this.view(); if (hit(9)) this.G.pause(); if (hit(1)) this.end(); }

  // the watched car's model is needed by the camera before the other cars are placed
  pose() { const m = this.e.m, c = this.e.car; poseRoot(m.root, c); fillPose(this.e.S, c, this.G.clock()); m.pose(this.e.S); m.root.updateMatrixWorld(true); }
  // once per drawn frame
  frame() {
    const { race, T } = this.G; if (race.phase !== 'finish') { if (this.e || this.armed) this.close(); return; }
    if (!this.e) { if (this.armed && this.best()) this.open(); return; }                 // somebody came back into the race
    this.pad(); if (!this.on || this.G.paused() && !this.shared) return; const t = race.t, e = this.e, next = this.best();
    if (e.off || !e.car) { const o = next || this.cars[0]; if (!o) { this.end(); return; } this.pick(o, true); }
    else if (e.done && next && !this.mine) { this.gone ||= t; if (t - this.gone > 3.5) this.pick(next, true); }     // see them over the line, then on to the next
    if (!next && !this.shared) { this.over ||= t; if (t - this.over > 3.5) { this.end(); return; } } else this.over = 0;
    const c = this.e.car, dt = Math.min(.1, Math.max(0, t - (this.t ?? t))); this.t = t; if (!this.e.done) this.tv.step(dt, () => ({ t, rivals: false, pos: 1, ahead: 99, behind: 99, v: c.v, rain: 0, T, s: c.p.s }));
    const n = performance.now(); if (n - (this.at || 0) > 160) this.draw();
  }
  draw() {
    this.at = performance.now(); if (!this.e) return; const O = this.G.order(), L = this.G.T.L, laps = this.G.opt.laps, e = this.e, far = x => x.lap * L + x.car.p.s, out = O.filter(x => !x.done), lead = out[0];
    const S = O.map((x, i) => ({ e: x, p: i + 1, n: x.me ? 'You' : this.name(x), s: x.off ? 'Out' : x.done ? 'Finished' : x === lead ? `Lap ${Math.min(laps, Math.max(1, x.lap + 1))}` : '+' + ((far(lead) - far(x)) / Math.max(lead.car.v, 30)).toFixed(1) })), sig = S.map(r => r.n + r.s).join() + O.indexOf(e); 
    if (sig !== this.sig) {
      this.sig = sig; const ol = $('wlist'); while (this.rows.length < S.length) { const li = el('li'), b = el('button'); b.type = 'button'; b.dataset.sfx = 'pick'; b.append(el('b'), el('i'), el('span'), el('em')); li.append(b); ol.append(li); this.rows.push(b); }
      this.rows.forEach((b, i) => { const r = S[i]; b.parentNode.hidden = !r; if (!r) return; const [p, c, n, s] = b.children; b.e = r.e; b.disabled = !!r.e.me || !!r.e.off; b.classList.toggle('me', !!r.e.me); b.classList.toggle('done', !!r.e.done); b.setAttribute('aria-pressed', r.e === e); p.textContent = r.p; c.style.background = `linear-gradient(${r.e.def.a} 60%,${r.e.def.b} 60%)`; n.textContent = r.n; s.textContent = r.s; });
      const b = this.rows[O.indexOf(e)]?.parentNode; if (b && this.shown !== b) { this.shown = b; ol.scrollTop = b.offsetTop - ol.clientHeight / 2 + b.offsetHeight / 2; }
    }
    const put = (n, v) => { if (n.textContent !== v) n.textContent = v; }, [a, b] = $('wwho').children; put(a, `P${O.indexOf(e) + 1}  ${this.name()}`); put(b, `${e.done ? 'Finished' : `Lap ${Math.min(laps, Math.max(1, e.lap + 1))} of ${laps}`}, ${Math.round(e.car.kmh)} km/h`); put($('wcam').lastElementChild, VIEWS[this.cam][1]); $('wres').hidden = this.shared;
  }
}
