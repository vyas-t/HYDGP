// The other thirteen cars: models, drivers, and contact between cars.
import * as THREE from 'three';
import { buildCar } from './car.js';
import { Car, Pilot, SPEC } from './physics.js';
import { HW } from './track.js';
import { clamp, damp, lerp, rng } from './util.js';

export class Rival {
  constructor(X, scene, def) { this.def = def; this.m = buildCar(X, def, { lod: true }); this.m.root.visible = false; scene.add(this.m.root); this.S = { heave: 0, pitch: 0, roll: 0, omega: 0, steer: 0, spin: [0, 0, 0, 0], drop: [0, 0, 0, 0], aero: 0, heat: [0, 0, 0, 0], rain: false }; this.sph = new THREE.Sphere(new THREE.Vector3(), 3.2); }
  // another player's own design, or the team's colours again
  wear(d) { if (this.def === d) return; this.def = d; this.m.setTeam(d); if (this.m.garland) this.m.garland.visible = !!d.garland; }
  enter(T, q, skill) { const g = T.grid(q); this.car = new Car(T); this.car.batt = 1; this.car.reset(g.s, g.lat); this.car.assist = { tc: 1, abs: 1, stab: 1, auto: true, wings: true }; this.pilot = new Racer(T, skill, q); this.lap = -1; this.done = 0; this.best = null; this.last = null; this.lt = 0; }
  sync(cam, fr, t, chase) { const c = this.car, r = this.m.root; if (!c) return; if (this.off) { r.visible = false; return; } poseRoot(r, c); this.sph.center.copy(r.position); const d = r.position.distanceTo(cam.position), v = d < 900 && fr.intersectsSphere(this.sph); r.visible = v; if (!v) return; this.m.near(d < 44 || chase); fillPose(this.S, c, t); this.m.pose(this.S); }
}
export function poseRoot(r, c) { r.position.set(c.x, c.y, c.z); r.rotation.order = 'YXZ'; r.rotation.set(-c.gp, c.yaw, -c.gr); r.updateMatrixWorld(true); }
export function fillPose(S, c, t) { S.heave = c.heave; S.pitch = c.pit; S.roll = c.rol; S.omega = c.wsp[0] / .357; S.steer = c.steer; S.wheel = c.sIn * 1.5; S.spin = c.spin; S.aero = c.aero; for (let i = 0; i < 4; i++) { S.heat[i] = c.w[i].heat > .25 ? c.w[i].heat - .1 : 0; const f = i < 2 ? SPEC.a : -SPEC.b, s = i % 2 ? -.8 : .8; S.drop[i] = clamp(c.w[i].g - (c.y + Math.sin(c.gp) * f - Math.sin(c.gr) * s), -.05, .08); } S.rain = c.aero > .5 ? false : (c.brk > .1 || c.batt < .15) && (t * 8 | 0) % 2 === 0; }

