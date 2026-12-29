// Ghost car: your best lap, or a friend's, driven again beside you as a see-through car. Practice only.
// It is a picture, not a car: no contact, no slipstream, no shadow, no reflection, no sound.
import * as THREE from 'three';
import { NetCar } from './netcar.js';
import { buildCar } from './car.js';
import { CARS } from './livery.js';
import { MAPS } from './maps.js';
import { fillPose, poseRoot } from './rivals.js';
import { clamp, lerp, smooth, damp, fmtTime } from './util.js';

const V = 1, REC = 8, CM = .05, MAXTEXT = 20000, KEY = (map, hand) => `hgp-ghost-${map}-${hand}`, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), i16 = v => clamp(Math.round(v), -32767, 32767);

// ---------------------------------------------------------------- the recording: 8 bytes a sample, about 11 KB for a 100 second lap
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); };
function decode(r) {
  if (!r || typeof r !== 'object' || r.v !== V || !MAPS.some(m => m.id === r.map) || !['easy', 'real'].includes(r.hand) || !Number.isInteger(r.ms) || r.ms < 10e3 || r.ms > 900e3 || !Number.isInteger(r.car) || !CARS[r.car] || !(r.hz >= 1 && r.hz <= 20) || typeof r.d !== 'string' || r.d.length > MAXTEXT) return null;
  let s; try { s = atob(r.d); } catch { return null; } const n = s.length / REC; if (!Number.isInteger(n) || Math.abs(n - r.ms / 1000 * r.hz) > 3) return null;
  const v = new DataView(new ArrayBuffer(s.length)); for (let i = 0; i < s.length; i++) v.setUint8(i, s.charCodeAt(i)); const out = { n, hz: r.hz, end: r.ms / 1000, x: new Float32Array(n), z: new Float32Array(n), yaw: new Float32Array(n), v: new Float32Array(n) };
  for (let i = 0; i < n; i++) { const o = i * REC; out.x[i] = v.getInt16(o, true) * CM; out.z[i] = v.getInt16(o + 2, true) * CM; out.yaw[i] = v.getInt16(o + 4, true) / 1e4; out.v[i] = v.getUint16(o + 6, true) / 100; } return out;
}
export const checkGhost = r => !!decode(r);
export function ghostOf(map, hand) { const k = KEY(map, hand); if (memory.has(k)) return memory.get(k); let r = null; try { r = JSON.parse(localStorage.getItem(k)); } catch { } if (!decode(r) || r.map !== map || r.hand !== hand) r = null; memory.set(k, r); return r; }
const memory = new Map();
function keepGhost(r) { const k = KEY(r.map, r.hand); memory.set(k, r); try { localStorage.setItem(k, JSON.stringify(r)); } catch { } }      // no room in the browser: it lasts until the page closes

// writes the running lap down, ten times a second. Long laps drop to five afterwards, so the text stays small
class Recorder {
  constructor() { this.a = []; }
  reset() { this.a.length = 0; }
  take(t, c) { const i = this.a.length; if (t < i / 10 - 1e-6 || i > 9000) return; const late = t - i / 10; if (late > .15) { this.broken = true; return; } const s = Math.sin(c.yaw), k = Math.cos(c.yaw); this.a.push([c.x - (s * c.vx + k * c.vy) * late, c.z - (k * c.vx - s * c.vy) * late, wrap(c.yaw - c.r * late), Math.max(0, c.v)]); }
  pack(map, hand, ms, car) { let hz = 10, a = this.a; while (Math.ceil(a.length * REC / 3) * 4 > MAXTEXT - 200) { a = a.filter((_, i) => i % 2 === 0); hz /= 2; } const v = new DataView(new ArrayBuffer(a.length * REC)); a.forEach(([x, z, y, s], i) => { const o = i * REC; v.setInt16(o, i16(x / CM), true); v.setInt16(o + 2, i16(z / CM), true); v.setInt16(o + 4, i16(y * 1e4), true); v.setUint16(o + 6, clamp(Math.round(s * 100), 0, 65535), true); }); const r = { v: V, map, hand, ms, car, hz, d: b64(new Uint8Array(v.buffer)) }; return decode(r) ? r : null; }
}

