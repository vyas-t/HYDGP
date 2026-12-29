// Fifteen driving cameras, plus the orbit used on the title screen.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, noise } from './util.js';
export const CAMS = ['Chase near', 'Chase far', 'Cockpit', 'Helmet visor', 'T-cam above driver', 'Nose', 'Front wheel', 'Helicopter', 'TV trackside', 'Front, looking back', 'Driver eyes (FPV)', 'Front wing', 'Rear wheel', 'Drone', 'Rear wing'];
export class Cameras {
  constructor(T, G, props) { this.T = T; this.G = G; this.tv = props.tv; this.cam = new THREE.PerspectiveCamera(60, 1, .1, 15000); this.mode = 0; this.yaw = 0; this.back = false; this.tvi = -1; this.t = 0; this.fov = 60; this.p = new THREE.Vector3(); this.l = new THREE.Vector3(); this.cutNext = true; this.o = { a: .6, h: 1.2, d: 6.2 }; this.lookx = 0; this.sway = new THREE.Vector3(); }
  set(m) { this.mode = (m + CAMS.length) % CAMS.length; this.cutNext = true; this.tvi = -1; }
  get inside() { return !this.film && (this.mode === 2 || this.mode === 3 || this.mode === 10); }
  get far() { return this.mode === 7 || this.mode === 8 || this.mode === 13; }
  update(dt, car, model, orbit) {
    const c = this.cam, B = model.body.matrixWorld, R = model.root.matrixWorld, v = car.v, k = clamp(v / 92), cut = this.cutNext; this.t += dt; this.cutNext = false; const V = (x, y, z, M = B) => new THREE.Vector3(x, y, z).applyMatrix4(M); let roll = 0, fov = 60, near = .15, sh = 1; const up = new THREE.Vector3(0, 1, 0);
    const fromBody = (px, py, pz, lx, ly, lz, f, n = .06) => { this.p.copy(V(px, py, pz)); this.l.copy(V(lx, ly, lz)); fov = f; near = n; up.setFromMatrixColumn(B, 1); };
    let m = this.mode; if (orbit) m = 'orbit'; 
    if (this.film && !orbit) { const e = this.film; c.fov = this.fov = e.fov; c.near = e.near; c.position.copy(e.p); const gy = this.T.probe(e.p.x, e.p.z, -1, this._o ||= {}).y; if (e.p.y < gy + .16) c.position.y = gy + .16; c.up.set(0, 1, 0); c.lookAt(e.l); c.updateProjectionMatrix(); c.updateMatrixWorld(); return cut; }
    if (this.back && !orbit) { this.p.copy(V(0, 1.12, -.75)); this.l.copy(V(0, .75, -8)); fov = 66; near = .06; }
    else if (m === 0 || m === 1) {
      const want = car.yaw + clamp(Math.atan2(car.vy, Math.max(car.vx, 6)) * .55, -.5, .5) * (car.vx > 2 ? 1 : 0); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw = cut ? want : this.yaw + d * (1 - Math.exp(-dt * lerp(6.5, 11, k)));
      const far = m === 1; this.push = cut ? 0 : damp(this.push || 0, clamp(car.ax * .026, -.70, .42), car.ax < 0 ? 5 : 2.6, dt); this.out = cut ? 0 : damp(this.out || 0, clamp(car.ay * .012, -.34, .34), 3.2, dt); const dist = (far ? 8.2 : 5.5) + this.push + k * .60, h = (far ? 2.55 : 1.62) - this.push * .10, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); const tilt = -car.gp; this.lookx = damp(this.lookx, car.steer * -1.2, 4, dt);
      this.p.set(car.x - sn * dist + cs * this.out, car.y + h - Math.sin(car.gp) * dist * .9, car.z - cs * dist - sn * this.out); this.l.set(car.x + sn * 5 - cs * this.lookx * .6, car.y + (far ? .85 : .78) + Math.sin(car.gp) * 5, car.z + cs * 5 + sn * this.lookx * .6); fov = lerp(far ? 50 : 54, far ? 64 : 72, k * k); this.rl = cut ? 0 : damp(this.rl || 0, clamp(car.ay * .0011, -.03, .03), 5, dt); roll = this.rl; sh = .42; near = .2;
    }
    else if (m === 2) { this.look(dt, car); fromBody(-this.lookx * .012 + this.sway.x, .806 + this.sway.y, -.10 + this.sway.z, -this.lookx * 1.0, .672, 2.0, 66, .045); sh = .35; }
    else if (m === 3) { this.look(dt, car, 1.7); fromBody(this.sway.x * 1.6, .800 + this.sway.y * 1.6, -.06 + this.sway.z * 1.5, -this.lookx * 1.7, .690, 2.0, 80, .04); roll = this.sway.x * 1.2; sh = .8; }
    else if (m === 4) { fromBody(0, 1.10, -.555, 0, .78, 2.4, lerp(60, 66, k), .05); sh = .5; }
    else if (m === 5) { fromBody(0, .735, 1.02, 0, .40, 4.4, lerp(70, 78, k), .05); sh = .55; }
    else if (m === 6) { fromBody(1.34, .66, -.12, .80, .36, 1.9, 58, .06); sh = .7; }
    else if (m === 7) { const a = car.yaw + Math.PI + Math.sin(this.t * .11) * .9; const q = new THREE.Vector3(car.x + Math.sin(a) * 46, car.y + 34, car.z + Math.cos(a) * 46); if (cut) this.p.copy(q); else this.p.lerp(q, 1 - Math.exp(-dt * 1.5)); const d = this.p.distanceTo(V(0, 0, 0)); this.l.copy(V(0, .5, 1 + v * .08)); fov = clamp(2 * Math.atan(9 / d) * 57.3, 14, 40); near = 1; sh = 1.4; }
    else if (m === 8) {
      const ax = car.x + Math.sin(car.yaw) * v * .55, az = car.z + Math.cos(car.yaw) * v * .55; let bi = this.tvi, bd = bi < 0 ? 1e9 : Math.hypot(this.tv[bi].x - ax, this.tv[bi].z - az) - 38; this.tv.forEach((q, i) => { const d = Math.hypot(q.x - ax, q.z - az); if (d < bd) { bd = d; bi = i; } }); const nw = bi !== this.tvi; if (nw) { this.tvi = bi; this.cutTV = true; } const q = this.tv[bi]; this.p.copy(q);
      const tg = V(0, .5, .4), d = q.distanceTo(tg); if (nw || cut) this.l.copy(tg); else this.l.lerp(tg, 1 - Math.exp(-dt * 13)); fov = clamp(2 * Math.atan(4.4 / d) * 57.3, 5.5, 58); if (nw || cut) this.fov = fov; near = .5; this.l.y += noise(this.t * .9, 4) * d * .0022; this.l.x += noise(this.t * .7, 9) * d * .0022; sh = 0;
    }
    else if (m === 10) { this.look(dt, car, 1.6); fromBody(this.sway.x * 1.4, .775 + this.sway.y * 1.8, -.03 + this.sway.z * 1.4, -this.lookx * 2.1, .655, 2.0, lerp(82, 90, k), .035); roll = this.sway.x * 1.5; sh = 1; }
    else if (m === 11) { fromBody(.42, .30, 2.02, .30, .16, 6, lerp(74, 84, k), .04); sh = .9; }
    else if (m === 12) { fromBody(1.42, .72, -2.75, .55, .42, 1.2, 60, .06); sh = .7; }
    else if (m === 13) { const w = car.yaw; let d = w - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw = cut ? w : this.yaw + d * (1 - Math.exp(-dt * 2.6)); const sn = Math.sin(this.yaw + .32 * Math.sin(this.t * .23)), cs = Math.cos(this.yaw + .32 * Math.sin(this.t * .23)), q = new THREE.Vector3(car.x - sn * (12 + k * 3), car.y + 5.2 + Math.sin(this.t * .4) * .7, car.z - cs * (12 + k * 3)); this.p.copy(q); this.l.set(car.x + Math.sin(w) * 5, car.y + .4, car.z + Math.cos(w) * 5); fov = lerp(48, 62, k); near = .4; roll = clamp(d * .5, -.14, .14); sh = .2; }
    else if (m === 14) { fromBody(0, 1.30, -2.75, 0, .62, 3.2, lerp(66, 76, k), .05); sh = .5; }
    else if (m === 9) { fromBody(-.85, 1.45, 5.3, .1, .5, -.4, 52, .15); up.set(0, 1, 0); sh = .4; }
    else { this.p.copy(V(Math.sin(this.o.a) * this.o.d, this.o.h, Math.cos(this.o.a) * this.o.d, R)); this.l.copy(V(this.o.lx || 0, .5, 0, R)); fov = this.o.f || 34; near = .1; sh = 0; }
    const g = this.G.landAt(this.p.x, this.p.z), pr = this.T.probe(this.p.x, this.p.z, -1, this._o ||= {}); const fl = Math.abs(pr.lat) < pr.bar + 6 ? pr.y : Math.max(g.y, pr.y - 3); if (this.p.y < fl + .22) this.p.y = fl + .22;
    if (!orbit && m !== 7 && m !== 8) fov = clamp(fov * (this.fovK || 1), 30, 112); this.fov = cut ? fov : damp(this.fov, fov, m === 8 ? 5 : 7, dt); c.fov = this.fov; c.near = near; c.position.copy(this.p); c.up.copy(up);
    if (sh > 0) { const a = sh * (.0016 * k * k + .0050 * clamp(car.rough) * clamp(v / 30) + (this.hit = damp(this.hit || 0, 0, 6, dt)) * .02), t = this.t * 31; this.l.x += noise(t, 1.3) * a * 5; this.l.y += noise(t, 7.7) * a * 5; this.l.z += noise(t, 3.1) * a * 5; }
    c.lookAt(this.l); if (roll) c.rotateZ(roll); c.updateProjectionMatrix(); c.updateMatrixWorld(); const cc = cut || this.cutTV; this.cutTV = false; return cc;
  }
  look(dt, car, k = 1) {   // eyes go to the corner; the head is pushed about by g-force
    const T = this.T, i = car.p.i, j = (i + Math.round(clamp(12 + car.v * .55, 14, 50) / T.ds)) % T.n, a = Math.atan2(T.tx[j], T.tz[j]) - car.yaw; this.lookx = damp(this.lookx, -clamp(Math.atan2(Math.sin(a), Math.cos(a)), -.55, .55) * (car.v > 4 ? 1 : 0), 4, dt);
    this.sway.x = damp(this.sway.x, clamp(-car.ay * .0007, -.03, .03), 7, dt); this.sway.z = damp(this.sway.z, clamp(-car.ax * .0007, -.02, .035), 7, dt); this.sway.y = damp(this.sway.y, noise(car.t * 11, 3) * .004 * clamp(car.v / 60) * (1 + car.rough * 3), 20, dt);
  }
}
