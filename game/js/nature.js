// Forest and grass. Trees near the camera are full models; further away they turn into pictures of the same model.
import * as THREE from 'three';
import { std, patch, U, ANISO, fsq, ART } from './core.js';
import { HW } from './track.js';
import { rng, lerp, clamp, smooth, noise, fbm } from './util.js';

// canvas picture -> texture whose see-through pixels keep a leaf colour (no dark outlines)
function leafTex(w, h, bg, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); draw(g); const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) o[i + k] = d[i + k] * a + bg[k] * (1 - a); o[i + 3] = d[i + 3]; }
  const t = new THREE.DataTexture(o, w, h); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ANISO; t.flipY = false; t.needsUpdate = true; return t;
}
function leafSpray() {
  const r = rng(77);
  return leafTex(512, 512, [58, 62, 34], g => {
    for (let q = 0; q < 4; q++) { const ox = (q % 2) * 256, oy = (q >> 1) * 256; g.save(); g.beginPath(); g.rect(ox, oy, 256, 256); g.clip(); g.translate(ox + 128, oy + 128);
      for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 104, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 9 + r() * 9; g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `hsl(${58 + r() * 30} ${20 + r() * 18}% ${17 + (i / 260) * 17 + r() * 7}%)`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * .62, s, 0); g.quadraticCurveTo(0, s * .62, -s, 0); g.fill(); g.restore(); } g.restore(); }
  });
}
class Geo { constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, c) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; } }
const nz = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
function trunk(G, H, r0, top, seg = 6, rows = 4) { const b = G.p.length / 3; for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * 6.283, t = j / rows, q = r0 * (1 - t * (1 - top)) * (j === 0 ? 1.5 : 1); G.v([Math.cos(a) * q, t * H - .4, Math.sin(a) * q], [Math.cos(a), .1, Math.sin(a)], [i / seg * 2, t * H * .4], .35 + .4 * (1 - t)); } for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = b + j * (seg + 1) + i, c = a + seg + 1; G.i.push(a, c, a + 1, a + 1, c, c + 1); } }
function palmTex() {
  const r = rng(9); return leafTex(256, 512, [62, 74, 34], g => { g.translate(128, 508); g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const t = i / 70, y = -t * 490, l = (30 + 92 * Math.sin(Math.min(1, t * 1.25 + .12) * 2.7)) * (.85 + r() * .25); for (const s of [-1, 1]) { g.strokeStyle = `hsl(${74 + r() * 18} ${28 + r() * 14}% ${20 + r() * 13}%)`; g.lineWidth = 5.5 * (1 - t * .5); g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * l * .6, y - l * .30, s * l, y - l * (.5 - .25 * t)); g.stroke(); } } g.strokeStyle = '#8d8650'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -480); g.stroke(); });
}
function palm(seed, H) {
  const r = rng(seed), L = new Geo(), W = new Geo(); trunk(W, H, .20, .62, 8, 5);
  for (let k = 0; k < 26; k++) { const a = k * 2.399 + r() * .3, up = lerp(1.0, -.55, k / 25), l = 3.6 + r() * .9, w = .85, cx = Math.cos(a), cz = Math.sin(a), bs = L.p.length / 3; for (let j = 0; j <= 4; j++) { const f = j / 4, ang = up - f * f * 1.25, d = l * f * Math.cos(up - f * .6), y = H + l * f * Math.sin(ang * .8) * .9; for (const s of [-1, 1]) L.v([cx * d - cz * s * w, y - .12 * w, cz * d + cx * s * w], nz(cx * d, 1.4, cz * d), [s * .5 + .5, 1 - f * .98], .5 + .5 * f); } for (let j = 0; j < 4; j++) { const b = bs + j * 2; L.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } }
  return { leaf: L.build(), wood: W.build(), H: H + 3.2, R: 4.4 };
}
function limb(G, a, b, r0, r1, seg = 5) {      // one tapered branch
  const d = nz(b[0] - a[0], b[1] - a[1], b[2] - a[2]), s = nz(d[1], -d[0], .001 + d[2] * .01), u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], o = G.p.length / 3, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  for (const [q, r, v] of [[a, r0, 0], [b, r1, L * .4]]) for (let i = 0; i <= seg; i++) { const t = i / seg * 6.283, c = Math.cos(t), e = Math.sin(t), n = [0, 1, 2].map(k => s[k] * c + u[k] * e); G.v([0, 1, 2].map(k => q[k] + n[k] * r), n, [i / seg * 2, v], .55); }
  for (let i = 0; i < seg; i++) G.i.push(o + i, o + i + 1, o + seg + 1 + i, o + seg + 1 + i, o + i + 1, o + seg + 2 + i);
}
function broad(seed, H, R, wide) {
  const r = rng(seed), L = new Geo(), W = new Geo(), tips = [], fork = H * (H < 5 ? .10 : wide ? .30 : .26), r0 = H * .024; let base = [0, -.4, 0];
  { const m = [(r() - .5) * H * .05, fork * .55, (r() - .5) * H * .05], t = [(r() - .5) * H * .09, fork, (r() - .5) * H * .09]; limb(W, base, [base[0], .25, base[2]], r0 * 1.9, r0 * 1.15, 8); limb(W, [0, .25, 0], m, r0 * 1.15, r0, 8); limb(W, m, t, r0, r0 * .92, 8); base = t; }
  const grow = (p, dir, len, rad, lv) => { const q = [0, 1, 2].map(k => p[k] + dir[k] * len); limb(W, p, q, rad, rad * .62, lv > 1 ? 6 : 4); if (lv === 0) { tips.push(q); return; } const n = lv > 1 ? 3 : 2 + (r() < .6 ? 1 : 0), a0 = r() * 6.283; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + (r() - .5) * .7, sp = .50 + r() * .34, s = nz(dir[1] + .01, -dir[0], .3), u = [dir[1] * s[2] - dir[2] * s[1], dir[2] * s[0] - dir[0] * s[2], dir[0] * s[1] - dir[1] * s[0]]; const d = nz(...[0, 1, 2].map(k => dir[k] * .8 + (s[k] * Math.cos(a) + u[k] * Math.sin(a)) * sp + (k === 1 ? .10 : 0))); grow(q, d, len * (.62 + r() * .18), rad * .60, lv - 1); } if (lv === 1) tips.push(q); };
  const top = H - fork, main = wide ? 6 : 5; for (let i = 0; i < main; i++) { const a = i / main * 6.283 + (r() - .5) * .6, lean = i === 0 ? .15 : (wide ? .95 : .66) + r() * .35, d = nz(Math.cos(a) * lean, 1, Math.sin(a) * lean); grow(base, d, top * (.36 + r() * .08), r0 * .62, 2); }
  // fit the crown to the asked size
  let mr = 0, my = 0; tips.forEach(t => { mr = Math.max(mr, Math.hypot(t[0], t[2])); my = Math.max(my, t[1]); }); const kx = R * .88 / mr, ky = (H * .93 - fork) / (my - fork), fit = v => { const f = clamp((v[1] - fork) / 2); v[0] *= lerp(1, kx, f); v[2] *= lerp(1, kx, f); if (v[1] > fork) v[1] = fork + (v[1] - fork) * ky; }; tips.forEach(fit); for (let i = 0; i < W.p.length; i += 3) { const v = [W.p[i], W.p[i + 1], W.p[i + 2]]; fit(v); W.p[i] = v[0]; W.p[i + 1] = v[1]; W.p[i + 2] = v[2]; }
  const cy = H * .60, per = Math.max(3, Math.round((H < 5 ? 210 : 430) / tips.length)), row = wide ? .5 : 0;
  for (const t of tips) for (let k = 0; k < per; k++) {
    const z = R * (H < 5 ? .30 : .205) * (.75 + r() * .5), c = [t[0] + (r() - .5) * z * 1.5, t[1] + (r() - .45) * z * 1.1, t[2] + (r() - .5) * z * 1.5], out = nz(c[0], (c[1] - cy) * 1.2, c[2]), f = nz(out[0] * .7 + (r() - .5) * 1.5, .55 + (r() - .5) * 1.1, out[2] * .7 + (r() - .5) * 1.5), e1 = nz(f[1] + .02, -f[0], (r() - .5) * .8), e2 = nz(e1[1] * f[2] - e1[2] * f[1], e1[2] * f[0] - e1[0] * f[2], e1[0] * f[1] - e1[1] * f[0]), qx = r() < .5 ? 0 : .5, qy = r() < .75 ? row : .5 - row, bs = L.p.length / 3;
    const cl = nz(c[0] - t[0], c[1] - t[1] + z * .5, c[2] - t[2]), nn = nz(out[0] * .8 + cl[0] * .5, out[1] * .8 + cl[1] * .5 + .18, out[2] * .8 + cl[2] * .5), dp = Math.hypot(c[0] / R, (c[1] - cy) / (H * .42), c[2] / R), ao = clamp(.16 + .72 * dp * dp + .20 * out[1], .14, 1.05);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.v([0, 1, 2].map(i => c[i] + (e1[i] * x + e2[i] * y) * z), nn, [qx + (x * .5 + .5) * .5, qy + (y * .5 + .5) * .5], ao); L.i.push(bs, bs + 1, bs + 2, bs, bs + 2, bs + 3);
  }
  return { leaf: L.build(), wood: W.build(), H: H * 1.04, R: R * 1.12 };
}
const SWAY = `{ vec3 ip = vec3(0.);\n#ifdef USE_INSTANCING\n ip = instanceMatrix[3].xyz;\n#endif\n float ph = dot(ip.xz, vec2(.13, .21)); float k = position.y * position.y * .00075 * uWind; transformed.x += (sin(uTime * 1.1 + ph) + .5 * sin(uTime * 2.7 + ph * 1.7)) * k; transformed.z += cos(uTime * .9 + ph) * k; transformed.y += sin(uTime * 3.1 + ph + position.x * 2.) * .02 * uWind; }`;
const BACKLIT = 'float bl = pow(clamp(dot(normalize(vWP - cameraPosition), uSun), 0., 1.), 3.) ; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.25, .5) * bl * directionalLights[0].color * sunLit(vWP, vec3(0., 1., 0.)) * .30; reflectedLight.indirectSpecular *= .15; reflectedLight.directSpecular *= .12;';