// ---------------------------------------------------------------- how it looks: cool glass, bright at the edges
const VERT = `varying vec3 vN, vP; void main(){ vec4 p = vec4(position, 1.); vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vec4 m = modelViewMatrix * p; vP = m.xyz; vN = normalMatrix * n; gl_Position = projectionMatrix * m; }`;
class Glass {
  constructor(X, scene, car) {
    this.m = buildCar(X, CARS[car], { lod: true }); this.u = { uA: { value: 0 }, uE: { value: 1 } }; const root = this.m.root, L = [];
    // first only its depth, then its nearest surface: so you never see the inside of the car through its skin
    const deep = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }', colorWrite: false, transparent: true, side: THREE.DoubleSide });
    const skin = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      fragmentShader: 'varying vec3 vN, vP; uniform float uA, uE; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vP))); f = f * f; vec3 c = mix(vec3(.16, .36, .52), vec3(.78, .95, 1.), f); gl_FragColor = vec4(c * uE, uA * mix(.26, .92, f)); }' });
    root.traverse(o => { if (o.isMesh) L.push(o); }); for (const o of L) { if (o.material.transparent || o === this.m.screen || this.m.mirrors.includes(o)) { o.removeFromParent(); continue; } const c = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, skin, o.count) : new THREE.Mesh(o.geometry, skin); if (o.isInstancedMesh) c.instanceMatrix = o.instanceMatrix; o.material = deep; o.renderOrder = 30; c.renderOrder = 31; o.layers.set(0); c.layers.set(0); o.frustumCulled = c.frustumCulled = false; o.add(c); }
    this.m.drv.visible = this.m.head.visible = true; root.visible = false; scene.add(root); this.sph = new THREE.Sphere(new THREE.Vector3(), 3.2);
    this.S = { heave: 0, pitch: 0, roll: 0, omega: 0, steer: 0, spin: [0, 0, 0, 0], drop: [0, 0, 0, 0], aero: 0, heat: [0, 0, 0, 0], rain: false };
  }
}

