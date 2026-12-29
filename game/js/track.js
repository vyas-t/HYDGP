// A circuit as plain data: centre line, height, banking, kerbs, run-off, walls, water.
// Nothing here draws; the drawing code and the physics both read from it.
import { clamp, lerp, smooth, noise, fbm } from './util.js';
export const STEP = 2;            // metres between samples
export let HW = 7;                // half width of the road, metres; set per circuit

function spline(P, n = 26) {      // closed centripetal Catmull-Rom
  const N = P.length, out = [], tj = (t, p, q) => t + Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
  for (let i = 0; i < N; i++) { const a = P[(i + N - 1) % N], b = P[i], c = P[(i + 1) % N], d = P[(i + 2) % N], t0 = 0, t1 = tj(t0, a, b), t2 = tj(t1, b, c), t3 = tj(t2, c, d); const mix = (p, q, u, v, t) => [((v - t) * p[0] + (t - u) * q[0]) / (v - u), ((v - t) * p[1] + (t - u) * q[1]) / (v - u)];
    for (let k = 0; k < n; k++) { const t = lerp(t1, t2, k / n), A1 = mix(a, b, t0, t1, t), A2 = mix(b, c, t1, t2, t), A3 = mix(c, d, t2, t3, t), B1 = mix(A1, A2, t0, t2, t), B2 = mix(A2, A3, t1, t3, t); out.push(mix(B1, B2, t1, t2, t)); } }
  return out;
}
function resample(pts, step) {
  const n = pts.length, d = [0]; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; d.push(d[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = d[n], m = Math.round(L / step), out = []; let j = 0; for (let i = 0; i < m; i++) { const s = i * L / m; while (d[j + 1] <= s) j++; const t = (s - d[j]) / (d[j + 1] - d[j]), a = pts[j], b = pts[(j + 1) % n]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } return { pts: out, L };
}
export const wrapSmooth = (arr, rad, passes = 2) => { const n = arr.length; let a = Float32Array.from(arr); for (let p = 0; p < passes; p++) { const o = new Float32Array(n); let s = 0; for (let k = -rad; k <= rad; k++) s += a[(k + n * 4) % n]; for (let i = 0; i < n; i++) { o[i] = s / (2 * rad + 1); s += a[(i + rad + 1) % n] - a[(i - rad + n) % n]; } a = o; } return a; };
export function polySDF(poly) {   // signed distance to a closed outline, negative inside
  const n = poly.length; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; poly.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
  const f = (x, z) => { let d = 1e18, s = 1; for (let i = 0, j = n - 1; i < n; j = i++) { const a = poly[i], b = poly[j], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1], t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), dx = wx - ex * t, dz = wz - ez * t; d = Math.min(d, dx * dx + dz * dz); const c1 = z >= a[1], c2 = z < b[1], c3 = ex * wz > ez * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d); };
  f.box = [x0, z0, x1, z1]; return f;
}