// Follows the racing line, looks for a way past, and does not drive into the back of people
export class Racer extends Pilot {
  constructor(T, skill, q) { super(T, skill); this.off = 0; this.want = 0; this.r = rng(q * 77 + 5); this.base = skill; this.nerve = .5 + this.r() * .5; this.ph = this.r() * 100; this.hold = 1; }
  think(c, cars, pace) {
    const T = this.T, v = Math.max(c.v, 8), L = T.L; let block = null, bd = 1e9; const lane = T.line[c.p.i] + this.off; this.k = this.base * pace * (1 + .012 * Math.sin(c.t * .31 + this.ph));
    for (const o of cars) { if (o === c) continue; let d = o.p.s - c.p.s; if (d > L / 2) d -= L; if (d < -L / 2) d += L; if (d > 0 && d < 9 + v * .75 && Math.abs(o.p.lat - c.p.lat) < 2.7 && d < bd) { bd = d; block = o; } }
    const lim = HW - 1.3, line = T.line[(c.p.i + Math.round(v * .5 / T.ds)) % T.n]; this.hold = 1;
    if (block) { const closing = c.v - block.v; if (closing > -1.5 || bd < 14) { const left = block.p.lat - 3.1, right = block.p.lat + 3.1, a = left > -lim, b = right < lim; let side = 0; if (a && b) side = Math.abs(left - line) < Math.abs(right - line) ? -1 : 1; else side = a ? -1 : b ? 1 : 0; if (side) this.want = (side < 0 ? left : right) - line; } if (bd < 7.5 + Math.max(0, closing) * .55 && Math.abs(block.p.lat - c.p.lat) < 2.05) this.hold = clamp(1 - (8 - bd) * .16 - Math.max(0, closing) * .11, 0, 1); }
    else { let beside = 0; for (const o of cars) { if (o === c) continue; let d = o.p.s - c.p.s; if (d > L / 2) d -= L; if (d < -L / 2) d += L; if (Math.abs(d) < 6.5 && Math.abs(o.p.lat - c.p.lat) < 3.5) beside = Math.sign(c.p.lat - o.p.lat) || 1; } if (beside) this.want = clamp(this.want + beside * .06, -5, 5); else this.want *= .985; }
    this.want = clamp(this.want, -lim - line, lim - line);
  }
  drive(c, dt = 1 / 120) {
    this.off = damp(this.off, this.want, 1.5, dt); const T = this.T, v = Math.max(c.v, 6), n = T.n, i = c.p.i, la = clamp(5 + v * .30, 7, 34), j = (i + Math.round(la / T.ds)) % n, lat = clamp(T.line[j] + this.off, -HW + 1.2, HW - 1.2), tx = T.x[j] - T.tz[j] * lat, tz = T.z[j] + T.tx[j] * lat, dx = tx - c.x, dz = tz - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = dx * sn + dz * cs, l = dx * cs - dz * sn, k = 2 * l / (f * f + l * l), aL = 1.72 * (9.81 + .6 * 3.95 * v * v / 800), dM = Math.min(.33, 3.4 * aL / Math.max(v * v, 60) * .96 + .112);
    const want = 3.4 * k * (1 + .00042 * v * v), e = T.vbrake[(i + Math.round(v * .10 / T.ds)) % n] * this.k * (1 - Math.min(.08, Math.abs(this.off) * .012)) - c.v; if (f < 0) return { steer: Math.sign(l || 1), thr: .3, brk: 0, analog: true };
    return { steer: clamp(want / dM * 1.25, -1, 1), thr: clamp(e * .45 + .25) * clamp(1.5 - Math.abs(c.vy) * .12) * this.hold, brk: Math.max(clamp(-e * .22 - .06), this.hold < .45 && c.v > 14 ? .55 * (1 - this.hold) : 0), analog: true, boost: c.zone && c.batt > .4 };
  }
}
// cars are pairs of circles; push them apart and share the speed difference
export function contacts(cars, dt) {
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    const A = cars[a], B = cars[b], X = B.x - A.x, Z = B.z - A.z; if (X * X + Z * Z > 42) continue; const sa = Math.sin(A.yaw), ca = Math.cos(A.yaw), sb = Math.sin(B.yaw), cb = Math.cos(B.yaw); let best = 0, hx = 0, hz = 0, pa = 0, pb = 0;
    for (const i of [1.75, 0, -1.6]) for (const j of [1.75, 0, -1.6]) { const dx = X + sb * j - sa * i, dz = Z + cb * j - ca * i, d = Math.hypot(dx, dz), o = 1.94 - d; if (o > best) { best = o; hx = dx / (d || 1); hz = dz / (d || 1); pa = i; pb = j; } }
    if (!best) continue; const ka = A.hold ? 0 : .5, kb = B.hold ? 0 : .5; A.x -= hx * best * ka; A.z -= hz * best * ka; B.x += hx * best * kb; B.z += hz * best * kb;
    const av = [sa * A.vx + ca * A.vy, ca * A.vx - sa * A.vy], bv = [sb * B.vx + cb * B.vy, cb * B.vx - sb * B.vy], vn = (bv[0] - av[0]) * hx + (bv[1] - av[1]) * hz; if (vn >= 0) continue; const J = -vn * .58; av[0] -= hx * J; av[1] -= hz * J; bv[0] += hx * J; bv[1] += hz * J; A.vx = sa * av[0] + ca * av[1]; A.vy = ca * av[0] - sa * av[1]; B.vx = sb * bv[0] + cb * bv[1]; B.vy = cb * bv[0] - sb * bv[1];
    const la = hx * ca - hz * sa, lb = hx * cb - hz * sb; A.r -= clamp(la * pa * J * .055, -.35, .35); B.r += clamp(lb * pb * J * .055, -.35, .35);
    if (-vn > 1.4) { const e = { t: 'touch', k: -vn, x: A.x + sa * pa + hx, y: A.y, z: A.z + ca * pa + hz, nx: -hx, nz: -hz, tan: 4 }; A.events.push(e); B.events.push({ ...e, nx: hx, nz: hz }); }
  }
}
