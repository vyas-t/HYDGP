// The optional pit stop: a small question once per race, a short scene in the pit lane, and fresh tyres for the rest of the race.
// While it runs it moves the car itself; everywhere else the driving is untouched.
import * as THREE from 'three';
import { std, canvasTex, U, ART } from './core.js';
import { Troupe, Sparks, ACT } from './show.js';
import { NAMES, NADS, ROWS, LATIN } from './props.js';
import { HW } from './track.js';
import { SPEC } from './physics.js';
import { clamp, lerp, damp, smooth } from './util.js';

const V3 = THREE.Vector3, $ = id => document.getElementById(id), LANE = HW + 14.4, IN = 1.95, OUT = 1.55, ASK = 8.5, GRIP = .07, TC = [0x7a0f1c, 0x0d6b52, 0xd9731a, 0x1746c7, 0x8a5a2c, 0x26a3c4, 0xf4bf17];
// ---------------------------------------------------------------- how the crew works
const down = (o, lean = .42) => { o.l = [-1.62, 1.66, .16, 1.62]; o.dy = -.43; o.lean = lean; o.hp = -.18; };
Object.assign(ACT, {
  gunup(o, t) { down(o, .22); o.a = [.10, -.72, .55, -.42, .02, .92, -.12, -.78, .40, .20, .06, .95]; o.hy = .06 * Math.sin(t * 2); },
  gunon(o, t) { const k = .018 * Math.sin(t * 61); down(o, .40 + k); o.a = [.10, -.66, .66, -.40, -.02 + k, .92, -.12, -.72, .55, .20, .02 - k, .98]; o.tw = k; },
  grab(o) { down(o, .46); o.a = [.30, -.62, .72, .02, -.30, .95, -.30, -.62, .72, -.02, -.30, .95]; },
  lift(o) { o.l = [-.62, 1.05, -.30, .92]; o.dy = -.15; o.lean = .16; o.a = [.34, -.86, .36, -.10, -.18, .97, -.34, -.86, .36, .10, -.18, .97]; },
  ready(o, t) { o.l = [-.50, .86, -.50, .86]; o.dy = -.11; o.lean = .34; o.hp = -.22; o.a = [.30, -.86, .30, -.18, -.62, .74, -.30, -.86, .30, .18, -.62, .74]; o.hy = .05 * Math.sin(t * 1.7); },
  lever(o, t) { o.l = [-.30, .42, .30, .26]; o.dy = -.05; o.lean = .26; o.a = [.16, -.86, .46, .02, -.34, .94, -.16, -.86, .46, -.02, -.34, .94]; },
  steady(o) { o.l = [-.46, .70, .22, .40]; o.dy = -.09; o.lean = .52; o.hp = -.30; o.a = [.20, -.78, .62, .02, -.42, .90, -.20, -.78, .62, -.02, -.42, .90]; },
  guard(o, t) { o.l = [-.16, .2, .10, .12]; o.a = [.18, -.92, .22, -.34, -.22, .90, -.22, -.90, .24, .20, -.38, .88]; o.hy = .14 * Math.sin(t * .8); o.lean = .04; },
  send(o, t) { o.l = [-.2, .3, .12, .2]; o.a = [.2, -.9, .2, -.1, -.6, .8, -.42, .42, .82, -.05, .62, .76 + .1 * Math.sin(t * 9)]; o.lean = .06; o.tw = .14; }
});
const lin = v => Math.pow(v, 2.2), un = (s, C) => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new C(b.buffer); };

