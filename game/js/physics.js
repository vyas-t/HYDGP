// How the car drives. Two-axle tyre model with load, downforce, slip and combined grip, at 240 steps a second.
import { clamp, lerp, smooth, damp, noise } from './util.js';
import { HW } from './track.js';

export const SPEC = {
  mass: 800, a: 1.87, b: 1.53, h: .27, iz: 1180, mu: 1.72, cl: [3.95, 2.35], cd: [1.40, .98], power: 605e3, boost: 150e3, store: 4.2e6,
  gears: [88, 128, 168, 206, 243, 279, 315, 356], idle: 4200, max: 12500
};
const SURF = { road: [1, 0, 0], kerb: [.97, .15, 1], runoff: [.95, .1, 0], grass: [.52, 1.5, .5], gravel: [.50, 7.0, 1.2] };
const mf = (a, B, C) => Math.sin(C * Math.atan(B * a));

export class Car {
  constructor(T) { this.T = T; this.assist = { tc: 1, abs: 1, stab: 1, auto: true, wings: true }; this.w = [0, 1, 2, 3].map(() => ({ o: {}, g: 0, surf: 'road', slip: 0, heat: .05, y: 0 })); this.p = {}; this.events = []; this.reset(0, 0); }
  reset(s, lat, v = 0) {
    const T = this.T, i = ((Math.round(s / T.ds) % T.n) + T.n) % T.n; this.x = T.x[i] - T.tz[i] * lat; this.z = T.z[i] + T.tx[i] * lat; this.yaw = Math.atan2(T.tx[i], T.tz[i]); this.vx = v; this.vy = 0; this.r = 0; this.hint = i; this.w.forEach(w => { w.hint = i; w.slip = 0; });
    this.steer = 0; this.sIn = 0; this.thr = 0; this.brk = 0; this.gear = v > 1 ? 4 : 1; this.shift = 0; this.rpm = SPEC.idle; this.batt = this.batt ?? 1; this.aero = 0; this.wantAero = false; this.ax = 0; this.ay = 0; this.gx = 0; this.heave = 0; this.hv = 0; this.pit = 0; this.pv = 0; this.rol = 0; this.rv = 0; this.spin = this.spin || [0, 0, 0, 0]; this.wsp = [v, v, v, v]; this.t = this.t || 0; this.y = undefined; this.gp = 0; this.gr = 0; this.boosting = false; this.hold = false; this.upT = 0; this.locked = 0; this.spinup = 0; this.step(1e-4, {}); this.air = 0;
  }
  // inp: steer -1..1 (+ left), thr 0..1, brk 0..1, boost, aero (pressed), up, down, analog
  step(dt, inp) {
    const S = SPEC, T = this.T, A = this.assist, m = S.mass, L = S.a + S.b; this.t += dt; const v = Math.hypot(this.vx, this.vy), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    // ---- driver inputs, smoothed the way hands and feet move
    const want = clamp(inp.steer || 0, -1, 1), sK = this.sens || 1, rate = (inp.analog ? 18 : Math.abs(want) < Math.abs(this.sIn) || want * this.sIn < 0 ? 9.5 : lerp(6.6, 4.4, clamp(v / 80))) * sK; this.sIn += clamp(want - this.sIn, -rate * dt, rate * dt);
    this.thr = damp(this.thr, inp.thr || 0, 16, dt); this.brk = damp(this.brk, inp.brk || 0, 18, dt); let thr = this.thr, brk = this.brk; if (thr < .004) thr = 0; if (brk < .004) brk = 0;
    // ---- ground under each wheel
    let muF = 0, muR = 0, dragS = 0, rough = 0, off = 0; const P = [[.81, S.a], [-.81, S.a], [.76, -S.b], [-.76, -S.b]];
    this.w.forEach((w, k) => { const [px, pz] = P[k], wx = this.x + cs * px + sn * pz, wz = this.z - sn * px + cs * pz; T.probe(wx, wz, w.hint ?? this.hint, w.o); w.hint = w.o.i; w.surf = w.o.surf; w.g = w.o.y; const q = SURF[w.surf]; (k < 2) ? muF += q[0] / 2 : muR += q[0] / 2; dragS += q[1] / 4; rough += q[2] / 4; if (w.surf !== 'road' && w.surf !== 'kerb') off++; w.wx = wx; w.wz = wz; });
    this.off = off; this.rough = rough; this.p = T.probe(this.x, this.z, this.hint, this.p); this.hint = this.p.i;
    // ---- wings
    const straight = Math.abs(T.lk[(this.p.i + Math.round(v * .55 / T.ds)) % T.n]) < .0035 && Math.abs(T.lk[this.p.i]) < .0045; this.zone = straight && T.v[(this.p.i + Math.round(v * 1.15 / T.ds)) % T.n] > 60;
    if (inp.aero) this.wantAero = !this.wantAero; if (A.wings) this.wantAero = this.zone && thr > .85 && v > 42 && Math.abs(this.sIn) < .35; if (brk > .05 || !this.zone || off > 1 || thr < .1) this.wantAero = false; this.aero = damp(this.aero, this.wantAero ? 1 : 0, 11, dt);
    // ---- loads
    const q = .6 * v * v, dr = this.draft || 0, cl = lerp(S.cl[0], S.cl[1], this.aero) * (1 - .12 * dr), df = q * cl, tr = m * this.ax * S.h / L * (A.stab > .5 ? .55 : 1), fzF = Math.max(300, m * 9.81 * S.b / L + df * .455 - tr), fzR = Math.max(300, m * 9.81 * S.a / L + df * .545 + tr);
    // ---- gearbox and power
    const kmh = Math.abs(this.vx) * 3.6, gmax = S.gears[this.gear - 1]; this.shift = Math.max(0, this.shift - dt); let rpm = kmh / gmax * S.max; const launch = clamp(1 - kmh / 60); const tgt = Math.max(rpm, S.idle, (S.idle + thr * 6300) * launch); this.rpm = damp(this.rpm, Math.min(tgt * (1 + this.spinup * .12), S.max * 1.012), 26, dt);
    if (A.auto && this.gear > 0) { this.upT += dt; if (this.gear < 8 && rpm > S.max * (.945 + .03 * thr) && thr > .1 && this.shift <= 0) this.gearTo(this.gear + 1); else if (this.gear > 1 && kmh / S.gears[this.gear - 2] < .70 && this.upT > .12 && this.shift <= 0) this.gearTo(this.gear - 1); }
    else { if (inp.up && this.gear < 8) this.gearTo(this.gear + 1); if (inp.down && this.gear > 1 && kmh / S.gears[this.gear - 2] < 1.02) this.gearTo(this.gear - 1); }
    this.kick = Math.max(0, (this.kick || 0) - dt); const push = this.kick > 0 && thr > .5; this.boosting = !!inp.boost && this.batt > .01 && thr > .5 && v > 12; const rf = this.rpm / S.max, curve = clamp(.52 + .95 * rf - .44 * rf * rf); let pw = S.power * curve + (this.boosting ? S.boost * (this.overtake ? 1.5 : 1) : 0); if (push) pw += 220e3; if (rpm > S.max * 1.008) pw = 0; if (this.shift > 0) pw *= .15;
    this.batt = clamp(this.batt + dt * ((brk > .1 && v > 15 ? 330e3 * brk : 0) + (thr < .05 && v > 25 ? 90e3 : 0) + 32e3 - (this.boosting ? S.boost * (this.overtake ? 1.5 : 3.0) : 0)) / S.store);
    const rev = brk > .1 && this.vx < 1.2 && !this.hold; let drive = thr * Math.min(pw / Math.max(Math.abs(this.vx), 9), 15500); if (this.vx > 97) drive *= .2;
    let muf = S.mu * muF * (A.stab ? 1.02 : 1), mur = S.mu * (1.075 + .07 * clamp(A.stab)) * muR; if (this.fresh) { muf *= 1 + this.fresh; mur *= 1 + this.fresh; } const capR = mur * fzR, capF = muf * fzF;
    // ---- slip angles
    const over = v > 8 ? clamp((Math.abs(Math.atan2(this.vy - S.b * this.r, Math.max(this.vx, 3))) - .085) * 9) : 0, top = lerp(.35, .30, clamp(v / 30)), aLat = muf * (fzF + fzR) / m, dMax = Math.min(top, L * aLat / Math.max(v * v, 60) * .96 + .112) * (this.sens ? lerp(.94, 1.10, clamp((this.sens - .6) / 1)) : 1); let dl = this.sIn * dMax;
    const beta = v > 6 ? Math.atan2(this.vy - S.b * this.r, Math.max(this.vx, 3)) : 0; if (this.vx > 8) dl += A.stab * clamp(beta * (Math.abs(beta) > .05 ? .75 : .25), -.30, .30); this.steer = clamp(dl, -.42, .42);
    const vden = Math.max(Math.abs(this.vx), 4.5), aF = Math.atan2(this.vy + S.a * this.r, vden) - this.steer * Math.sign(this.vx || 1), aR = Math.atan2(this.vy - S.b * this.r, vden);
    // ---- along the car: drive on the rear axle, brakes on both
    const latUse = clamp(Math.abs(aR) / .11); if (A.tc) drive = Math.min(drive, capR * Math.sqrt(1 - Math.min(.80, latUse * latUse * .72)) * .97); this.spinup = damp(this.spinup, clamp((drive - capR * .98) / 3000), 10, dt); 
    let bf = 0, br = 0; const dir = Math.sign(this.vx); if (brk > 0 && !rev) { const tot = brk * (capF + capR) * (A.abs ? 1.0 : 1.10); bf = tot * .56; br = tot * .44; if (A.abs) { bf = Math.min(bf, capF * Math.sqrt(1 - Math.min(.5, (Math.abs(aF) / .12) ** 2 * .45)) * .97); br = Math.min(br, capR * Math.sqrt(1 - Math.min(.95, latUse * latUse * 1.1)) * .86); } }
    if (rev) drive = -brk * 4200; this.reverse = rev && this.vx < -.2;
    let fxF = -bf * dir, fxR = drive - br * dir; if (thr < .05 && v > 4 && !rev) fxR -= 1500 * dir * clamp(rpm / S.max);
    const lockF = Math.max(0, bf - capF * 1.0) / capF, kF = clamp(Math.abs(fxF) / capF), kR = clamp(Math.abs(fxR) / capR); this.locked = damp(this.locked, lockF > .02 ? 1 : 0, 12, dt); fxF = clamp(fxF, -capF, capF) * (1 - .12 * this.locked); fxR = clamp(fxR, -capR, capR);
    // ---- across the car
    const fyF = -capF * mf(aF, 15, 1.38) * Math.sqrt(1 - .93 * kF * kF) * (1 - this.locked * .6), fyR = -capR * mf(aR, 18, 1.36) * Math.sqrt(1 - .90 * kR * kR);
    // ---- drag, slopes
    const cd = (lerp(S.cd[0], S.cd[1], this.aero) + Math.abs(this.steer) * .3) * (1 - .30 * dr), drag = q * cd + (v > .3 ? 130 + dragS * m * 1.0 * clamp(v / 8, .2, 1) : 0); const sf = Math.sin(this.gp), sr = Math.sin(this.gr);
    const cd1 = Math.cos(this.steer), sd1 = Math.sin(this.steer); let FX = fxR + fxF * cd1 - fyF * sd1 - drag * (v > .1 ? this.vx / v : 0) - m * 9.81 * sf, FY = fyR + fyF * cd1 + fxF * sd1 - drag * (v > .1 ? this.vy / v : 0) + m * 9.81 * sr; let MZ = S.a * (fyF * cd1 + fxF * sd1) - S.b * fyR;
    if (A.stab && v > 9) { const rd = clamp(this.vx * Math.tan(this.sIn * dMax * .9) / (L + .0009 * v * v), -aLat / v, aLat / v); MZ += (rd - this.r) * (2600 + 9000 * over) * clamp(muF + .1) * A.stab + over * Math.sign(this.vy) * -0; } MZ -= this.r * 900;
    const ax = FX / m, ay = FY / m; if (v < 1.2 && thr < .02 && !rev) { this.vx = damp(this.vx, 0, 9, dt); this.vy = damp(this.vy, 0, 12, dt); this.r = damp(this.r, 0, 12, dt); this.ax = damp(this.ax, 0, 10, dt); this.ay = damp(this.ay, 0, 10, dt); }
    else { this.vx += (ax + this.r * this.vy) * dt; this.vy += (ay - this.r * this.vx) * dt; this.r += MZ / S.iz * dt; if (v < 5) { this.vy = damp(this.vy, 0, 6 * (1 - v / 5), dt); this.r = damp(this.r, this.vx * Math.tan(this.steer) / L, 8 * (1 - v / 5), dt); } this.ax = damp(this.ax, ax, 24, dt); this.ay = damp(this.ay, ay, 24, dt); }
    if (this.hold) { this.vx = this.vy = this.r = 0; this.ax = damp(this.ax, 0, 5, dt); }
    this.r = clamp(this.r, -4, 4); this.yaw += this.r * dt; this.x += (sn * this.vx + cs * this.vy) * dt; this.z += (cs * this.vx - sn * this.vy) * dt;
    this.walls();
    // ---- body movement on its springs
    const [a, b, c, d] = this.w.map(w => w.g), gy = (a + b + c + d) / 4; this.gp = damp(this.gp, Math.atan2((a + b - c - d) / 2, L), 40, dt); this.gr = damp(this.gr, Math.atan2((b + d - a - c) / 2, 1.57), 40, dt); this.y = this.y === undefined ? gy : damp(this.y, gy, 60, dt);
    const bump = (noise(this.p.s * .21, 1.7) * .6 + noise(this.p.s * .9, 5.1) * .4) * clamp(v / 60) * .30 + (rough > 0 ? noise(this.t * 33, 2.2) * rough * clamp(v / 25) * 2.0 : 0);
    const spr = (x, vv, tgt, k, z) => vv + ((tgt - x) * k - vv * z) * dt; this.hv = spr(this.heave, this.hv, -.020 * clamp(df / 22000) + bump * .012, 900, 34); this.heave += this.hv * dt; this.pv = spr(this.pit, this.pv, clamp(-this.ax * .00055, -.020, .024) + bump * .003, 620, 30); this.pit += this.pv * dt; this.rv = spr(this.rol, this.rv, clamp(this.ay * .00062, -.024, .024) + noise(this.t * 21, 8.8) * rough * .010 * clamp(v / 25), 620, 30); this.rol += this.rv * dt;
    // ---- wheel speeds, slip, brake heat
    for (let k = 0; k < 4; k++) { const f = k < 2, w = this.w[k], al = Math.abs(f ? aF : aR); let ws = this.vx; if (f && this.locked > .5) ws *= .15; if (!f) ws += this.spinup * 14 + (this.vx < 15 && thr > .7 && drive >= capR * .9 ? (15 - this.vx) * .22 * thr : 0); this.wsp[k] = ws; this.spin[k] = (this.spin[k] + ws / .357 * dt) % (Math.PI * 200);
      const sl = clamp((al - .105) * 7) * clamp(v / 14) + (f ? this.locked : this.spinup * 1.2) + (!f && this.vx < 14 && thr > .8 && drive >= capR * .9 ? .55 : 0); w.slip = damp(w.slip, clamp(sl), 14, dt); w.heat = clamp(w.heat + dt * ((f ? .62 : .42) * brk * clamp(v / 60) * (rev ? 0 : 1) - (.10 + .22 * clamp(v / 80)) * w.heat), .02, 1); }
    this.v = v; this.kmh = v * 3.6; this.df = df; this.lk = kF;
  }
  gearTo(g) { this.events.push({ t: g > this.gear ? 'up' : 'down', rpm: this.rpm }); this.gear = g; this.shift = .045; this.upT = 0; }
  walls() {
    const T = this.T, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let worst = 0, W = null;
    for (const [px, pz] of [[.93, 2.45], [-.93, 2.45], [.95, -2.1], [-.95, -2.1]]) { const rx = cs * px + sn * pz, rz = -sn * px + cs * pz, x = this.x + rx, z = this.z + rz, o = T.probe(x, z, this.hint, this._o ||= {}); const tec = T.gravel[o.lat > 0 ? 1 : 0][o.i] > 9 ? .95 : .08; const pen = Math.abs(o.lat) - (o.bar - tec); if (pen > worst) { worst = pen; W = { rx, rz, s: Math.sign(o.lat), tx: o.tx, tz: o.tz, x, z, y: o.y, tec: tec > .5 }; } }
    if (!W) return; const nx = W.tz * W.s, nz = -W.tx * W.s;            // points back towards the track
    this.x += nx * worst; this.z += nz * worst; let wx = sn * this.vx + cs * this.vy, wz = cs * this.vx - sn * this.vy; const pvx = wx + this.r * W.rz, pvz = wz - this.r * W.rx, vn = pvx * nx + pvz * nz; if (vn >= 0) return;
    const rn = W.rz * nx - W.rx * nz, im = 1 / SPEC.mass + rn * rn / (SPEC.iz * 1.6), J = -(1 + (W.tec ? .12 : .28)) * vn / im; const ux = pvx - vn * nx, uz = pvz - vn * nz, ul = Math.hypot(ux, uz) || 1, Jt = Math.min(J * (W.tec ? .42 : .20), ul / im * .5); const jx = nx * J - ux / ul * Jt, jz = nz * J - uz / ul * Jt;
    wx += jx / SPEC.mass; wz += jz / SPEC.mass; this.r += (W.rz * jx - W.rx * jz) / (SPEC.iz * 1.6); this.vx = sn * wx + cs * wz; this.vy = cs * wx - sn * wz; this.events.push({ t: 'hit', k: -vn, x: W.x, y: W.y, z: W.z, nx, nz, tan: ul, tec: W.tec });
  }
}

// A driver who follows the racing line. Used for the title screen, and for rivals in stage 2.
export class Pilot {
  constructor(T, skill = .93) { this.T = T; this.k = skill; }
  drive(c) {
    const T = this.T, v = Math.max(c.v, 6), n = T.n, i = c.p.i, la = clamp(5 + v * .30, 7, 34), j = (i + Math.round(la / T.ds)) % n, tx = T.x[j] - T.tz[j] * T.line[j], tz = T.z[j] + T.tx[j] * T.line[j], dx = tx - c.x, dz = tz - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = dx * sn + dz * cs, l = dx * cs - dz * sn, k = 2 * l / (f * f + l * l), aL = 1.72 * (9.81 + .6 * 3.95 * v * v / 800), dM = Math.min(.33, 3.4 * aL / Math.max(v * v, 60) * .96 + .112);
    const want = 3.4 * k * (1 + .0012 * v * v * .35), e = T.vbrake[(i + Math.round(v * .10 / T.ds)) % n] * this.k * 1.06 - c.v; return { steer: clamp(want / dM * 1.25, -1, 1), thr: clamp(e * .45 + .25) * clamp(1.5 - Math.abs(c.vy) * .12), brk: clamp(-e * .22 - .06), analog: true };
  }
}
