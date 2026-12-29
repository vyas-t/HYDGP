// The street round the circuit: lit frontages with neon, palms, street lamps, corner billboards and people at the fence.
// Neon does not cost real lamps: the strips glow in the wall's own shader, and the light they throw is painted once into a small map (U.tNeon).
import * as THREE from 'three';
import { std, U } from './core.js';
import { clamp, TAU } from './util.js';

// per circuit: how full the street is, height range, stone or glass, colours of the tubes
const LOOK = {
  hitec: { fill: .95, h: [26, 58], stone: 0, col: ['#1f5bff', '#1f5bff', '#19b8ff', '#7a3dff', '#ff2f9a'] },
  charminar: { fill: .92, h: [13, 23], stone: 1, col: ['#ffa126', '#ffb74a', '#ff7a1a', '#22c7a0', '#ff3f6e'] },
  sagar: { fill: .92, h: [18, 42], stone: .35, col: ['#19b8ff', '#1f5bff', '#ff2f9a', '#ffa126', '#7a3dff'] },
  durgam: { fill: .92, h: [22, 50], stone: .1, col: ['#7a3dff', '#1f5bff', '#ff2f9a', '#19b8ff', '#19e0c0'] },
  golconda: { fill: .70, h: [11, 19], stone: 1, col: ['#ffa126', '#ff7a1a', '#ffc35a', '#ff3f6e', '#1f8bff'] }
};
const FRONT = {
  vPars: 'attribute vec4 iA; attribute vec4 iB; varying vec3 vL; flat varying vec3 vN0; flat varying vec4 vA; flat varying vec4 vB;',
  vert: 'vA = iA; vB = iB; vN0 = normal; vL = position * iA.xyz;',
  pars: `varying vec3 vL; flat varying vec3 vN0; flat varying vec4 vA; flat varying vec4 vB; float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float tube = 0., halo = 0., win = 0., shop = 0.; vec3 shc = vec3(0.);
    float neonD(float u, float v, float k, float W, float H){
      if (k < .5) { float c = floor(u / 3.4 + .5), hh = H * (.30 + .34 * h1(vec2(c, vA.w))), q = clamp((v - hh) / 2.6, 0., 1.) - clamp((v - hh - 7.) / 2.6, 0., 1.); float x = u - q * 1.7 * (mod(c, 2.) < .5 ? 1. : -1.); return abs(abs(fract(x / 3.4 + .5) - .5) * 3.4); }
      if (k < 1.5) { float x = abs(fract(u / 9.) - .5) * 9.; return abs(fract((v + x * 1.15) / 8.4) - .5) * 8.4 * .66; }
      if (k < 2.5) { float a = abs(fract(v / 7.2) - .5) * 7.2, x = abs(fract(u / 10.8 + .5) - .5) * 10.8; return min(a, x); }
      if (k < 3.5) { vec2 c = vec2((fract(u / 5.4) - .5) * 5.4, mod(v - 4.6, 8.4)); float r = 2.0, y = c.y - 4.2; float d = y < 0. ? abs(abs(c.x) - r) : abs(length(vec2(abs(c.x) + 1.1, y)) - (r + 1.1)); return max(d, c.y < .3 || c.y > 7.6 ? .5 : 0.); }
      vec2 c = vec2(u, v) / 6.; vec2 r = abs(fract(vec2(c.x + c.y, c.x - c.y)) - .5); return min(r.x, r.y) * 4.2; }`,
  color: `float sx = step(.5, abs(vN0.x)), u = mix(vL.x, vL.z, sx), v = vL.y, W = mix(vA.x, vA.z, sx) * .5, H = vA.y, wall = step(vN0.y, .5), stn = step(9.5, vB.w), kd = mod(vB.w, 10.);
    vec2 cs = mix(vec2(1.7, 3.6), vec2(2.7, 4.2), stn), cq = vec2(u, v - 4.6) / cs, ci = floor(cq), cf = fract(cq) - .5, fw2 = fwidth(cq); float g0 = h1(ci + vA.w * 17.), lodw = smoothstep(.9, .3, max(fw2.x, fw2.y));
    vec2 ws = mix(vec2(.46, .40), vec2(.24, .30), stn); float inw = smoothstep(ws.x + fw2.x, ws.x - fw2.x, abs(cf.x)) * smoothstep(ws.y + fw2.y, ws.y - fw2.y, abs(cf.y)); inw = mix(.55 - .35 * stn, inw, lodw) * step(4.6, v) * step(v, H - 1.2) * wall;
    vec4 nz = texture2D(uNoise, vec2(u * .08 + vA.w, v * .05)), st = texture2D(uNoise, vec2(u * .4, v * .02 + vA.w)); vec3 body = mix(vec3(.12, .125, .135), mix(vec3(.50, .40, .28), vec3(.56, .50, .42), fract(vA.w * 7.)), stn) * mix(1., mix(.30, .42, stn), uNight) * (.72 + .5 * nz.g) * (1. - .35 * stn * smoothstep(.5, .75, st.g));
    vec3 gls = vec3(.018, .026, .036) * (.6 + g0); body = mix(vec3(.30, .29, .27) * (.6 + .6 * nz.g), body, wall); diffuseColor.rgb = mix(body, gls, inw); { vec2 wq = cf / ws * .5 + .5; float wr = h1(ci * 1.7 + 3.); win = inw * step(.80, g0) * (.12 + .75 * wr * wr) * mix(1., .45 + .75 * smoothstep(.1, .9, wq.y) - .45 * step(.5, fract(wq.x * 2. + wr)) * step(.5, wr), lodw); }
    if (v < 4.6 && wall > .5) { float b = floor(u / 5.2), f = abs(fract(u / 5.2) - .5), hb = h1(vec2(b, vA.w * 3.)); shop = smoothstep(.47, .455, f) * smoothstep(.15, .3, v) * smoothstep(3.5, 3.4, v); shc = mix(vec3(1., .72, .42), mix(vB.rgb, vec3(.85, .92, 1.), hb), step(.45, hb)); shop *= .55 + .6 * texture2D(uNoise, vec2(u * .23, v * .19 + vA.w)).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03), shop); }
    { float d = neonD(u, v, kd, W, H); if (v < 4.9) d = 9.; d = min(d, abs(v - (H - .45))); d = min(d, abs(abs(u) - (W - .3)) + step(v, 4.6) * 9.); float fu = max(fwidth(u) + fwidth(v), .001) * .7, w = .13; tube = smoothstep(w + fu, max(w - fu, 0.), d) * min(1., w * 1.5 / fu) * wall; halo = exp(-d * 1.5) * wall * smoothstep(1.6, .3, fu); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72), tube * .7);`,
  rough: 'roughnessFactor = mix(mix(.55, .92, stn), .10, inw); roughnessFactor = mix(roughnessFactor, .35, max(tube, shop));',
  emissive: `if (uNight > 0.) { vec3 nc = vB.rgb; totalEmissiveRadiance += uNight * ((nc * 7.5 + vec3(.22)) * tube + nc * halo * .17 + mix(vec3(1., .66, .34), vec3(.75, .86, 1.), step(.8, fract(g0 * 31.))) * win * .55 + shc * shop * .62); }`
};
export function buildStreet({ T, X, R, root, keep, keepC, away, K, sign, screen, crowdStrip, person, ps, inPit, names }) {
  const n = T.n, ds = T.ds, L = LOOK[T.M.id] || LOOK.hitec, B = [], free = (x, z, r) => !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + r) && !(T.blocked && T.blocked(x, z, r)), at = (i, l) => { i = ((i % n) + n) % n; return [T.x[i] - T.tz[i] * l, T.z[i] + T.tx[i] * l]; };
  const own = (i, x, z, m) => { const o = T.near(x, z), g = Math.min((o - i + n) % n, (i - o + n) % n); return !(g > 24 && Math.hypot(x - T.x[o], z - T.z[o]) < Math.max(T.ext[0][o], T.ext[1][o]) + m); };
  const pit = (s, i) => s === ps && (T.flatW[s][i] > 1 || inPit(i)), curve = (s, i) => T.k[i] * (s ? 1 : -1);
  // big screens and billboards stand on the outside of the corners, where every driver looks
  let nsc = 0; const mids = T.corners.map(c => [c, c.dir > 0 ? 0 : 1]);
  for (const [c, s] of mids) { for (const o of [-6, 8, -20, 22]) { const i = ((c.mid + o) % n + n) % n, l = (s ? 1 : -1) * (T.bar[s][i] + 9), [x, z] = at(i, l); if (nsc >= 9 || pit(s, i) || T.lake(x, z) < 5 || !free(x, z, 9) || !own(i, x, z, 8)) continue; screen(i, l); nsc++; break; } }
  // frontages
  for (const s of [0, 1]) for (let i = 6; i < n - 6;) {
    const w = 17 + R() * 13, d = 12 + R() * 8, st = Math.round(w / ds), j = (i + (st >> 1)) % n, set = 11.5 + R() * 3, l = (s ? 1 : -1) * (T.bar[s][j] + set + d / 2), [x, z] = at(j, l), cv = curve(s, j), r = Math.max(w, d) * .52; i += 3;
    if (R() > L.fill) { i += st; continue; } if (pit(s, j) || pit(s, (j + 14) % n) || pit(s, (j - 14 + n) % n) || (cv > 0 && 1 / cv < Math.abs(l) + d)) continue;
    let ok = free(x, z, r) && own(j, x, z, r + 6); if (ok) for (const [a, b] of [[-w / 2, d / 2], [w / 2, d / 2], [0, d / 2]]) { const F = away(j, l), p = new THREE.Vector3(a, 0, b).applyMatrix4(F); if (T.lake(p.x, p.z) < 7) ok = false; } if (!ok) continue;
    const big = R() < .22, h = (L.h[0] + R() * (L.h[1] - L.h[0])) * (big ? 1.3 : 1), stone = R() < L.stone, F = away(j, l), col = L.col[R() * L.col.length | 0], kind = stone ? (R() < .72 ? 3 : R() < .5 ? 2 : 4) : R() < .62 ? 0 : R() < .45 ? 1 : R() < .6 ? 2 : 4; F.elements[13] = Math.min(T.flat(j, (s ? 1 : -1) * T.bar[s][j]), T.land(x, z)) - .6;
    B.push([F, w, h, d, col, kind + (stone ? 10 : 0), x, z]); keepC(x, z, r * .92); const sw = Math.min(w - 2, 17.6); sign(F, 0, 6.3, -d / 2 - .22, sw, sw / 8, names[R() * names.length | 0], Math.PI); K.box(F, 0, 6.3, -d / 2 - .1, sw + .4, sw / 8 + .35, .2, 0x101114, 'paint', 'sg' + (j / 90 | 0)); K.box(F, 0, 4.35, -d / 2 - .8, w, .16, 1.6, 0x1a1b1f, 'paint', 'sg' + (j / 90 | 0));
    i += Math.max(4, Math.round((w * (cv < 0 ? 1 / (1 - cv * (Math.abs(l) - d / 2)) : 1) + 1.2) / ds)) - 3;
  }
  // a skyline behind the stands, so the night is never empty above them
  for (const s of [0, 1]) for (let i = 10; i < n; i += 9) { if (R() > .62) continue; const w = 20 + R() * 14, d = 18 + R() * 10, l = (s ? 1 : -1) * (T.bar[s][i] + 52 + R() * 42), [x, z] = at(i, l), r = Math.max(w, d) * .55; if (pit(s, i) || T.lake(x, z) < 14 || !free(x, z, r + 2) || !own(i, x, z, 30)) continue; const h = (L.h[1] * .8 + 12 + R() * L.h[1] * .7) * (L.stone > .9 ? .85 : 1), F = away(i, l); F.elements[13] = T.land(x, z) - 1; B.push([F, w, h, d, L.col[R() * L.col.length | 0], (R() < L.stone * .7 ? 13 : [0, 0, 0, 1, 2][R() * 5 | 0]), x, z]); keepC(x, z, r); }
  if (B.length) { const by = new Map(); B.forEach(b => { const k = Math.round(b[6] / 260) + ',' + Math.round(b[7] / 260); (by.get(k) || by.set(k, []).get(k)).push(b); }); const mat = std({ roughness: .6, metalness: .12 }, FRONT), c = new THREE.Color(), S = new THREE.Matrix4();
    for (const l of by.values()) { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); const a = [], b = []; l.forEach(e => { c.set(e[4]); a.push(e[1], e[2], e[3], R()); b.push(c.r, c.g, c.b, e[5]); }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); const m = new THREE.InstancedMesh(g, mat, l.length); l.forEach((e, i) => m.setMatrixAt(i, e[0].clone().multiply(S.makeScale(e[1], e[2], e[3])))); m.computeBoundingSphere(); root.add(m); } }
  // palms, street lamps, people at the fence, billboards above the fence at the corners
  T.palms ||= []; const corner = new Uint8Array(n); for (const [c] of mids) for (let k = -26; k <= 26; k++) corner[((c.mid + k) % n + n) % n] = 1;
  for (const s of [0, 1]) { const sg = s ? 1 : -1; let last = -99;
    for (let i = 4; i < n - 3; i++) { if (pit(s, i)) continue; const b = T.bar[s][i];
      if (i % 8 === 0) { const l = sg * (b + 5.4 + R() * 2), [x, z] = at(i, l); if (T.lake(x, z) > 2.5 && free(x, z, -1.5) && own(i, x, z, 4)) T.palms.push([x, z]); }
      if (i % 12 === (s ? 0 : 6)) { const [x, z] = at(i, sg * (b + 1.5)); if (own(i, x, z, 0)) { const F = away(i, sg * (b + 1.5)), zn = 'sl' + (i / 120 | 0); K.rod(F, [0, -.3, 0], [0, 9.4, 0], .085, 0x3a3f44, 'metal', zn, 6); K.rod(F, [0, 9.3, 0], [0, 9.8, -2.6], .06, 0x3a3f44, 'metal', zn, 5); K.box(F, 0, 9.78, -2.7, .34, .10, 1.15, 0x24282c, 'paint', zn); K.box(F, 0, 9.715, -2.7, .28, .03, 1.0, 0xfff6e2, 'flood', zn); } }
      if (i % 5 === 0) { const [x, z] = at(i, sg * (b + 3)); if (T.lake(x, z) > 3 && free(x, z, .5) && own(i, x, z, 0) && R() < (corner[i] ? .95 : .55)) { const w = 5 * ds * (1 - curve(s, i) * b) + .05; for (let q = 0; q < 2; q++) { const F = away(i, sg * (b + 2.0 + q * .8)); F.elements[13] = T.flat(i, sg * b); crowdStrip(F, 0, .74 + q * .24, 0, w, 1, q + (i % 7), i % 3 === 0 ? 1 : 0); } } }
      if (corner[i] && curve(s, i) < 0 && i - last > 13) { const l = sg * (b + 1.3), [x, z] = at(i, l), [x2, z2] = at(i, sg * (b + 7)); if (free(x2, z2, 0) && own(i, x, z, 0) && T.lake(x, z) > 1) { const F = away(i, l), zn = 'cb' + (i / 90 | 0); for (const e of [-7, 0, 7]) K.rod(F, [e, -.2, .25], [e, 7.4, .25], .11, 0x2a2e33, 'metal', zn, 6); K.box(F, 0, 6.2, .1, 19.4, 2.65, .22, 0x101114, 'paint', zn); K.box(F, 0, 7.6, .1, 19.4, .12, .3, 0xffffff, 'lit', zn); sign(F, 0, 6.2, -.03, 19.2, 2.4, names[R() * names.length | 0], Math.PI); last = i; } }
    } }
  // coloured light the tubes throw on the ground
  { const N = 256, g = U.uGlowB.value, D = new Float32Array(N * N * 3), c = new THREE.Color(); for (const [, w, h, d, col, , x, z] of B) { c.set(col); const px = (x - g.x) * g.z * N, pz = (z - g.y) * g.w * N, rr = 34 + w * .4, rx = rr * g.z * N, rz = rr * g.w * N; for (let j = Math.max(0, pz - rz | 0); j < Math.min(N, pz + rz); j++) for (let i = Math.max(0, px - rx | 0); i < Math.min(N, px + rx); i++) { const q = Math.hypot((i + .5 - px) / rx, (j + .5 - pz) / rz); if (q >= 1) continue; const f = (1 - q) * (1 - q) * 1.5, k = (j * N + i) * 3; D[k] += c.r * f; D[k + 1] += c.g * f; D[k + 2] += c.b * f; } }
    const o = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) { for (let q = 0; q < 3; q++) o[k * 4 + q] = 255 * Math.sqrt(clamp(D[k * 3 + q])); o[k * 4 + 3] = 255; } const t = new THREE.DataTexture(o, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.tNeon.value?.dispose(); U.tNeon.value = t; }
  return B.length;
}