// ---------------------------------------------------------------- the ghost itself
export const ghost = {
  on: false, live: false, rec: new Recorder(), friend: null, now: null, name: '', prog: 0,
  // set up for a run. o: { X, scene, T, map, hand, on, solo }
  line(o) {
    Object.assign(this, { X: o.X, scene: o.scene, map: o.map, hand: o.hand, solo: o.solo }); this.rec.reset(); this.rec.broken = false; if (this.T !== o.T) { this.T = o.T; this.car = null; } this.load(o.on);
  },
  // choose what to drive against: a friend's lap if one was picked for this circuit and handling, otherwise your own best
  load(on) {
    this.on = on; const f = this.friend && this.friend.r.map === this.map && this.friend.r.hand === this.hand ? this.friend : null, r = f ? f.r : ghostOf(this.map, this.hand); if (r !== this.src) { this.src = r; this.now = decode(r); this.tr = null; } this.name = f ? f.name : ''; this.ms = r?.ms || 0; this.live = !!(this.solo && on && this.now); if (!this.live) this.hide(); else if (!this.glass && this.X) this.glass = new Glass(this.X, this.scene, r.car);
  },
  // a friend's recording, or null to go back to your own. Returns false if it cannot be used
  rival(r, name = 'Friend') { if (r && !decode(r)) return false; this.friend = r ? { r, name: String(name).slice(0, 20) } : null; if (this.map) this.load(this.on); this.changed?.(); return true; },
  hide() { if (this.glass) this.glass.m.root.visible = false; this.k = 0; this.shown = false; },
  tick(t, c) { this.rec.take(t, c); },
  // a lap is over. good: it may count. Returns true if it became the new ghost
  lap(good, t, car) {
    const r = good && !this.rec.broken ? this.rec.pack(this.map, this.hand, Math.round(t * 1000), car) : null, old = ghostOf(this.map, this.hand); this.rec.reset(); this.rec.broken = false; if (!r || old && old.ms <= r.ms) return false;
    keepGhost(r); this.load(this.on); this.changed?.(); return true;
  },
  // when the chosen lap passed each 25 metres, for the time difference on the display. Only needed against a friend
  ref() {
    if (!this.live || !this.name) return null; if (this.tr) return this.tr; const { now: g, T } = this, tr = []; let p = 0, h = -1; const o = {};
    for (let i = 0; i < g.n; i++) { T.probe(g.x[i], g.z[i], h, o); h = o.i; let s = o.s; if (i && s < p - T.L / 2) break; if (!i && s > T.L / 2) s = 0; if (i) for (let q = Math.ceil(p / 25); q * 25 <= s; q++) tr[q] = +((i - 1 + (q * 25 - p) / Math.max(.01, s - p)) / g.hz).toFixed(3); else tr[0] = 0; p = s; } return this.tr = tr;
  },
  at(t) {      // where it is t seconds into its lap
    const g = this.now, f = clamp(t * g.hz, 0, g.n - 1), i = Math.min(g.n - 2, Math.floor(f)), u = f - i, q = (a, k) => a[clamp(k, 0, g.n - 1)], cr = a => { const p1 = a[i], p2 = a[i + 1], m1 = i ? (p2 - q(a, i - 1)) / 2 : p2 - p1, m2 = i + 2 < g.n ? (a[i + 2] - p1) / 2 : p2 - p1, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2; };
    const dy = wrap(g.yaw[i + 1] - g.yaw[i]), v = lerp(g.v[i], g.v[i + 1], u), o = { x: cr(g.x), z: cr(g.z), yaw: g.yaw[i] + dy * u, vx: v, vy: 0, r: dy * g.hz, ax: (g.v[i + 1] - g.v[i]) * g.hz, prog: null }, past = t - f / g.hz; if (past > 0) { o.x += Math.sin(o.yaw) * v * past; o.z += Math.cos(o.yaw) * v * past; } return o;
  },
  // once per drawn frame. t: seconds into your lap, or null when no lap is running
  draw(dt, cam, frus, me, t, exposure) {
    if (!this.live || t === null) { if (this.shown) this.hide(); return; } const G = this.glass, end = this.now.end; if (t > end + .8) { this.hide(); return; }
    if (!this.car) { this.car = new NetCar(this.T); this.car.reset(0, 0); this.lastT = null; } const c = this.car, s = this.at(Math.max(0, t - dt)); if (this.lastT === null || t < this.lastT || !this.shown) { c.hint = -1; c.y = undefined; for (const w of c.w) w.hint = undefined; } this.lastT = t; c.b = s; c.e = { x: 0, z: 0, yaw: 0 }; c.age = 0; c.in = { steer: clamp(s.r * 3.4 / Math.max(s.vx, 6), -.35, .35), thr: s.ax > -1 ? .8 : 0, brk: clamp(-s.ax / 40), rpm: 9000, aero: 0 }; if (c.hint < 0) { this.T.probe(s.x, s.z, -1, c.p); c.hint = c.p.i; } c.step(dt); this.shown = true; this.prog = c.p.s;
    // it melts away when it would stand in your view: right on top of you, or between you and the camera
    const near = Math.hypot(c.x - me.x, c.z - me.z), eye = Math.hypot(c.x - cam.position.x, c.z - cam.position.z), want = smooth(1.6, 5.5, near) * smooth(2.5, 6, eye) * (1 - smooth(end, end + .8, t)); this.k = damp(this.k || 0, want, 9, dt); const root = G.m.root; poseRoot(root, c); G.sph.center.copy(root.position); const see = this.k > .02 && eye < 900 && frus.intersectsSphere(G.sph); root.visible = see; if (!see) return;
    fillPose(G.S, c, 0); G.S.rain = false; G.m.pose(G.S); root.updateMatrixWorld(true); G.u.uA.value = this.k; G.u.uE.value = 1 / Math.max(.05, exposure);
  },
  // the line under the switch in the garage
  get note() { if (!this.now) return 'No ghost yet. Drive one clean lap and it will race you.'; return this.name ? `${this.name}’s lap, ${fmtTime(this.ms / 1000)}` : `Your best lap, ${fmtTime(this.ms / 1000)}`; }
};