const MIP = 'diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(dFdx(vMapUv * 1024.), dFdx(vMapUv * 1024.)), dot(dFdy(vMapUv * 1024.), dFdy(vMapUv * 1024.))))) * .28;';
// clipped garden shrubs made of the same photographed leaves as the trees; list: [x, y, z, size, turn]
export function shrubs(list, parent, F) {
  const r = rng(71), L = new Geo(), N = 150;
  for (let k = 0; k < N; k++) {
    const u = (k + .5) / N, y = u * 1.06 - .10, h = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996, d = .70 + r() * .24, out = nz(Math.cos(a) * h, y, Math.sin(a) * h), c = out.map(v => v * d), z = .30 + r() * .12;
    const f = nz(out[0] + (r() - .5) * .9, out[1] + (r() - .5) * .9, out[2] + (r() - .5) * .9), e1 = nz(f[1] + .02, -f[0], (r() - .5) * .8), e2 = nz(e1[1] * f[2] - e1[2] * f[1], e1[2] * f[0] - e1[0] * f[2], e1[0] * f[1] - e1[1] * f[0]), qx = r() < .5 ? 0 : .5, qy = r() < .7 ? 0 : .5, bs = L.p.length / 3, ao = clamp(.42 + .55 * Math.max(0, y) + (d - .82) * .8, .3, 1);
    for (const [x, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) L.v([0, 1, 2].map(i => c[i] + (e1[i] * x + e2[i] * q) * z), nz(out[0], out[1] + .25, out[2]), [qx + (x * .5 + .5) * .5, qy + (q * .5 + .5) * .5], ao); L.i.push(bs, bs + 1, bs + 2, bs, bs + 2, bs + 3);
  }
  const mat = std({ map: ART.leaf || leafSpray(), side: THREE.DoubleSide, alphaTest: .42, vertexColors: true, roughness: .82, color: 0xeef0cf }, { shOff: .5, color: MIP, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .82, .5) * .42 * uNight;', normal: 'normal = normalize(vNormal);', light: BACKLIT });
  const core = new THREE.SphereGeometry(.74, 14, 10), dark = std({ color: 0x1b2410, roughness: 1 }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [geo, mt] of [[L.build(), mat], [core, dark]]) { const im = new THREE.InstancedMesh(geo, mt, list.length); list.forEach((e, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(e[0], e[1], e[2]), q.setFromAxisAngle(up, e[4]), new THREE.Vector3(e[3] * 1.08, e[3], e[3] * 1.08)).premultiply(F))); im.layers.enable(2); if (geo === core) { im.layers.enable(1); im.layers.enable(3); } im.computeBoundingSphere(); parent.add(im); }
}
export function buildNature(T, X, G, scene, r, o = {}) {
  const lt = ART.leaf || leafSpray(), pt = ART.palm || palmTex(), Rn = rng(1234), root = new THREE.Group(); scene.add(root);
  const leafMat = (map, tint) => std({ map, side: THREE.DoubleSide, alphaTest: .42, alphaToCoverage: !!o.a2c, vertexColors: true, roughness: .82, color: tint }, { shOff: 1.2, vert: SWAY, color: MIP, emissive: 'if (uNight > 0.) { float up = .5 - .5 * inverseTransformDirection(normalize(vNormal), viewMatrix).y; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .80, .48) * (.10 + .75 * up * up) * uNight; }', normal: 'normal = normalize(vNormal);', light: BACKLIT });
  const woodMat = std({ roughness: .95, color: 0x6b5744, vertexColors: true }, { vert: SWAY });
  const types = [{ ...broad(31, 11, 5.4), map: lt, tint: 0xfff6e2 }, { ...broad(12, 13.5, 6.6, 1), map: lt, tint: 0xf2f0d0 }, { ...broad(77, 9, 4.2), map: lt, tint: 0xf3e6bd }, { ...palm(5, 12), map: pt, tint: 0xd9d6bd }, { ...broad(47, 3.0, 2.3), map: lt, tint: 0xdfe0b8 }];
  types.forEach(t => { t.lm = leafMat(t.map, t.tint); t.dm = new THREE.MeshBasicMaterial({ map: t.map, alphaTest: .4, side: THREE.DoubleSide, colorWrite: false }); });

  // ---- photograph every tree type once for use at a distance
  const CW = 256, CH = 512, at = new THREE.WebGLRenderTarget(CW * types.length, CH, { samples: 4, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  { const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0, 60); const oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(); r.setRenderTarget(at); r.setClearColor(0x232c18, 0); r.clear();
    types.forEach((t, i) => { const m = new THREE.Mesh(t.leaf, new THREE.MeshBasicMaterial({ map: t.map, alphaTest: .35, side: THREE.DoubleSide, vertexColors: true, color: t.tint })), w = new THREE.Mesh(t.wood, new THREE.MeshBasicMaterial({ color: 0x6b5744, vertexColors: true })); s.clear(); s.add(m, w); cam.left = -t.R; cam.right = t.R; cam.top = t.H * 1.01; cam.bottom = 0; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); at.viewport.set(i * CW, 0, CW, CH); at.scissor.set(i * CW, 0, CW, CH); at.scissorTest = true; r.setRenderTarget(at); const ac = r.autoClear; r.autoClear = false; r.render(s, cam); r.autoClear = ac; m.material.dispose(); w.material.dispose(); });
    r.setRenderTarget(null); r.setClearColor(oc, oa); }
  const bbGeo = new THREE.PlaneGeometry(1, 1); bbGeo.translate(0, .5, 0);
  const bbMat = std({ map: at.texture, alphaTest: .4, alphaToCoverage: !!o.a2c, roughness: .85 }, {
    vPars: `attribute vec3 iT; attribute float iC; varying float vC; varying vec3 vN2;`,
    vert: `{ vec3 c = instanceMatrix[3].xyz; vec3 f = cameraPosition - c; f.y = 0.; f = normalize(f); vec3 rt = vec3(f.z, 0., -f.x); vec3 w = c + rt * position.x * iT.x + vec3(0., 1., 0.) * position.y * iT.y; float s = position.x * 2.; vN2 = normalize(rt * s * .85 + f * .55 + vec3(0., .38, 0.)); transformed = w; vC = iC; }`,
    vEnd: 'vMapUv = vec2((iT.z + uv.x * .98 + .01) / ' + types.length + '., uv.y); mvPosition = viewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition; vWP = transformed;',
    pars: 'varying float vC; varying vec3 vN2;', color: 'diffuseColor.rgb = diffuseColor.rgb * vC * 1.5; diffuseColor.a *= 1.35;', shOff: 7, normal: 'normal = normalize((viewMatrix * vec4(vN2, 0.)).xyz);', light: BACKLIT
  });
  // ---- plant the trees: woods, gardens, and one here and there between the houses
  const cells = new Map(), CS = 90, B = G.box, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3(); let count = 0;
  const put = (px, pz, y, k, s) => { const key = Math.floor(px / CS) + ',' + Math.floor(pz / CS); if (!cells.has(key)) cells.set(key, { x: (Math.floor(px / CS) + .5) * CS, z: (Math.floor(pz / CS) + .5) * CS, y, t: types.map(() => []), all: [] }); const c = cells.get(key), e = [px, y - .15, pz, s, Rn() * 6.283, .72 + Rn() * .5]; c.t[k].push(e); c.all.push([e, k]); count++; };
  const step = 8.6;
  for (let z = B.z0 + 8; z < B.z1 - 8; z += step) for (let x = B.x0 + 8; x < B.x1 - 8; x += step) {
    const px = x + (Rn() - .5) * step * .95, pz = z + (Rn() - .5) * step * .95, L = G.landAt(px, pz); if (L.d < 13 || L.slope > .8 || T.lake(px, pz) < 9) continue; if (o.keepOut && o.keepOut(px, pz)) continue; const wood = T.woods(px, pz, L.d - 9), zn = T.zone && T.zone(px, pz, { d: L.d - 9 }), open = zn && zn.no;
    if (zn && zn.bare && Rn() > .07) continue; const den = wood * (open ? .8 : L.d < 150 ? .62 : .42), lone = open ? .24 : .17, u = Rn(); if (u > den + lone) continue; const k = Rn() < .06 ? 3 : Rn() < .30 ? 4 : Rn() < .42 ? 0 : Rn() < .5 ? 1 : 2; put(px, pz, L.y, k, .70 + Rn() * .62);
  }
  // a row of trees along the water
  for (const Q of T.shores) { Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d < L; d += 13 + Rn() * 12) { const t = d / L, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); for (const w of [11, -11]) { const nx = (b[1] - a[1]) / L * w, nz2 = -(b[0] - a[0]) / L * w, px = x + nx, pz = z + nz2; if (T.lake(px, pz) < 7 || px < B.x0 + 9 || px > B.x1 - 9 || pz < B.z0 + 9 || pz > B.z1 - 9) continue; const g = G.landAt(px, pz); if (g.d < 14 || (o.keepOut && o.keepOut(px, pz))) continue; if (Rn() < (T.inside && T.inside(px, pz) < 0 ? .22 : .75)) put(px, pz, g.y, Rn() < .22 ? 3 : Rn() < .5 ? 2 : 0, .55 + Rn() * .5); } } }); }
  for (const p of T.palms || []) put(p[0], p[1], G.landAt(p[0], p[1]).y, 3, .8 + Rn() * .3);
  const list = [...cells.values()], sph = c => new THREE.Sphere(new THREE.Vector3(c.x, c.y + 10, c.z), CS * .95);
  for (const c of list) {
    c.near = new THREE.Group(); c.near.visible = false; c.sph = sph(c);
    c.build = () => { c.t.forEach((a, k) => { if (!a.length) return; const t = types[k]; for (const [geo, mat, dm] of [[t.leaf, t.lm, t.dm], [t.wood, woodMat, null]]) { const im = new THREE.InstancedMesh(geo, mat, a.length); a.forEach((e, i) => { m4.compose(P.set(e[0], e[1], e[2]), q4.setFromAxisAngle(up, e[4]), Sc.set(e[3] * (.92 + e[5] * .1), e[3], e[3] * (.92 + e[5] * .1))); im.setMatrixAt(i, m4); if (geo === t.leaf) im.setColorAt(i, new THREE.Color(e[5], e[5] * (.96 + .08 * e[5]), e[5] * .95)); }); im.boundingSphere = c.sph; if (dm) im.userData.dm = dm; im.layers.enable(1); im.layers.enable(3); c.near.add(im); } }); c.build = null; };
    const g = new THREE.InstancedBufferGeometry(); g.index = bbGeo.index; g.setAttribute('position', bbGeo.attributes.position); g.setAttribute('normal', bbGeo.attributes.normal); g.setAttribute('uv', bbGeo.attributes.uv); const it = [], ic = []; const im = new THREE.InstancedMesh(g, bbMat, c.all.length);
    c.all.forEach(([e, k], i) => { m4.makeTranslation(e[0], e[1], e[2]); im.setMatrixAt(i, m4); it.push(types[k].R * 2 * e[3], types[k].H * 1.01 * e[3], k); ic.push(e[5]); }); g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(it), 3)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(ic), 1)); im.boundingSphere = c.sph; c.far = im; im.layers.enable(2); im.layers.enable(5);
    root.add(c.near, im);
  }
  // ---- grass blades beside the track
  const bl = new Geo(); { const q = rng(8); for (let i = 0; i < 9; i++) { const a = q() * 6.283, d = Math.sqrt(q()) * .13, x = Math.cos(a) * d, z = Math.sin(a) * d, f = q() * 6.283, w = .006 + q() * .005, h = .55 + q() * .6, le = .2 + q() * .5, cx = Math.cos(f), cz = Math.sin(f), b = bl.p.length / 3; for (const [t, ww] of [[0, 1], [.5, .8], [1, 0]]) { const lx = x - cz * le * t * t * h * .22, lz = z + cx * le * t * t * h * .22; if (ww) { bl.v([lx - cx * w * ww, h * t, lz - cz * w * ww], [0, 1, 0], [0, t], 1); bl.v([lx + cx * w * ww, h * t, lz + cz * w * ww], [0, 1, 0], [1, t], 1); } else bl.v([lx, h * t, lz], [0, 1, 0], [.5, 1], 1); } bl.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4); } }
  const blade = bl.build(), gMat = std({ side: THREE.DoubleSide, roughness: .75 }, {
    vPars: 'attribute vec4 iP; attribute vec4 iR; varying vec2 vG; varying vec4 vNs;',
    vert: `{ float d = distance(iP.xyz, cameraPosition), k = smoothstep(uGR, uGR * .62, d); float c = cos(iR.x), s = sin(iR.x); vec3 q = position; q.xz *= 1.15 + d * .035; q = vec3(q.x * c - q.z * s, q.y * iP.w * k, q.x * s + q.z * c); float w = sin(uTime * 2.3 + iP.x * .6 + iP.z * .4) * .35 + sin(uTime * 5.1 + iP.x * 1.7) * .15; q.x += w * q.y * q.y * .6 * uWind; vec2 cd = iP.xz - uCar.xz; float cl = length(cd); q.xz += cd / max(cl, .3) * smoothstep(4., 1., cl) * q.y * .8; transformed = iP.xyz + q; vG = vec2(uv.y, iR.y); vNs = textureLod(uNoise, iP.xz * .0061, 0.); vNs.w = iR.z; }`.replace('vec3 q = position;', 'vec3 q = position;'),
    vNormal: '', pars: 'varying vec2 vG; varying vec4 vNs;',
    color: `vec3 a = mix(vec3(.060, .066, .026), vec3(.150, .125, .058), smoothstep(.36, .62, vNs.r)); a = mix(a, vec3(.20, .165, .085), vNs.w); diffuseColor.rgb = a * (.42 + 1.5 * vG.x) * (.7 + .6 * vG.y);`,
    normal: 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + normal * .25);', light: BACKLIT
  });
  const old = gMat.onBeforeCompile; U.uGR = { value: 60 }; gMat.onBeforeCompile = s => { old(s); s.vertexShader = 'uniform float uGR; uniform sampler2D uNoise;\n' + s.vertexShader; };
  const gch = []; const per = 14;
  const make = (a, dens) => { const ip = [], ir = [], r2 = rng(a * 7 + 1); for (let i = a; i < a + per && i < T.n; i++) for (const s of [0, 1]) { const sg = s ? 1 : -1; for (let k = 0; k < dens; k++) { const b = T.bar[s][i] - HW, u = r2(), e = u < .62 ? .35 + Math.pow(r2(), 1.35) * Math.min(b, 13) : b + .2 + r2() * 7, hard = T.asph[s][i], gv = T.gravel[s][i]; if (e < Math.max(hard > .4 ? hard + .05 : 0, T.kerb[s][i] > .1 ? 1.5 : 0) || r2() > T.M.grass + .15) continue; if (gv > 1 && e > Math.max(hard, 1.5) - .1 && e < Math.max(hard, 1.5) + gv + .4) continue; if (e > T.ext[s][i] - HW - .6) continue; if (o.noGrass && o.noGrass(i, s, e)) continue;
      const l = sg * (HW + e), f = r2(), x = T.x[i] + T.tx[i] * f * T.ds - T.tz[i] * l, z = T.z[i] + T.tz[i] * f * T.ds + T.tx[i] * l, tall = e > b ? .22 + r2() * .34 : .055 + r2() * .075 + (Math.abs(e - b) < .5 ? .1 : 0); ip.push(x, T.height(i, l, x, z) - .01, z, tall); ir.push(r2() * 6.283, r2(), r2() < .16 ? .4 + r2() * .5 : 0, 0); } }
    const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, blade.attributes[k]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(ip), 4)); g.setAttribute('iR', new THREE.InstancedBufferAttribute(new Float32Array(ir), 4)); g.instanceCount = ip.length / 4; const c = (a + per / 2) % T.n | 0; const m = new THREE.Mesh(g, gMat); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(T.x[c], T.y[c], T.z[c]), 42); m.boundingSphere = g.boundingSphere; return m; };
  for (let a = 0; a < T.n; a += per) { const c = (a + per / 2) % T.n | 0; gch.push({ a, x: T.x[c], z: T.z[c], m: null }); }

  return { count, cells: list, types, atlas: at,
    // called before the all-circuit shadow map is drawn
    prepareShadow(on) { for (const c of list) { if (on && c.build) c.build(); c.near.visible = on; c.far.visible = !on; } },
    update(cam, car, q) {
      const far = cam.position.y - car.y > 24 ? 9e9 : 780, z = Math.tan(cam.fov * Math.PI / 360) / .55, lim = q.trees * 1, cx = cam.position.x, cz = cam.position.z;
      let built = 0; const first = !this.ran; this.ran = true;
      for (const c of list) { const d = Math.hypot(c.x - cx, c.z - cz) * Math.min(1, z * 1.1), dc = Math.hypot(c.x - car.x, c.z - car.z); const n = d < lim || (z < .5 && dc < 90); if (n && c.build && (first || built < 1)) { c.build(); built++; } const rd = n && !c.build; c.near.visible = rd; c.far.visible = !rd && d < far; }
      U.uGR.value = q.grass; let made = 0;
      for (const g of gch) { const d = Math.hypot(g.x - cx, g.z - cz), v = q.grass > 0 && d < q.grass + 16; if (v && !g.m && made < 2) { g.m = make(g.a, q.blades); root.add(g.m); made++; } if (g.m) g.m.visible = v; }
    },
    // one full tree of each kind, so that their shaders are ready before the start
    build() { const need = new Set(types.keys()); for (const c of list) { if (!need.size) break; if (!c.build) continue; let hit = false; c.t.forEach((a, k) => { if (a.length && need.delete(k)) hit = true; }); if (hit) c.build(); } },
    dropGrass() { for (const g of gch) if (g.m) { root.remove(g.m); g.m.geometry.dispose(); g.m = null; } }
  };
}
