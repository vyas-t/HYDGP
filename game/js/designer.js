// The screen where you design your car. It sits in the garage panel, and the car on the track is the picture: every choice is painted on at once.
import { COLOURS, BRANDS, FINISHES, PATTERNS, START, read, write, thumb, saved, look, apply, lock } from './design.js';
import { SPONSORS } from './props.js';
import { play } from './sfx.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; if (t === 'button') e.type = 'button'; return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), any = a => a[Math.random() * a.length | 0];
const TABS = [['paint', 'Paint'], ['pattern', 'Pattern'], ['sponsor', 'Sponsors'], ['number', 'Number']];
const PARTS = [['a', 'Body'], ['b', 'Details'], ['c', 'Floor'], ['d', 'Nose']], PLACES = [['s', 'Side'], ['w', 'Rear wing'], ['f', 'Front']];
// where the camera goes for each part of the car: angle from the nose, height, distance, how far along the car it looks
const VIEW = { a: [.80, 1.25, 1], b: [1.30, 1.15, .92], c: [1.25, .55, .92], d: [.50, 1.25, .86], pattern: [1.62, 1.25, .90], s: [1.45, .95, .82], w: [2.62, 1.45, .84], f: [.34, 1.20, .86], number: [1.05, 2.60, .84] };
// colours that go together, for "Surprise me": body, details, floor, nose
const MIX = [[9, 16, 21, 2], [12, 22, 21, 11], [21, 22, 20, 22], [18, 0, 21, 0], [6, 16, 21, 18], [11, 3, 21, 12], [3, 21, 21, 0], [2, 18, 15, 1], [10, 23, 21, 23], [7, 18, 10, 3], [13, 11, 21, 12], [20, 2, 21, 2], [17, 0, 21, 21], [15, 14, 21, 3], [0, 3, 21, 21], [8, 18, 10, 12], [22, 21, 21, 11], [16, 1, 21, 1], [5, 4, 21, 6], [18, 9, 10, 2]];