export function makeTrack(M) {
  HW = M.hw; const G2 = p => M.g(p[0], p[1]);
  let { pts } = resample(spline(M.P.map(G2)), STEP); let X = wrapSmooth(pts.map(p => p[0]), 6, 2), Z = wrapSmooth(pts.map(p => p[1]), 6, 2);
  let r = resample([...X].map((x, i) => [x, Z[i]]), STEP); pts = r.pts;
  // open out any corner tighter than a real circuit would have
  for (let it = 0; it < 60; it++) { const n = pts.length; let worst = 0; const nx = pts.map(p => [p[0], p[1]]); for (let i = 0; i < n; i++) { const a = pts[(i + n - 4) % n], b = pts[i], c = pts[(i + 4) % n], A = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), q = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) * Math.hypot(c[0] - a[0], c[1] - a[1]), k = 2 * A / q; if (k > 1 / 19) { worst = Math.max(worst, k); for (let d = -8; d <= 8; d++) { const j = (i + d + n) % n, u = pts[(j + n - 3) % n], v = pts[(j + 3) % n]; nx[j][0] = lerp(pts[j][0], (u[0] + v[0]) / 2, .5); nx[j][1] = lerp(pts[j][1], (u[1] + v[1]) / 2, .5); } } } if (!worst) break; pts = resample(nx, STEP).pts; }
  r = resample(pts, STEP); pts = r.pts;
  const n = pts.length, L = r.L, ds = L / n, T = { M, n, L, ds, x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n) };
  const near0 = p => { const q = G2(p); let bi = 0, bd = 1e18; for (let i = 0; i < n; i++) { const d = (pts[i][0] - q[0]) ** 2 + (pts[i][1] - q[1]) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
  const i0 = near0(M.start); for (let i = 0; i < n; i++) { const p = pts[(i + i0) % n]; T.x[i] = p[0]; T.z[i] = p[1]; }
  for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a], l = Math.hypot(dx, dz); T.tx[i] = dx / l; T.tz[i] = dz / l; }
  const k = new Float32Array(n); for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; k[i] = Math.asin(clamp(T.tx[a] * T.tz[b] - T.tz[a] * T.tx[b], -1, 1)) / (2 * ds); } T.k = wrapSmooth(k, 4, 2);    // + is a right-hander
  { const E = M.E, m = E.length; for (let i = 0; i < n; i++) { const f = i / n; let j = m - 1; while (j > 0 && E[j][0] > f) j--; const a = E[j], b = E[(j + 1) % m], bf = b[0] + (j === m - 1 ? 1 : 0), t = smooth(0, 1, (f - a[0]) / (bf - a[0])); T.y[i] = lerp(a[1], b[1], t) + .30 * noise(i * ds / 70, 3.3) + .4 * noise(i * ds / 190, 8.1); } T.y = wrapSmooth(T.y, 14, 3); }
  T.bank = wrapSmooth(T.k.map(v => clamp(v * 1.7, -.06, .06)), 12, 2);

  // ---- racing line, then the speed the car can carry
  const w = HW - 1.4, off = new Float32Array(n);
  for (let it = 0; it < 1500; it++) { const gs = it < 700 ? 14 : it < 1100 ? 6 : 2; for (let i = 0; i < n; i++) { const a = (i + n - gs) % n, b = (i + gs) % n, ax = T.x[a] - T.tz[a] * off[a], az = T.z[a] + T.tx[a] * off[a], bx = T.x[b] - T.tz[b] * off[b], bz = T.z[b] + T.tx[b] * off[b], mx = (ax + bx) / 2 - T.x[i], mz = (az + bz) / 2 - T.z[i]; off[i] = clamp(lerp(off[i], mx * -T.tz[i] + mz * T.tx[i], .5), -w, w); } }
  T.line = wrapSmooth(off, 3, 2); const lx = i => { i = (i + n) % n; return T.x[i] - T.tz[i] * T.line[i]; }, lz = i => { i = (i + n) % n; return T.z[i] + T.tx[i] * T.line[i]; };
  let lk = new Float32Array(n); for (let i = 0; i < n; i++) { const ax = lx(i - 3), az = lz(i - 3), bx = lx(i), bz = lz(i), cx = lx(i + 3), cz = lz(i + 3), A = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), q = Math.hypot(bx - ax, bz - az) * Math.hypot(cx - bx, cz - bz) * Math.hypot(cx - ax, cz - az); lk[i] = 2 * A / q; } T.lk = wrapSmooth(lk, 4, 2);
  const v = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 30; const kk = Math.abs(T.lk[i]) + 1e-5; for (let q = 0; q < 12; q++) s = Math.min(96, Math.sqrt((15.6 + .0036 * s * s) / kk)); v[i] = s; }
  for (let p = 0; p < 2; p++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n, d = 16 + .0036 * v[j] * v[j]; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * d * ds)); } T.vbrake = Float32Array.from(v);
  for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const j = (i + n - 1) % n, a = Math.max(.2, Math.min(14, 900 / Math.max(v[j], 20)) - .0011 * v[j] * v[j]); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * a * ds)); } T.v = v;
  T.decel = wrapSmooth(v.map((q, i) => clamp((q - v[(i + 6) % n]) / 6)), 5, 1); let tm = 0; for (let i = 0; i < n; i++) tm += ds / v[i]; T.ideal = tm;

  // ---- corners are found from the bend of the road
  T.corners = []; { const th = 1 / 260; let i = 0; while (i < n && Math.abs(T.k[i]) > th) i++; for (let c = 0; c < n;) { const j = (i + c) % n; if (Math.abs(T.k[j]) < th) { c++; continue; } const sg = Math.sign(T.k[j]); let e = 0, turn = 0, mk = 0, mi = 0; while (c + e < n && T.k[(j + e) % n] * sg > th) { const kk = Math.abs(T.k[(j + e) % n]); turn += kk * ds; if (kk > mk) { mk = kk; mi = e; } e++; } if (turn > .30) T.corners.push({ i: (j + mi) % n, a: j, len: e, half: e / 2, mid: (j + (e >> 1)) % n, dir: sg, r: 1 / mk, turn, s: ((j + mi) % n) * ds }); c += Math.max(1, e); } T.corners.sort((a, b) => a.s - b.s); T.corners.forEach((c, q) => { c.name = M.corners[q % M.corners.length]; }); }
  const zero = () => [new Float32Array(n), new Float32Array(n)]; T.kerb = zero(); T.gravel = zero(); T.asph = zero(); T.bar = zero(); T.ext = zero(); T.flatW = zero(); T.paint = zero(); T.pal = zero(); T.green = zero();
  const put = (arr, a, b, val, ramp) => { for (let i = Math.floor(a - ramp); i <= b + ramp; i++) { const j = ((i % n) + n) % n, f = i < a ? smooth(a - ramp, a, i) : i > b ? smooth(b + ramp, b, i) : 1; arr[j] = Math.max(arr[j], val * f); } };
  T.asph[0].fill(3.6); T.asph[1].fill(3.6); T.bar[0].fill(HW + 4.6); T.bar[1].fill(HW + 4.6);
  T.corners.forEach((c, q) => { const ins = c.dir > 0 ? 1 : 0, out = 1 - ins, tight = c.r < 75, a = c.a, b = c.a + c.len, big = c.turn > .9;
    put(T.kerb[ins], a + c.len * .08, b - c.len * .05, 1, 5); put(T.kerb[out], b - c.len * .22, b + 30, 1, 5); put(T.kerb[out], a - 26, a + c.len * .12, 1, 5);
    put(T.paint[ins], a + c.len * .12, b - c.len * .1, big ? 6.4 : 3.4, Math.min(24, c.len * .3)); for (let i = a - 60; i < b + 60; i++) { const j = (i + n) % n; T.pal[ins][j] = q % 2; T.pal[out][j] = 1 - q % 2; }
    put(T.asph[ins], a, b, big ? 9 : 5.5, 16); put(T.bar[ins], a, b, HW + (big ? 12 : 8), 24);
    put(T.asph[out], a - 12, b + 16, tight ? 7 : 5, 18); put(T.paint[out], a + c.len * .05, b + 8, tight ? 2.6 : 1.8, 14); if (big && M.grass > .3) put(T.gravel[out], a - 4, b + 14, tight ? 15 : 10, 18); else put(T.asph[out], a - 4, b + 14, tight ? 15 : 11, 18); put(T.bar[out], a - 6, b + 16, HW + (tight ? 25 : 18), 28); if (M.grass > .3) put(T.green[ins], a, b, 1, 20); });
  // ---- start straight: pit lane on one side
  const ps = T.ps = M.pit, pa = (near0(M.pitA) - i0 + n) % n, pb = (near0(M.pitB) - i0 + n) % n; T.pit = { a: pa, b: pb }; const span = (pb - pa + n) % n;
  for (let q = -24; q <= span + 24; q++) { const j = (pa + q + n) % n; T.asph[ps][j] = Math.max(T.asph[ps][j], 5); T.gravel[ps][j] = 0; T.paint[ps][j] = 0; T.bar[ps][j] = Math.min(T.bar[ps][j], HW + 4.4); T.asph[1 - ps][j] = Math.max(T.asph[1 - ps][j], 4.5); if (q >= 0 && q <= span - 30) { T.bar[1 - ps][j] = Math.min(T.bar[1 - ps][j], HW + 5); T.gravel[1 - ps][j] = 0; } }
  T.inPit = i => ((i - pa + n) % n) <= span; T.pitSpan = span;
  for (const s of [0, 1]) {
    for (let i = 0; i < n; i++) { const sg = s ? 1 : -1, inside = T.k[i] * sg > 0 ? 1 / Math.abs(T.k[i]) : 1e9; let lim = inside * .62; for (let j = 0; j < n; j += 6) { const g = Math.min((i - j + n) % n, (j - i + n) % n); if (g < 60) continue; const dx = T.x[j] - T.x[i], dz = T.z[j] - T.z[i], lat = (-T.tz[i] * dx + T.tx[i] * dz) * sg; if (lat > 0) { const d = Math.hypot(dx, dz); if (lat > d * .8) lim = Math.min(lim, d / 2 - 4); } } T.bar[s][i] = Math.max(HW + 3, Math.min(T.bar[s][i], lim)); T.ext[s][i] = Math.min(T.bar[s][i] + 8, Math.max(lim + 2, T.bar[s][i] + 1.5)); }
    const minf = (a, rad) => a.map((_, i) => { let q = 1e9; for (let d = -rad; d <= rad; d++) q = Math.min(q, a[(i + d + n) % n]); return q; }); T.bar[s] = wrapSmooth(minf(T.bar[s], 3), 5, 2); T.ext[s] = wrapSmooth(T.ext[s], 4, 2);
    for (let i = 0; i < n; i++) { T.ext[s][i] = Math.max(T.ext[s][i], T.bar[s][i] + 1); T.gravel[s][i] = Math.min(T.gravel[s][i], Math.max(0, T.bar[s][i] - HW - T.asph[s][i] - 1.5)); T.paint[s][i] = Math.min(T.paint[s][i], Math.max(0, T.bar[s][i] - HW - 2)); }
  }
  // paved paddock behind the pit wall
  { const D = 62; for (let q = -22; q <= span + 22; q++) { const j = (pa + q + n) % n, f = smooth(-22, 6, q) * smooth(span + 22, span - 6, q); T.ext[ps][j] = Math.max(T.ext[ps][j], HW + 13 + (D - 13) * f); if (f > 0) T.asph[ps][j] = Math.max(T.asph[ps][j], 5 + (D - 3) * f); T.flatW[ps][j] = Math.max(T.flatW[ps][j], D * f); } }

  // ---- the land: nearly flat city, lake basins, and hills where the map asks for them
  const co = []; for (let i = 0; i < n; i += 9) co.push([T.x[i], T.z[i], T.y[i]]); T.cx = 0; T.cz = 0;
  T.shores = M.lakes.map((l, q) => { const P0 = l.map(G2); if (!M.shore || q) return P0; const P = []; P0.forEach((a, i) => { const b = P0[(i + 1) % P0.length], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 26)); for (let k = 0; k < m; k++) P.push([lerp(a[0], b[0], k / m), lerp(a[1], b[1], k / m)]); });   // bring the water close to the road where the pictures show it
    const Q = P.map(p => { let bi = 0, bd = 1e18; for (let i = 0; i < n; i += 3) { const d = (T.x[i] - p[0]) ** 2 + (T.z[i] - p[1]) ** 2; if (d < bd) { bd = d; bi = i; } } const d = Math.sqrt(bd), lat = -T.tz[bi] * (p[0] - T.x[bi]) + T.tx[bi] * (p[1] - T.z[bi]), e = T.ext[lat > 0 ? 1 : 0][bi] + 13; if (T.flatW[lat > 0 ? 1 : 0][bi] > 1) return p; const w = lerp(e, d, smooth(150, 230, d)); return [T.x[bi] + (p[0] - T.x[bi]) / d * w, T.z[bi] + (p[1] - T.z[bi]) / d * w]; }); for (let it = 0; it < 3; it++) { const c = Q.map(v => v.slice()); Q.forEach((v, i) => { const a = c[(i + Q.length - 1) % Q.length], b = c[(i + 1) % Q.length]; v[0] = v[0] * .5 + (a[0] + b[0]) * .25; v[1] = v[1] * .5 + (a[1] + b[1]) * .25; }); } return Q; }); T.lakes = T.shores.map(polySDF); T.water = -1.6; T.lake = (x, z) => { let d = 1e9; for (const f of T.lakes) d = Math.min(d, f(x, z)); return d; };
  T.hills = [];                                               // {x, z, r, h, f}: added by landmarks before the land is built
  T.land = (x, z) => { let sw = 0, sy = 0, dm = 1e9; for (const p of co) { const dx = x - p[0], dz = z - p[1], d2 = dx * dx + dz * dz + 1, q = 1 / (d2 * d2); sw += q; sy += q * p[2]; if (d2 < dm) dm = d2; } const d = Math.sqrt(dm); let y = lerp(sy / sw, 3, smooth(120, 900, d)); y += smooth(20, 200, d) * fbm(x / 260, z / 260, 3) * 2.2; for (const h of T.hills) y = h.f(x, z, y, d); const R = Math.hypot(x, z); if (R > 4200) y += smooth(4200, 9000, R) * Math.max(0, fbm(x / 2600 + 3, z / 2600, 4) + .12) * 420; const lk = T.lake(x, z); if (M.shore && lk < 70) y = lerp(y, Math.min(y, 1.1), smooth(d > 26 ? 60 : 26, 6, lk)); if (lk < 9) y = lerp(y, lk < 0 ? -7 : y, smooth(3, -3.5, lk)); return y; };
  T.flat = (i, lat) => T.y[i] - T.bank[i] * clamp(lat, -HW - 3, HW + 3) - .012 * Math.max(0, Math.min(Math.abs(lat), 30) - HW) - .0009 * Math.min(lat * lat, HW * HW);
  T.height = (i, lat, x, z) => { const s = lat > 0 ? 1 : 0, a = Math.abs(lat), b = T.bar[s][i], fw = T.flatW[s][i], f = smooth(b + 1 + fw, b + 34 + fw * 1.35, a); return f <= 0 ? T.flat(i, lat) : lerp(T.flat(i, lat), T.land(x, z), f); };
  T.near = (x, z, hint = -1) => { let bi = 0, bd = 1e18; if (hint >= 0) { for (let d = -14; d <= 14; d++) { const i = (hint + d + n) % n, q = (x - T.x[i]) ** 2 + (z - T.z[i]) ** 2; if (q < bd) { bd = q; bi = i; } } if (bd < 90 * 90) return bi; } bd = 1e18; for (let i = 0; i < n; i += 8) { const q = (x - T.x[i]) ** 2 + (z - T.z[i]) ** 2; if (q < bd) { bd = q; bi = i; } } const c = bi; for (let d = -8; d <= 8; d++) { const i = (c + d + n) % n, q = (x - T.x[i]) ** 2 + (z - T.z[i]) ** 2; if (q < bd) { bd = q; bi = i; } } return bi; };
  T.probe = (x, z, hint, o = {}) => {
    const i = T.near(x, z, hint), dx = x - T.x[i], dz = z - T.z[i], al = dx * T.tx[i] + dz * T.tz[i], j = al >= 0 ? i : (i + n - 1) % n, q = (j + 1) % n, t = clamp((al >= 0 ? al : ds + al) / ds), tx = lerp(T.tx[j], T.tx[q], t), tz = lerp(T.tz[j], T.tz[q], t), px = lerp(T.x[j], T.x[q], t), pz = lerp(T.z[j], T.z[q], t);
    const lat = -tz * (x - px) + tx * (z - pz), s = lat > 0 ? 1 : 0, a = Math.abs(lat), e = a - HW; o.i = i; o.s = ((j + t) * ds) % L; o.lat = lat; o.tx = tx; o.tz = tz; o.bar = lerp(T.bar[s][j], T.bar[s][q], t); o.y = lerp(T.height(j, lat, x, z), T.height(q, lat, x, z), t); const kb = T.kerb[s][i], g0 = T.asph[s][i];
    o.surf = e < 0 ? 'road' : kb > .5 && e < 1.45 ? 'kerb' : T.gravel[s][i] > 1 && e > g0 && e < g0 + T.gravel[s][i] ? 'gravel' : e < g0 ? 'runoff' : 'grass'; if (o.surf === 'kerb') o.y += .05 * smooth(0, .3, e) * smooth(1.45, 1.2, e); return o;
  };
  // the grid: staggered boxes behind the line
  T.grid = q => ({ s: L - 9 - q * 8, lat: (q % 2 ? 1 : -1) * 2.9 });
  return T;
}