export class Pit {
  constructor(c) { this.c = c; this.on = false; this.asking = 0; this.kind = 'pit'; this.eng = 1; this.cheer = .35; this.hold = false; this.shot = 0; this.eye = { p: new V3(), l: new V3(), fov: 38, near: .12 }; this.focus = new V3(); this.rad = 13; this.reset(); $('pgo').onclick = () => this.answer(true); $('pno').onclick = () => this.answer(false); }
  // ---------------------------------------------------------------- once per race
  reset() { this.stop(); this.asked = false; this.want = false; this.ghost = 0; this.done = 0; this.card(0); const c = this.c.car?.(); if (c) { c.fresh = 0; c.ghost = false; } this.c.race.fresh = false; }
  get memo() { return (this.asked ? 1 : 0) | (this.c.race.fresh ? 2 : 0); }
  recall(m) { if (m & 1) this.asked = true; if (m & 2) { this.c.race.fresh = true; this.c.car().fresh = GRIP; } }
  // how far the car still is from its box on the lap of the stop
  dist() { const c = this.c, T = c.T, B = this.box(), p = c.player(), rel = B.s > T.L / 2 ? B.s - T.L : B.s; return Math.max(1, Math.floor(c.opt.laps / 2)) * T.L + rel - (p.lap * T.L + p.car.p.s); }
  get far() { return clamp(this.c.car().v * IN * .5, 30, 92); }
  card(k) { const e = $('pitask'); if (!!k !== !!this.asking) { e.hidden = !k; document.body.classList.toggle('pitq', !!k); if (k) { e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); } } this.asking = k; if (k) $('pbar').style.transform = `scaleX(${clamp(k / ASK).toFixed(3)})`; }
  answer(yes) { if (!this.asking || this.want) return false; this.card(0); if (yes) { this.want = true; this.c.play('go'); this.c.say('Race engineer', 'Box, box. The crew is ready.', 3); } else { this.c.play('tap'); this.c.say('Race engineer', 'Copy, staying out.', 2.2); } return true; }
  // called for every physics step. Returns true while the pit crew, not the player, moves the car
  step(dt) {
    const c = this.c, race = c.race, car = c.car(); if (this.ghost > 0) { this.ghost -= dt; if (this.ghost <= 0 && this.busy(car) && (this.late = (this.late || 0) + .2) < 4) this.ghost = .2; car.ghost = this.on || this.ghost > 0; }
    if (this.on) { if (race.phase !== 'race') { this.stop(); return false; } this.drive(dt, car); return true; }
    if (race.phase !== 'race' || c.opt.mode !== 'race' || c.opt.laps < 2 || this.asked && !this.asking && !this.want) return false;
    const d = this.dist(), D = this.far; if (!this.asked) { if (d < D + 640 && d > 0) { if (d < D + 70) { this.asked = true; return false; } this.asked = true; this.build(); this.card(ASK); c.play('join'); } else if (d <= 0) this.asked = true; return false; }
    if (this.asking) { this.card(Math.max(0, this.asking - dt)); if (!this.asking || d <= D) { this.card(0); this.c.say('Race engineer', 'No answer, so we stay out.', 2.2); return false; } }
    if (this.want && d <= D) { this.want = false; if (d > D - 60 && d > 12) { this.begin(car, d); return true; } } else if (this.want && d > D + 900) this.want = false; return false;
  }
  busy(car) { return this.c.race.list.some(e => !e.me && !e.car.stale && Math.hypot(e.car.x - car.x, e.car.z - car.z) < 6.5); }

  // ---------------------------------------------------------------- where: the box in front of your own team's garage
  box() { const T = this.c.T, id = this.c.def().idx, key = T; if (this._b && this._k === key && this._i === id) return this._b; this._k = key; this._i = id; const L = this.c.W.PR.boxes, mine = L.filter(b => b.team === id >> 1); return this._b = mine.length > 1 ? mine[(id & 1) * (mine.length >> 1)] : mine.length && !(id & 1) ? mine[0] : L[(L.indexOf(mine[0]) + 7 + (id & 1) * 3) % L.length] || L[id % L.length]; }
  place() {      // local frame at the box: x to the car's left, z forward
    const T = this.c.T, B = this.box(), sg = T.ps ? 1 : -1, i = Math.round(B.s / T.ds) % T.n; this.gs = -sg; this.lat = sg * LANE; this.yaw = B.yaw; this.sn = Math.sin(B.yaw); this.cs = Math.cos(B.yaw); this.ox = B.x; this.oz = B.z; this.o = {}; this.hint = i; this.oy = this.gy(0, 0);
  }
  wx(x, z) { return this.ox + this.cs * x + this.sn * z; }
  wz(x, z) { return this.oz - this.sn * x + this.cs * z; }
  gy(x, z) { const T = this.c.T; return T.probe(this.wx(x, z), this.wz(x, z), this.hint, this.o).y + .03; }
  at(x, y, z, out) { return out.set(this.wx(x, z), this.gy(x, z) + y, this.wz(x, z)); }

  // ---------------------------------------------------------------- the set
  mats() {
    if (this.mat) return; const a = { value: new THREE.Color(1, 0, 0) }, b = { value: new THREE.Color(1, 1, 1) }; this.ta = a; this.tb = b;
    this.mat = std({ vertexColors: true, roughness: 1 }, { uniforms: { uTA: a }, vPars: 'attribute vec4 aM; varying vec4 vM;', vert: 'vM = aM;', pars: 'varying vec4 vM; uniform vec3 uTA;', color: 'float tk = floor(vM.w * 255. + .5); if (tk > .5 && tk < 1.5) diffuseColor.rgb = uTA; vec4 gn = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y) * .7); diffuseColor.rgb *= (.84 + .28 * gn.g);', rough: 'roughnessFactor = clamp(vM.y + (gn.b - .5) * .16, .06, 1.);', normal: 'metalnessFactor = vM.z;', light: 'reflectedLight.indirectDiffuse *= vM.x; reflectedLight.indirectSpecular *= mix(.35, 1., vM.x); reflectedLight.directDiffuse *= mix(.55, 1., vM.x);', emissive: 'if (tk > 2.5) totalEmissiveRadiance += diffuseColor.rgb * mix(1.4, 3.6, uNight);' });
    // dark, slightly wet tarmac with painted marks; it mirrors the car like the road does
    this.marks = canvasTex(512, 1536, g => { this.mg = g; }, { linear: true });
    const X = this.c.X; this.floor = std({ roughness: .6 }, { wet: 0, uniforms: { tA: { value: X.asphalt[0] }, tK: { value: this.marks }, uTA: a }, vPars: 'attribute vec2 aP; varying vec2 vP;', vert: 'vP = aP;', pars: 'varying vec2 vP; uniform sampler2D tA, tK, uRC; uniform mat4 uRCM; uniform float uRCk, uRCw; uniform vec3 uTA;',
      color: 'vec2 p = vWP.xz; vec4 A = texture2D(tA, p * .56), Z = texture2D(uNoise, p * .075), Z1 = texture2D(uNoise, p * .31), K = texture2D(tK, vP); float pd = max(smoothstep(.47, .60, Z.r * .72 + Z1.g * .28), uWet); vec3 cc = vec3(.020, .021, .024) * (.62 + .8 * A.a) * mix(1., .55, pd); float wear = smoothstep(.22, .46, Z1.r * .5 + A.a * .5); cc = mix(cc, vec3(.80, .50, .012), K.r * wear * .95); cc = mix(cc, vec3(.62), K.g * wear * .92); cc *= 1. - .75 * K.b * (.5 + .5 * Z1.g); diffuseColor.rgb = cc; float ed = smoothstep(0., .05, vP.x) * smoothstep(1., .95, vP.x) * smoothstep(0., .03, vP.y) * smoothstep(1., .97, vP.y); if (ed < .5 * (.4 + Z1.b)) discard;',
      rough: 'roughnessFactor = mix(.50 + .22 * A.a, .10, pd); roughnessFactor = mix(roughnessFactor, .42, max(K.r, K.g) * .6);',
      light: 'float fr = pow(1. - clamp(dot(normalize(vNormal), geometryViewDir), 0., 1.), 4.); if (uRCk + uRCw > 0.) { vec4 rq = uRCM * vec4(vWP, 1.); vec2 ru = clamp(rq.xy / rq.w + (Z1.rg - .5) * .012 * (1.2 - pd), vec2(.01), vec2(.99)); float lo = mix(3.2, .8, pd); vec4 rc = textureLod(uRC, ru, lo) * .5 + textureLod(uRC, ru + vec2(0., .010), lo + .6) * .25 + textureLod(uRC, ru - vec2(0., .010), lo + .6) * .25; float cv = uRCw > 0. ? 1. : 1. - rc.a; reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rc.rgb * (.10 + .55 * fr) * mix(.45, 1., pd), cv * smoothstep(40., 12., length(vWP - uCar))); }' });
    this.sign = canvasTex(1536, 224, g => { this.sg = g; }); this.signM = std({ map: this.sign, roughness: .32 }, { color: 'vec3 sg0 = diffuseColor.rgb; diffuseColor.rgb *= .5;', emissive: 'totalEmissiveRadiance += sg0 * mix(.9, 2.3, uNight);' });
  }
  paint(d) {     // the marks on the ground for this team
    const g = this.mg, W = 512, H = 1536, u = W / 8, y = z => (12 - z) * u; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; const R = (c, x0, z0, x1, z1) => { g.fillStyle = c; g.fillRect(256 + x0 * u, y(z1), (x1 - x0) * u, (z1 - z0) * u); }, Y = '#f00', w = .12;
    for (const s of [-1, 1]) { const a = s * 1.28; R(Y, a - w / 2, -3.4, a + w / 2, 3.35); for (const z of [1.7, -1.7]) { R('#0f0', Math.min(a, a + s * .95), z - .52, Math.max(a, a + s * .95), z - .44); R('#0f0', Math.min(a, a + s * .95), z + .44, Math.max(a, a + s * .95), z + .52); } R(Y, a - (s > 0 ? .7 : 0), 3.23, a + (s > 0 ? 0 : .7), 3.35); }
    R(Y, -1.28, -3.4, -.4, -3.28); R(Y, .4, -3.4, 1.28, -3.28); for (const z of [-11.6, -10.1, -8.6, -5.2]) R(Y, -.06, z, .06, z + .8); for (const z of [6.4, 7.9, 9.4, 10.9]) R(Y, -.06, z, .06, z + .8);
    const t = d.tname.toUpperCase(), wd = 400;
    this.word(g, t, 256, y(5.0), wd, Math.PI); this.word(g, t, 256, y(-7.0), wd, 0); g.strokeStyle = 'rgba(0,0,255,.75)'; g.lineWidth = .30 * u; for (const x of [-.80, .80]) for (let q = 0; q < 3; q++) { g.globalAlpha = .4; g.beginPath(); g.moveTo(256 + (x + (q - 1) * .10) * u, y(-11)); g.bezierCurveTo(256 + (x - .1 * q) * u, y(-6), 256 + x * u, y(-3), 256 + x * u, y(12)); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.marks.needsUpdate = true;
  }
  word(g, t, x, y, w, turn) { g.save(); g.fillStyle = '#0f0'; g.font = `900 104px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(t).width; g.translate(x, y); g.rotate(turn); g.scale(Math.min(1.3, w / m), 1.25); g.fillText(t, 0, 0); g.restore(); }
  board(t, end) {      // the overhead sign: PIT STOP and the running time
    const k = t.toFixed(1); if (this.bt === k + end) return; this.bt = k + end; const g = this.sg; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#07080a'; g.fillRect(0, 0, 1536, 224); g.fillStyle = this.css; g.fillRect(0, 0, 26, 224); g.fillRect(1510, 0, 26, 224); g.textBaseline = 'middle'; g.font = `900 206px ${LATIN}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.save(); g.translate(92, 122); g.scale(1.3, 1); g.fillText('PIT STOP', 0, 0); g.restore(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(858, 108, 74, 14); g.save(); g.fillStyle = end ? '#b6e23a' : '#ffd23a'; g.translate(1440, 122); g.scale(1.3, 1); g.textAlign = 'right'; g.fillText(k + 's', 0, 0); g.restore(); this.sign.needsUpdate = true;
  }
  prop(k) { const G = this.G ||= {}; if (G[k]) return G[k]; const o = ART.pit?.[k]; if (!o) return null; const g = new THREE.BufferGeometry(), P = un(o.p, Int16Array), N = un(o.q, Int8Array), C = un(o.c, Uint8Array), M = un(o.m, Uint8Array); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / o.s), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, v => v / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C, v => lin(v / 255)), 3)); g.setAttribute('aM', new THREE.BufferAttribute(Float32Array.from(M, v => v / 255), 4)); g.setIndex(new THREE.BufferAttribute(un(o.i, Uint16Array), 1)); return G[k] = g; }
  add(k, x, z, ry = 0, y = 0) { const g = this.prop(k); if (!g) return null; const m = new THREE.Mesh(g, this.mat); m.position.set(x, this.gy(x, z) - this.oy + y, z); m.rotation.y = ry; this.set.add(m); return m; }
  build() {
    const c = this.c, d = c.def(), T = c.T, key = T; if (this.set && this.bk === key && this.bd === d.idx) return; this.mats(); if (!this.root) { this.root = new THREE.Group(); this.root.visible = false; c.scene.add(this.root); this.sp = new Sparks(); this.root.add(this.sp.m); this.tr = ART.team ? new Troupe(26, ART.crew ? [ART.team[0], ART.crew[0]] : ART.team) : null; if (this.tr) this.root.add(this.tr.root); }
    this.bk = key; this.bd = d.idx; this.place(); const S0 = this.set; if (S0) { this.root.remove(S0); S0.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); } const set = this.set = new THREE.Group(), gs = this.gs; set.position.set(this.ox, this.oy, this.oz); set.rotation.y = this.yaw; this.root.add(set);
    this.ta.value.set(TC[d.team]); this.css = '#' + new THREE.Color(TC[d.team]).getHexString(); this.paint(d); this.board(0, false);
    // the ground, following the slope of the lane
    { const nx = 8, nz = 26, P = [], Q = [], I = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(-4, 4, i / nx), z = lerp(-12, 12, j / nz); P.push(x, this.gy(x, z) - this.oy, z); Q.push(1 - i / nx, j / nz); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.floor); m.userData.own = m.userData.nocast = true; set.add(m); this.apron = m; }
    this.gan = this.add('gantry', 0, -2.75); if (this.gan) for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, .80), this.signM); m.position.set(0, this.gan.position.y + 3.43, -2.75 + s * .174); if (s < 0) m.rotation.y = Math.PI; m.userData.own = m.userData.nocast = true; set.add(m); }
    this.jf = this.add('jack', 0, 3.2); this.jr = this.add('jack', 0, -3, Math.PI); this.guns = [0, 1, 2, 3].map(() => this.add('gun', 0, 0));
    // round the box: extinguishers in front, tyres and tool cabinets at the garage
    this.add('ext', -gs * 2.55, 5.1, .4); this.add('ext', -gs * 2.78, 4.86, 2.1); this.add('ext', gs * 2.7, 4.2, -.6); this.add('ext', gs * 2.62, -4.7, .9); this.add('stack', gs * 3.45, 5.9); this.add('stack', gs * 3.5, 6.75); this.add('stack', gs * 3.45, -5.4); this.add('stack', gs * 3.5, -6.25); this.add('trolley', gs * 3.5, 3.3, -gs * Math.PI / 2); this.add('trolley', gs * 3.5, -3.7, -gs * Math.PI / 2);
    // sponsor boards low along the garage front, as in the pictures
    { const at = W => (id, x, y, z, w, h, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (id % 2) * .5 + uv.getX(i) * .5, 1 - ((id >> 1) + 1) / ROWS + uv.getY(i) / ROWS * .976 + .0006); const m = new THREE.Mesh(g, W.PR.adMat); m.position.set(x, this.gy(x, z) - this.oy + y, z); m.rotation.y = ry; m.userData.own = true; set.add(m); }, ad = at(c.W), n = i => NAMES[(d.idx * 5 + i * 7) % NAMES.length] % NADS; for (let i = 0; i < 5; i++) ad(n(i), gs * 3.96, .33, (i - 2) * 4.3, 4.15, .60, -gs * Math.PI / 2); }
    // the garage in team colours: panels, big boards and a light line on the walls beside the box
    { const slab = (x, y, z, w, h, dp, col, tk, rough = .4) => { const g = new THREE.BoxGeometry(w, h, dp), n = g.attributes.position.count, C = new Float32Array(n * 3), M = new Float32Array(n * 4), c1 = new THREE.Color(col); for (let i = 0; i < n; i++) { C.set([c1.r, c1.g, c1.b], i * 3); M.set([1, rough, .1, tk / 255], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4)); const m = new THREE.Mesh(g, this.mat); m.position.set(x, this.gy(gs * 3.4, z) - this.oy + y, z); m.userData.own = true; set.add(m); };
      const sign = (id, x, y, z, w, h, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (id % 2) * .5 + uv.getX(i) * .5, 1 - ((id >> 1) + 1) / ROWS + uv.getY(i) / ROWS * .976 + .0006); const m = new THREE.Mesh(g, c.W.PR.adMat); m.position.set(x, this.gy(gs * 3.4, z) - this.oy + y, z); m.rotation.y = ry; m.userData.own = true; set.add(m); };
      for (const z of [4.25, -4.25]) { slab(gs * 10.95, 2.2, z, .04, 4.4, 8, 0x15171c, 0); slab(gs * 10.90, 1.1, z, .04, 1.5, 8, 0xffffff, 1, .3); slab(gs * 10.88, 1.9, z, .04, .06, 8, 0xfff2dc, 3); sign(NAMES[(d.idx * 7 + (z > 0 ? 4 : 11)) % NAMES.length], gs * 10.9, 2.9, z, 7, .92, -gs * Math.PI / 2); }
      for (const [z0, a, b] of [[0, 1, 1], [8.5, 0, 1], [-8.5, 1, 0]]) { for (const s of [1, -1]) { if (s > 0 ? !a : !b) continue; const z = z0 + s * .275, x = gs * 6.55, k = NAMES[(d.idx * 3 + (z0 + 9 | 0) + s + 2) % NAMES.length]; slab(x, 2.2, z, 7.9, 4.3, .04, 0x111317, 0); slab(x, 1.02, z + s * .03, 7.9, 1.16, .03, 0xffffff, 1, .28); slab(x, 1.64, z + s * .035, 7.9, .05, .03, 0xfff2dc, 3); sign(k, x - gs * .2, 2.62, z + s * .045, 7.0, .92, s > 0 ? 0 : Math.PI); sign(NAMES[(k + 5) % NAMES.length], x - gs * .2, 1.0, z + s * .055, 5.4, .66, s > 0 ? 0 : Math.PI); slab(x, 3.62, z + s * .03, 7.9, .30, .03, 0xffffff, 1, .28); } slab(gs * 2.575, 2.25, z0, .04, 4.4, .60, 0xffffff, 1, .28); slab(gs * 2.55, 1.5, z0, .03, 2.9, .05, 0xfff2dc, 3); } }
    this.wh = null; set.traverse(o => { o.layers.enable(1); o.layers.enable(2); if (!o.userData.nocast) o.layers.enable(3); }); this.root.updateMatrixWorld(true);
  }
  // the car's own wheels, copied: four coming off, four going on
  tyres() { const me = this.c.me; if (this.wh?.me === me) return; this.wh?.forEach(w => { this.set.remove(w.a, w.b); }); this.wh = me.wheels.map(w => { const mk = () => { const g = w.sp.clone(true); g.visible = false; g.traverse(o => { if (o.material?.emissiveIntensity !== undefined && o.material.emissive?.r > .5) o.visible = false; o.layers.enable(1); o.layers.enable(2); }); this.set.add(g); return g; }; return { w, a: mk(), b: mk() }; }); this.wh.me = me; }
  crew() {
    const d = this.c.def(), L = [], A = new THREE.Color(d.a), B = new THREE.Color(d.b), few = this.c.phone(), gs = this.gs, sum = A.r + A.g + A.b; if (sum < .30) A.multiplyScalar(Math.min(1.9, .30 / (sum + .001))); B.copy(A).multiplyScalar(.16).lerp(new THREE.Color(.03, .03, .035), .4);  const P = (o) => { const p = { a: A, b: B, helmet: 1, act: 'ready', ad: NAMES[(d.idx * 5 + L.length) % NAMES.length], r: (L.length * .618 + .13) % 1, yaw: 0, x: 0, y: 0, z: 0, ...o }; L.push(p); return p; };
    this.team = [0, 1, 2, 3].map(i => { const s = i % 2 ? -1 : 1, f = i < 2 ? 1 : -1, wz = f * 1.7; return { s, f, wz, g: P({ act: 'gunup' }), o: P({}), n: P({}) }; });
    this.jm = P({ act: 'lever' }); this.jn = P({ act: 'lever' }); this.st = few ? [] : [P({ act: 'steady' }), P({ act: 'steady' })]; this.go1 = P({ act: 'guard' }); this.fire = P({ act: 'guard' }); this.obs = few ? [] : [P({ act: 'guard' }), P({ act: 'idle' }), P({ act: 'guard' })]; void gs; this.tr?.cast(L);
  }
  stand(p, x, z, yaw, act, dy = 0) { if (!p) return; p.lx = x; p.lz = z; p.x = this.wx(x, z); p.z = this.wz(x, z); p.y = this.gy(x, z) + dy; p.yaw = yaw + this.yaw; if (act) p.act = act; }
  warm(on) { this.build(); this.tyres(); this.root.visible = on; if (on) { this.crew(); this.pose(.8, 0); } else this.tr?.cast([]); this.root.updateMatrixWorld(true); }

  // ---------------------------------------------------------------- the stop itself
  begin(car, d) {
    const c = this.c; this.build(); this.tyres(); this.crew(); this.on = true; this.done = 1; this.t = 0; this.D = Math.max(d, 24); this.S = 2.1 + Math.random() * .7; this.T = IN + this.S + OUT; this.z = -this.D; this.v = this.D * 2 / IN; this.lap = c.player().lap; this.shot = 0; this.late = 0; this.nut = [0, 0, 0, 0]; this.rung = {}; this.vis = 0;
    c.race.fresh = true; car.ghost = true; this.ghost = 1; car.aero = 0; car.wantAero = false; car.boosting = false; car.draft = 0; car.gear = 2; this.root.visible = true; document.body.classList.add('pitting'); $('pittime').classList.remove('end'); this.board(0, false); this.cut(0); this.eng = 1;
  }
  stop() { if (!this.on) { this.off(); return; } this.on = false; this.off(); const car = this.c.car(); if (car) car.ghost = this.ghost > 0; }
  off() { if (this.root) { this.root.visible = false; this.tr?.cast([]); this.sp.L.length = 0; } if (this.wh) this.wh.forEach(w => { w.w.sp.visible = true; w.a.visible = w.b.visible = false; }); if (this.mine) { this.mine = false; if (this.c.cams) { this.c.cams.film = null; this.c.cams.cutNext = true; } } document.body.classList.remove('pitting'); }
  cut(n) { this.shot = n; this.c.cams.cutNext = true; }
  // moves the car: brakes to the box, stands still, pulls away
  drive(dt, car) {
    const c = this.c, T = c.T, t = this.t += dt; let a = 0; if (t < IN) { a = -this.D * 2 / IN / IN; this.v = Math.max(0, this.D * 2 / IN * (1 - t / IN)); this.z = -this.D * (1 - t / IN) ** 2; } else if (t < IN + this.S) { this.v = 0; this.z = 0; } else { const q = t - IN - this.S; a = 15; this.v = a * q; this.z = .5 * a * q * q; }
    if (t >= this.T) { this.leave(car); return; }
    // follow the lane, and settle exactly into the box
    const B = this.box(), s = ((B.s + this.z) % T.L + T.L) % T.L, i = Math.floor(s / T.ds) % T.n, j = (i + 1) % T.n, f = s / T.ds - Math.floor(s / T.ds), tx = lerp(T.tx[i], T.tx[j], f), tz = lerp(T.tz[i], T.tz[j], f), k = smooth(26, 6, Math.abs(this.z)), side = Math.sign(this.lat) * -2.9 * smooth(5, 34, -this.z) + Math.sign(this.lat) * -2.2 * smooth(3, 26, this.z), l = this.lat + side; let x = lerp(T.x[i], T.x[j], f) - tz * l, z = lerp(T.z[i], T.z[j], f) + tx * l; x = lerp(x, this.wx(0, this.z), k); z = lerp(z, this.wz(0, this.z), k); const yaw = this.v > .6 ? Math.atan2(x - (this.px ?? x), z - (this.pz ?? z)) : car.yaw; if (this.px !== undefined && Math.hypot(x - this.px, z - this.pz) > .001 && this.v > .6) { const dy = Math.atan2(Math.sin(yaw - car.yaw), Math.cos(yaw - car.yaw)); car.yaw = Math.abs(dy) > .5 ? yaw : car.yaw + dy * Math.min(1, dt * 30); } else if (this.px === undefined) car.yaw = Math.atan2(tx, tz); this.px = x; this.pz = z; if (t > IN - .05 && t < IN + this.S) car.yaw = damp(car.yaw, car.yaw + Math.atan2(Math.sin(this.yaw - car.yaw), Math.cos(this.yaw - car.yaw)), 14, dt);
    car.x = x; car.z = z; car.vx = this.v; car.vy = car.r = 0; car.v = this.v; car.kmh = this.v * 3.6; car.t += dt; const go = t > IN + this.S; car.thr = damp(car.thr, go ? 1 : t > IN + this.S * .8 ? .45 : 0, 12, dt); car.brk = damp(car.brk, t < IN ? .9 : go ? 0 : .3, 14, dt); car.steer = damp(car.steer, 0, 10, dt); car.sIn = damp(car.sIn, 0, 10, dt); car.gear = this.v > 24 ? 2 : 1; car.reverse = false; car.shift = 0; car.rpm = damp(car.rpm, go ? clamp(7600 + this.v * 210, 0, 12000) : t > IN + this.S * .8 ? 8200 + 900 * Math.sin(t * 40) : Math.max(SPEC.idle, this.v * 170), 12, dt); car.ax = damp(car.ax, a, 12, dt); car.ay = 0;
    car.p = T.probe(x, z, car.hint, car.p); car.hint = car.p.i; car.off = 0; car.rough = 0; const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw), near = Math.abs(this.z) < 12 ? .03 : 0; car.w.forEach((w, n) => { const px = n % 2 ? -.8 : .8, pz = n < 2 ? SPEC.a : -SPEC.b; w.wx = x + cs * px + sn * pz; w.wz = z - sn * px + cs * pz; T.probe(w.wx, w.wz, w.hint ?? car.hint, w.o); w.hint = w.o.i; w.g = w.o.y + near; w.surf = 'road'; const spin = go && n > 1 ? smooth(.75, 0, t - IN - this.S) : 0; w.slip = damp(w.slip, Math.max(spin, t < IN && t > IN - .5 ? .22 : 0), 16, dt); w.heat = clamp(w.heat + dt * (car.brk * this.v * .012 - .2 * w.heat), .02, 1); car.wsp[n] = this.v + spin * 16; const up = t > IN + this.S * .05 && t < IN + this.S * .94; car.spin[n] = (car.spin[n] + (up ? 0 : car.wsp[n]) / .357 * dt) % (Math.PI * 200); });
    const [f1, f2, r1, r2] = car.w.map(w => w.g), u = t < IN ? 0 : (t - IN) / this.S, lift = .115 * smooth(.03, .10, u) * (1 - smooth(.93, .965, u)); this.lift = lift; car.gp = damp(car.gp, Math.atan2((f1 + f2 - r1 - r2) / 2, 3.4), 40, dt); car.gr = damp(car.gr, Math.atan2((f2 + r2 - f1 - r1) / 2, 1.57), 40, dt); car.y = (f1 + f2 + r1 + r2) / 4 + lift; car.heave = damp(car.heave, u > .93 && u < 1 ? -.028 : 0, u > .93 ? 26 : 10, dt); car.pit = damp(car.pit, clamp(-car.ax * .0011, -.022, .026), 9, dt); car.rol = damp(car.rol, 0, 9, dt); if (car.batt < 1) car.batt = Math.min(1, car.batt + dt * .03);
    if (u >= .92 && !car.fresh) { car.fresh = GRIP; }
    if (t > .1) c.race.offT = 0;
  }
  leave(car) {     // back on the circuit, on the pit side of the road, already rolling
    const c = this.c, T = c.T, s = car.p.s, b = car.batt, n = car.events, sp = car.spin.slice(), lat = Math.sign(this.lat) * (HW - 2.3), s1 = (s + 105) % T.L, v = Math.min(66, T.v[Math.round(s1 / T.ds) % T.n] * .96); car.reset(s1, lat, v); car.batt = b; car.spin = sp; car.events = n; car.gear = 1 + SPEC.gears.findIndex(g => v * 3.6 < g * .9); car.thr = 1; car.brk = 0; car.hold = false; this.px = this.pz = undefined; this.on = false; this.off(); this.ghost = 1.8; car.ghost = true; c.keysOff(); c.say('Race engineer', `Good stop, ${this.S.toFixed(1)} seconds. Fresh tyres, push now.`, 3.6);
  }
  // ---------------------------------------------------------------- picture, sound and crew, once per drawn frame
  update(dt, clock) {
    if (!this.on) return; const c = this.c, t = this.t; this.mine = true; const u = (t - IN) / this.S; this.pose(u, dt); this.sparks(u, dt); this.tr?.update(dt, clock); this.sp.update(dt); this.sound(u); this.look(u, dt); c.cams.film = this.eye; const shown = clamp(t - IN, 0, this.S), end = u >= 1; this.board(shown, end); $('pitsec').textContent = shown.toFixed(1); $('pittime').classList.toggle('end', end); this.focus.set(this.ox, this.oy, this.oz); this.eng = u > 0 && u < .8 ? .55 : 1; this.root.updateMatrixWorld(true);
  }
  pose(u, dt) {
    if (!this.team) return; const S = this.S || 2.4, t = u * S, gs = this.gs, me = this.c.me, near = smooth(-.42, -.06, t), away = smooth(1, 1.16, u), v = new V3();
    this.team.forEach((k, i) => {
      const w = this.wh[i], R = me.wheels[i], late = (i % 3) * .018, off = smooth(.24 + late, .34 + late, u), old = smooth(.26 + late, .44 + late, u), fit = smooth(.40 + late, .60 + late, u), out = 1 - near, hx = R.x, gun1 = u > .05 && u < .25 + late, gun2 = u > .60 + late && u < .84 + late, s = k.s, y0 = this.gy(hx, k.wz) - this.oy, hub = .357 + (this.lift || 0) * .55;
      // wheel gun and its man, straight in front of the nut
      const press = gun1 || gun2 ? 1 : 0; k.pr = damp(k.pr ?? 0, press, 22, dt || 1); const gx = hx + s * (.53 + R.h * .2 + (1 - k.pr) * .20 + out * .45 + away * .5 + (u > .25 && u < .6 ? .26 : 0)), gz = k.wz - k.f * (u > .25 && u < .6 ? .10 : 0); this.stand(k.g, gx + s * .60, gz, -s * Math.PI / 2, press ? 'gunon' : 'gunup'); if (u > .9) k.g.act = 'gunup';
      const g = this.guns[i]; if (g) { g.position.set(gx, y0 + lerp(.42, hub, k.pr), gz); g.rotation.set(0, -s * Math.PI / 2, 0); }
      // the old wheel comes off towards the middle of the car, the new one from the other side
      const ox = lerp(hx, s * 1.62, smooth(0, .7, old)), oz = k.wz - k.f * .78 * smooth(.35, 1, old); w.a.visible = u > .24 + late; w.a.position.set(ox, y0 + lerp(hub, .39, old), oz); w.a.rotation.set(R.sp?.rotation.x || 0, s * .5 * old, 0);
      const nx = lerp(s * 1.46, hx, smooth(.35, 1, fit)) + s * (1 - near) * .2, nz = k.wz + k.f * .86 * (1 - smooth(0, .8, fit)); w.b.visible = u < 1.5 && (u < .64 + late); w.b.position.set(nx, y0 + lerp(.47, hub, fit), nz); w.b.rotation.set(1.1, s * .32 * (1 - fit), 0); R.sp.visible = !this.on || !(u > .24 + late && u < .64 + late);
      this.stand(k.o, lerp(s * 1.92, s * 2.18, old) + s * out * .7 + s * away * .3, k.wz - k.f * lerp(.62, .98, old), -s * Math.PI / 2 + k.f * s * -.35, u > .12 && u < .40 ? 'grab' : u >= .40 ? 'lift' : 'ready');
      this.stand(k.n, nx + s * (.62 + away * .5), nz + k.f * .10 * (1 - fit), -s * Math.PI / 2 - k.f * s * .10, u > .46 && u < .68 ? 'grab' : u >= .68 ? 'ready' : 'lift');
    });
    // jacks: the front one steps in from the side as soon as the car stands, and clears the way before it leaves
    const jf = smooth(-.10, .14, t), go = smooth(.90, 1.0, u), pump = smooth(.03, .10, u) * (1 - smooth(.93, .965, u)), fx = -gs * (2.1 * (1 - jf) + 2.7 * go), fz = 3.05 + .7 * (1 - jf) + .5 * go, fy = -gs * (.7 * (1 - jf) + .9 * go); if (this.jf) { this.jf.position.set(fx, this.gy(fx, fz) - this.oy, fz); this.jf.rotation.set(-.10 * (1 - pump), fy, 0); } this.stand(this.jm, fx + Math.sin(fy) * 1.72, fz + Math.cos(fy) * 1.72, Math.PI + fy, go > .5 ? 'run' : 'lever');
    const jr = smooth(-.05, .20, t), rx = gs * 1.7 * (1 - jr), rz = -2.95 - .5 * (1 - jr) - .5 * go; if (this.jr) { this.jr.position.set(rx, this.gy(rx, rz) - this.oy, rz); this.jr.rotation.set(-.10 * (1 - pump) * -1, Math.PI - gs * .5 * (1 - jr), 0); } this.stand(this.jn, rx + Math.sin(this.jr?.rotation.y ?? Math.PI) * 1.72, rz + Math.cos(this.jr?.rotation.y ?? Math.PI) * 1.72, this.jr?.rotation.y - Math.PI, 'lever');
    this.st.forEach((p, i) => { const s = i ? -1 : 1, k = smooth(-.15, .15, t); this.stand(p, s * (1.28 + .9 * (1 - k) + away * .9), -.10, -s * Math.PI / 2, u > 1 ? 'ready' : 'steady'); });
    this.stand(this.go1, gs * 1.75, 4.55, Math.PI - gs * .35, u > .97 ? 'send' : 'guard'); this.stand(this.fire, -gs * 3.0, 4.3, Math.PI * .72 * -gs * -1 + Math.PI, 'guard'); this.obs.forEach((p, i) => this.stand(p, gs * (3.05 + .1 * i), [-1.9, .1, 1.9][i], -gs * Math.PI / 2 + (i - 1) * .2, i === 1 && u > 1 ? 'fist' : i === 1 ? 'idle' : 'guard')); void v; void dt;
  }
  sparks(u, dt) { if (!this.team || !(u > 0 && u < 1)) return; const P = new V3(); this.team.forEach((k, i) => { const l = (i % 3) * .018, hot = u > .07 && u < .23 + l || u > .64 + l && u < .82 + l; if (!hot) return; const R = this.c.me.wheels[i], hx = R.x + k.s * (R.h + .02), n = 620 * dt * (this.c.phone() ? .6 : 1); this.at(hx, .357 + (this.lift || 0) * .55, k.wz, P); for (let j = 0; j < n || Math.random() < n - j; j++) { if (j > 40) break; const a = Math.random() * 6.283, sp = 2 + Math.random() * 5.5, o = 1.2 + Math.random() * 3.4, lx = k.s * o, lz = Math.cos(a) * sp, y = Math.sin(a) * sp * .8 + 1.4; this.sp.add(P.x, P.y, P.z, this.cs * lx + this.sn * lz, y, -this.sn * lx + this.cs * lz, Math.random() < .3 ? [5, 3.6, 1.7] : [4.6, 1.75, .30], .16 + Math.random() * .42, 1.6, .020, 9.8); } }); }
  sound(u) { const s = this.c.snd, R = this.rung, one = (k, at, f) => { if (u >= at && !R[k]) { R[k] = 1; f(); } }; one('a', .05, () => { s.one('gun1', .85, 1.04); s.one('gun2', .6, .97); }); one('j', .03, () => s.one('clank', .55, .8)); one('b', .15, () => s.one('gun2', .7, 1.08)); one('c', .30, () => s.one('clank', .5, 1.1)); one('d', .56, () => s.one('clank', .6, .9)); one('e', .62, () => { s.one('gun1', .9, .98); s.one('gun2', .55, 1.06); }); one('f', .73, () => s.one('gun1', .55, 1.1)); one('g', .945, () => { s.one('clank', .9, .62); s.one('hit2', .30, .7, 900); }); one('h', 1, () => s.one('shift', .25, 1)); }
  look(u, dt) {
    const e = this.eye, gs = this.gs, t = this.t, side = -gs, n = u < .46 ? 0 : u < .90 ? 1 : 2; if (n !== this.shot) this.cut(n); const P = (x, y, z, o) => this.at(x, y, z, o), tall = innerHeight > innerWidth ? 1.5 : 1;
    if (n === 0) { const k = clamp(t / (IN + this.S * .46)); P(side * lerp(2.15, 1.7, k), lerp(.62, .74, k), lerp(9.4, 8.5, k), e.p); P(-side * .22, 1.62, 0, e.l); e.fov = 40 * tall; }
    else if (n === 1) { const k = (u - .46) / .44; P(side * lerp(2.75, 2.55, k), lerp(.60, .66, k), lerp(4.35, 4.1, k), e.p); P(side * .80, .56, 1.45, e.l); e.fov = 37 * tall; }
    else { const k = (t - IN - this.S * .9) / (OUT + .2); P(side * lerp(2.35, 2.7, k), lerp(.72, .95, k), lerp(-6.4, -5.9, k), e.p); P(0, .75, Math.min(26, Math.max(0, this.z) * .85), e.l); e.fov = lerp(40, 33, k) * tall; }
    e.near = .1; void dt;
  }
}