export class Designer {
  // G: paint() puts the present design on the car, busy(), aim(): the garage camera's own place, cams(), side(): which side of the car the light falls on
  constructor(G) { this.G = G; this.tab = 'paint'; this.part = 'a'; this.place = 's'; this.turn = 0; this.lift = 0; this.now = null; this.build(); this.tile(); addEventListener('kbp-car', () => { this.tile(); if (this.open) this.draw(); }); }
  get open() { return document.body.classList.contains('designing'); }
  get o() { return read(saved()) || START; }
  set(k, v) { const o = { ...this.o, on: 1, [k]: v }; if (!apply(write(o), 'designer')) return; this.draw(); }
  // garage: your design next to the teams' cars
  tile() { const has = saved(), o = this.o, b = $('mydes'), on = !!look(); $('dnew').hidden = !!has; $('dhave').hidden = !has; if (!has) return; const [x, y, z] = [o.a, o.b, o.d].map(i => COLOURS[i][1]); b.style.cssText = `--a:${x};--b:${y};--c:${z}`; b.firstChild.textContent = o.n; b.setAttribute('aria-pressed', on); }
  build() {
    const box = $('mine'); box.innerHTML = '<button id="dnew" type="button" class="plain" data-sfx="next">Design your own car</button><div id="dhave" hidden><button id="mydes" type="button" data-sfx="pick"><b></b><span>My design</span></button><button id="dedit" type="button" class="plain" data-sfx="next">Edit</button></div>';
    $('dnew').onclick = $('dedit').onclick = () => this.show(true); $('mydes').onclick = () => { if (!this.G.busy()) apply(write({ ...this.o, on: 1 }), 'garage'); };
    const s = $('sdes'); s.innerHTML = '<header><h2>Design your car</h2><p>Drag the car to turn it.</p></header><div class="seg dtabs" role="group" aria-label="Part of the design"></div><div class="dbody"></div><div class="acts"><button id="drand" class="plain" type="button" data-sfx="pick">Surprise me</button><button id="ddone" class="big" type="button" data-sfx="back">Done</button></div>';
    s.querySelector('.dtabs').append(...TABS.map(([k, n]) => { const b = el('button', '', n); b.dataset.tab2 = k; return b; })); s.querySelector('.dtabs').onclick = e => { const b = e.target.closest('[data-tab2]'); if (b) { this.tab = b.dataset.tab2; this.turn = this.lift = 0; this.draw(true); } };
    s.querySelector('.dbody').onclick = e => { const b = e.target.closest('button'); if (!b || this.G.busy()) return; const d = b.dataset; if (d.part) { this.part = d.part; this.turn = this.lift = 0; this.draw(); } else if (d.place) { this.place = d.place; this.turn = this.lift = 0; this.draw(true); } else if (b.classList.contains('locked')) { this.G.toast(`${b.dataset.name}: ${b.dataset.lock}`); } else if (d.k) this.set(d.k, +d.v); else if (d.num) this.digit(d.num); };
    $('ddone').onclick = () => this.show(false); $('drand').onclick = () => { if (this.G.busy()) return; const m = any(MIX), free = (L, f) => L.map((x, i) => i).filter(i => !lock.of(f + L[i].id)), P = free(PATTERNS, 'p-').filter(i => i), br = () => 1 + Math.random() * (BRANDS.length - 1) | 0; let next; do next = write({ ...this.o, on: 1, a: m[0], b: m[1], c: m[2], d: m[3], p: any(P), s: br(), w: br(), f: br(), k: any([0, 0, 0, ...free(FINISHES, 'f-')]) }); while (next === saved()); this.turn = this.lift = 0; apply(next, 'designer'); };
    // turn the car by dragging it
    const m = $('menu'); let id = null, x = 0, y = 0; m.addEventListener('pointerdown', e => { if (!this.open || e.target !== m) return; id = e.pointerId; x = e.clientX; y = e.clientY; m.setPointerCapture?.(id); }); m.addEventListener('pointermove', e => { if (e.pointerId !== id) return; this.turn -= (e.clientX - x) * .0075; this.lift = clamp(this.lift + (e.clientY - y) * .008, -1, 2.4); x = e.clientX; y = e.clientY; }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) m.addEventListener(t, e => { if (e.pointerId === id) id = null; });
    addEventListener('keydown', e => { if (this.open && e.code === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); this.show(false); play('back'); } });
  }
  show(v) { if (v === this.open || this.G.busy()) return; document.body.classList.toggle('designing', v); this.turn = this.lift = 0; this.c = null; if (v) { if (!look()) apply(write({ ...this.o, on: 1 }), 'designer'); this.draw(true); $('scar').scrollTop = 0; } else { this.G.aim(); (saved() ? $('dedit') : $('dnew')).focus({ preventScroll: true }); } }
  digit(d) { let n = this.typed ?? 0; if (d === 'x') n = Math.floor(n / 10); else n = n >= 10 || !this.typed && !n ? +d : n * 10 + +d; this.typed = n; if (n) this.set('n', n); else this.draw(); }
  draw(fresh) {
    if (!this.open) return; const o = this.o, B = $('sdes').querySelector('.dbody'); $('sdes').querySelectorAll('[data-tab2]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab2 === this.tab)); if (this.tab !== 'number' || fresh) this.typed = null;
    const foc = document.activeElement?.closest?.('.dbody button'), key = foc && JSON.stringify({ ...foc.dataset }), top = fresh ? 0 : B.scrollTop, seg = (name, L, on) => { const s = el('div', 'seg'); for (const [k, n] of L) { const b = el('button', '', n); b.dataset[name] = k; b.setAttribute('aria-pressed', k === on); s.append(b); } return s; }, note = t => { const p = el('p', 'dname', t); p.setAttribute('role', 'status'); return p; };
    const item = (b, id, name) => { const why = lock.of(id); b.classList.toggle('locked', !!why); if (why) { b.dataset.lock = why; b.dataset.name = name; b.dataset.sfx = 'err'; b.append(el('em', '', why)); } return b; }; const out = [];
    if (this.tab === 'paint') { const g = el('div', 'swatches'); COLOURS.forEach(([n, c], i) => { const b = el('button'); b.dataset.k = this.part; b.dataset.v = i; b.style.background = c; b.setAttribute('aria-label', n); b.title = n; b.setAttribute('aria-pressed', o[this.part] === i); g.append(b); }); const f = el('div', 'seg'); FINISHES.forEach((x, i) => { const b = el('button', '', x.name); b.dataset.k = 'k'; b.dataset.v = i; b.setAttribute('aria-pressed', o.k === i); f.append(item(b, 'f-' + x.id, x.name)); }); out.push(seg('part', PARTS, this.part), g, note(COLOURS[o[this.part]][0]), el('h3', '', 'Finish'), f); }
    else if (this.tab === 'pattern') { const g = el('div', 'pats'); PATTERNS.forEach((x, i) => { const b = el('button'), c = el('canvas'); c.width = 336; c.height = 132; thumb(c, o, i); b.dataset.k = 'p'; b.dataset.v = i; b.setAttribute('aria-pressed', o.p === i); b.append(c, el('span', '', x.name)); g.append(item(b, 'p-' + x.id, x.name)); }); out.push(g); }
    else if (this.tab === 'sponsor') { const g = el('div', 'brands'); BRANDS.forEach((x, i) => { const n = (x[0] + ' ' + x[1]).trim(), ad = SPONSORS.find(q => q[0] === n) || SPONSORS.find(q => q[0] === x[0]), b = el('button', i ? '' : 'none', n || 'No sponsor'); if (ad) b.style.cssText = `background:${ad[2]};color:${ad[3]}`; b.dataset.k = this.place; b.dataset.v = i; b.setAttribute('aria-pressed', o[this.place] === i); g.append(b); }); out.push(seg('place', PLACES, this.place), g); }
    else { const big = el('b', 'dnum', String(this.typed === 0 ? '–' : o.n)), k = el('div', 'keysn'); for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0']) { const b = el('button', d === 'x' ? 'del' : '', d === 'x' ? 'Delete' : d); b.dataset.num = d; k.append(b); } const w = el('div', 'numrow'); w.append(big, k); out.push(w, note('From 1 to 99')); }
    B.replaceChildren(...out); B.scrollTop = top; if (key) [...B.querySelectorAll('button')].find(b => JSON.stringify({ ...b.dataset }) === key)?.focus({ preventScroll: true });
  }
  // called for every picture of the garage: glide to the part that is being painted
  camera(c, dt) {
    if (!this.open) return; const w = this.tab === 'paint' ? this.part : this.tab === 'sponsor' ? this.place : this.tab, [a, h, d] = VIEW[w]; if (!this.c) this.c = { a: c.a, h: c.h, d: c.d, base: c.d }; const s = this.c, k = 1 - Math.exp(-dt * 4.2); s.a += ((a * this.G.side() + this.turn) - s.a) * k; s.h += (clamp(h + this.lift, .3, 4.2) - s.h) * k; s.d += (s.base * d - s.d) * k; c.a = s.a; c.h = s.h; c.d = s.d;
  }
}
