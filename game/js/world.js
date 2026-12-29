// Ground: road, kerbs, run-off, hills and mountains.
import * as THREE from 'three';
import { std, U } from './core.js';
import { HW } from './track.js';
import { clamp, lerp, smooth, noise, fbm } from './util.js';

const N2W = /* glsl */`
vec3 bend(vec3 vn, vec3 wn, vec2 t, float k){ vec3 T = normalize(vec3(1., 0., 0.) - wn * wn.x), B = cross(wn, T); vec3 w = normalize(wn + (T * t.x - B * t.y) * k); return normalize((viewMatrix * vec4(w, 0.)).xyz); }
vec3 sq(vec3 c){ return c * c; }
float ln(float x, float c, float w){ float a = fwidth(x); return smoothstep(w + a, w - a, abs(x - c)) * clamp(w / max(a, 1e-4) * 1.2, 0., 1.); }`;

const GROUND = /* glsl */`
uniform sampler2D tGrass, tGrassN, tGravel, tGravelN, tRock, tRockN, tAsph, tAsphN; uniform float uGrass;
// Deccan ground: dry grass over red-brown earth, never repeating
vec3 grassCol(vec2 p, out vec4 nn, out float ro, float near, float lush){
  vec4 a = texture2D(tGrass, p * .37), b = texture2D(tGrass, p.yx * .083 + .3), z = texture2D(uNoise, p * .0061), z2 = texture2D(uNoise, p * .043), e = texture2D(tGravel, p * .31);
  vec3 c = sq(a.rgb) * mix(vec3(1.), sq(b.rgb) * 7.5, .55); c = mix(c, sq(b.rgb) * 1.15, smoothstep(30., 130., near)); c *= .86 * mix(vec3(1.02, .86, .66), vec3(1.42, 1.12, .80), smoothstep(.36, .62, z.r)) * (.72 + .56 * z2.g);
  vec3 d = mix(vec3(.140, .112, .083), vec3(.225, .195, .155), z2.r) * (.62 + .75 * sq(e.rgb).r / .22 * .5) * (.8 + .4 * z.g); float m = smoothstep(.30, .52, lush * .74 + (z2.b - .5) * .55 + (z.g - .5) * .5 + (a.a - .4) * .12);
  nn = mix(texture2D(tGravelN, p * .31), texture2D(tGrassN, p * .37), m); ro = .94; return mix(d, c, m); }
`;
let GR = .5;
function groundMat(X, extra) {
  const u = { tGrass: { value: X.grass[0] }, tGrassN: { value: X.grass[1] }, tGravel: { value: X.gravel[0] }, tGravelN: { value: X.gravel[1] }, tRock: { value: X.rock[0] }, tRockN: { value: X.rock[1] }, tAsph: { value: X.asphalt[0] }, tAsphN: { value: X.asphalt[1] }, uGrass: { value: GR } };
  return std({ roughness: .95, metalness: 0 }, { ...extra, uniforms: { ...u, ...(extra.uniforms || {}) }, pars: N2W + GROUND + (extra.pars || '') });
}

// the street lamps themselves: pools under each one, and their images drawn out along the tarmac towards the viewer
const LAMP = `vec3 lampD = vec3(0.), lampS = vec3(0.);
  void lampRow(float ss, float la, vec4 tb, vec3 Nw, vec3 V, float gl, float P){ vec3 T3 = vec3(tb.x, 0., tb.y), S3 = vec3(-tb.y, 0., tb.x), C = vec3(1., .93, .82); vec3 Rr = reflect(-V, vec3(0., 1., 0.)); float aim = clamp(dot(Rr, T3) * 9.6 / max(Rr.y, .04), -110., 110.);
    for (int s = 0; s < 2; s++) { float sg = s == 0 ? -1. : 1., of = s == 0 ? .5 * P : 0., dl = sg * ((s == 0 ? tb.z : tb.w) - 1.2) - la, k0 = floor((ss - of) / P);
      for (int k = 0; k < 2; k++) { vec3 L = T3 * ((k0 + float(k)) * P + of - ss) + S3 * dl + vec3(0., 9.6, 0.); float d2 = dot(L, L); lampD += C * 92. * max(L.y, 0.) / (d2 * sqrt(d2)) * smoothstep(1500., 500., d2); }
      if (gl > 0.) { float k1 = floor((ss + aim - of) / P); for (int k = 0; k < 2; k++) { vec3 L = T3 * ((k1 + float(k)) * P + of - ss) + S3 * dl + vec3(0., 9.6, 0.); float d2 = dot(L, L); vec3 Ln = L / sqrt(d2), H = normalize(Ln + V); float nh = max(dot(Nw, H), 0.), vh = max(dot(V, H), 0.), a2 = .042, q = nh * nh * (a2 - 1.) + 1.; lampS += C * max(0., 1. - abs(dot(L, T3) - aim) / P) * a2 / (q * q) * (.04 + .96 * pow(1. - vh, 5.)) * gl * smoothstep(16000., 4000., d2); } } } }`;
export function buildGround(T, X, scene) {
  GR = T.M.grass; const PAL = T.M.paint.flat().map(c => new THREE.Color(c));
  const n = T.n, out = {}; const g = new THREE.Group(); g.name = 'ground'; scene.add(g);
  const lat = (i, a) => [T.x[i] - T.tz[i] * a, T.z[i] + T.tx[i] * a];
  const strip = (cols, make, wrapN = n) => {           // sweep `cols` points along the lap
    const pos = [], at = {}, idx = [];
    for (let i = 0; i <= wrapN; i++) for (let c = 0; c < cols; c++) { const v = make(i % n, c, i); pos.push(...v.p); for (const k in v) if (k !== 'p') (at[k] ||= []).push(...(Array.isArray(v[k]) ? v[k] : [v[k]])); }
    for (let i = 0; i < wrapN; i++) for (let c = 0; c < cols - 1; c++) { const a = i * cols + c, b = a + cols; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const k in at) e.setAttribute(k, new THREE.Float32BufferAttribute(at[k], at[k].length / (pos.length / 3)));
    e.setIndex(idx); e.computeVertexNormals();
    // join the seam at the start line
    const N = e.attributes.normal; for (let c = 0; c < cols; c++) { const a = c, b = wrapN * cols + c; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z); N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    return e;
  };
  // cut a long strip into pieces so off-screen parts are skipped
  const chunks = (geo, mat, cols, per = 60, setup) => {
    const idx = geo.index.array, rowTris = (cols - 1) * 6, rows = idx.length / rowTris;
    for (let a = 0; a < rows; a += per) { const e = new THREE.BufferGeometry(); for (const k in geo.attributes) e.setAttribute(k, geo.attributes[k]); const b = Math.min(rows, a + per); e.setIndex(new THREE.BufferAttribute(idx.slice(a * rowTris, b * rowTris), 1));
      const bb = new THREE.Box3(), v = new THREE.Vector3(), P = geo.attributes.position; for (let i = a * cols; i < (b + 1) * cols; i++) bb.expandByPoint(v.fromBufferAttribute(P, i)); e.boundingBox = bb; e.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(e, mat); setup && setup(m); g.add(m); }
  };

  // ---------------- road
  const RC = 13;
  const road = strip(RC, (i, c, raw) => { const a = lerp(-HW, HW, c / (RC - 1)), [x, z] = lat(i, a); return { p: [x, T.flat(i, a), z], aR: [a, raw * T.ds, T.line[i], T.decel[i] * .8 + Math.min(1, Math.abs(T.lk[i]) * 34) * .75], aT: [T.tx[i], T.tz[i], T.bar[0][i], T.bar[1][i]] }; });
  const roadMat = std({ roughness: .9 }, { wet: 0,
    uniforms: { tA: { value: X.asphalt[0] }, tN: { value: X.asphalt[1] }, uL: { value: T.L }, uSlots: { value: 14 }, uHW: { value: HW }, uLP: { value: 12 * T.ds } },
    vPars: 'attribute vec4 aR; varying vec4 vR; attribute vec4 aT; varying vec4 vT;', vert: 'vR = aR; vT = aT;',
    pars: N2W + 'varying vec4 vT;' + LAMP + `varying vec4 vR; uniform sampler2D tA, tN, uRC; uniform mat4 uRCM; uniform float uLP; uniform float uL, uSlots, uHW, uRCk, uRCw; float pud = 0.;
      float hr(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      vec2 ring(vec2 p, float s){ vec2 i = floor(p / s), f = fract(p / s) - .5; float h = hr(i), t = fract(uTime * (1.3 + h) + h * 7.); vec2 c = (vec2(h, hr(i + 9.7)) - .5) * .5, d = f - c; float l = length(d), r = t * .42; return d / max(l, .01) * sin((l - r) * 60.) * smoothstep(.10, .0, abs(l - r)) * (1. - t); }`,
    color: /* glsl */`
      float la = vR.x, ss = vR.y; float sd = ss > uL * .5 ? ss - uL : ss; vec2 p = vWP.xz; float dc = length(vWP - cameraPosition);
      vec2 p2 = mat2(.799, .602, -.602, .799) * p * .83 + .37; vec4 A = texture2D(tA, p * .56), A2 = texture2D(tA, p2); float bm = smoothstep(.40, .60, texture2D(uNoise, p * .043).r); vec4 Z = texture2D(uNoise, p * .013), Z2 = texture2D(uNoise, vec2(la * .11, ss * .0021)), Z3 = texture2D(uNoise, vec2(la * .55, ss * .008));
      A = mix(A, A2, bm); vec3 c = sq(A.rgb); c = mix(c, vec3(dot(c, vec3(.3333))) * vec3(1.01, 1., .985), .45);
      c *= vec3(2.02, 1.98, 1.92) * (1. + .50 * (Z.r - .5) + .34 * (Z2.g - .5)) * (.93 + .14 * texture2D(uNoise, p * .19).b);                                   // old and new tarmac
      float pt = texture2D(uNoise, vec2(floor(ss / 46.) * .137, floor((la + uHW) / 4.7) * .31)).b; vec2 pq = vec2(fract(ss / 46.) * 46., fract((la + uHW) / 4.7) * 4.7); float pe = min(min(pq.x, 46. - pq.x), min(pq.y, 4.7 - pq.y)), pw = fwidth(la) + .004; if (pt > .60) { c *= .74 + .10 * Z3.a; c = mix(c, vec3(.020), smoothstep(.036 + pw, .020, pe + (A.a - .5) * .024) * .7 * min(1., .032 / pw)); }                 // repaired panels
      float seam = max(ln(abs(la + .3), 2.35, .012), 0.) * .5; c *= 1. - seam;
      { vec2 pj = p + (texture2D(uNoise, p * .23).rg - .5) * .9 + (texture2D(uNoise, p * 1.3).gb - .5) * .10; float cz = texture2D(uNoise, pj * .021 + .2).g, fp = length(fwidth(p)) + 1e-5, cw = abs(cz - .5) / (fwidth(cz) + 2e-5) * fp, hw = .007 + .009 * A.a, cr = smoothstep(hw + fp, hw * .5, cw) * smoothstep(.55, .66, texture2D(uNoise, p * .0047 + .7).r) * clamp(hw * 1.6 / fp, .0, 1.); c = mix(c, vec3(.026), cr * .62); }   // tar-filled cracks
      { float jn = abs(fract(ss / 91.) - .5) * 91.; c *= 1. - .55 * ln(jn, .0, .02); }                                    // joints across the road
      { float eg = smoothstep(uHW - 1.7, uHW - .4, abs(la)); c = mix(c, vec3(.17, .145, .115), eg * smoothstep(.40, .72, Z3.b * .5 + Z.b * .6) * .55); }   // dust blown against the edge
      float ld = la - vR.z; float grv = exp(-ld * ld * .20) * .66 + exp(-pow(abs(ld) - .78, 2.) * 5.5) * .6;     // two dark lanes where tyres run
      float rub = clamp(grv * (.42 + vR.w), 0., 1.) * (.72 + .56 * Z3.r); 
      float sk = smoothstep(.57, .66, texture2D(uNoise, vec2(la * 1.9 + 3., ss * .0045)).g) * smoothstep(.1, .55, vR.w) * exp(-ld * ld * .14); rub = clamp(rub + sk * .55, 0., 1.);
      c = mix(c, vec3(.036, .035, .035), rub * .84);
      // twin black lines left by locked and spinning tyres
      { float mk = 0.; for (int i = 0; i < 3; i++) { float fi = float(i), cell = floor(ss / 38. + fi * .37), h0 = hr(vec2(cell, fi * 7.3)), h1 = hr(vec2(cell + 3.1, fi)); float t = fract(ss / 38. + fi * .37), x = la - vR.z * .8 - (h0 - .5) * 5. - (h1 - .5) * 2.4 * t * t; float on = smoothstep(.0, .12, t - .1 * h1) * smoothstep(.95, .45 + .3 * h0, t) * step(.42 - .5 * vR.w, h1); mk = max(mk, on * (smoothstep(.17, .10, abs(x - .76)) + smoothstep(.17, .10, abs(x + .76)))); } mk *= .55 + .45 * smoothstep(.3, .7, A.a * .6 + texture2D(uNoise, vec2(la * 3., ss * .03)).g * .5); c = mix(c, vec3(.022), mk * .62); rub = max(rub, mk * .6); }
      float mar = smoothstep(.55, .8, Z3.g) * smoothstep(1.6, 3.6, abs(ld)) * vR.w; c = mix(c, c * 1.25 + .012, mar * .5);
      if (dc < 42.) { vec2 cq = vec2(la, mod(ss, 512.)) * 10.; vec2 ci = floor(cq); float ch = hr(ci + 1.7), cs = .10 + .16 * hr(ci + 5.1); float cr = step(.90, ch) * smoothstep(cs, cs * .5, length((fract(cq) - .5) * vec2(1., .55) + (ch - .95) * 3.)) * smoothstep(1.7, 3.0, abs(ld)) * smoothstep(42., 14., dc) * (.12 + vR.w); c = mix(c, vec3(.010), min(cr * .6, .5) * clamp(.018 / (length(fwidth(p)) + 1e-5), 0., 1.) * smoothstep(.07, .03, length(fwidth(p)))); }   // rubber crumbs off the racing line
      // paint
      float wear = smoothstep(.25, .5, A.a + Z3.b * .6) ; float w = ln(abs(la), uHW - .24, .085);
      float grid = 0.; { float q = -sd - 6.; float id = floor(q / 8.), f = q - id * 8.; float sg = mod(id, 2.) < .5 ? 1. : -1.; if (id >= 0. && id < uSlots) { float cx = sg * 2.9, lx = abs(la - cx); grid = max(ln(f, .6, .06) * step(lx, 1.15), ln(lx, 1.1, .06) * step(.55, f) * step(f, 1.7)); } }
      float st = step(0., sd) * step(sd, 1.6) * step(abs(la), uHW - .3); float ck = mod(floor(sd / .4) + floor((la + uHW) / .4), 2.);
      float pit = 0.;
      float P = max(w, max(grid, st * ck)); vec3 pc = vec3(.62, .62, .60) * (.75 + .25 * wear); 
      c = mix(c, vec3(.028), st * (1. - ck) * .8); c = mix(c, c * mix(vec3(.76, .76, .775), vec3(1.42, 1.39, 1.34), smoothstep(.40, .78, A.a)), uNight * .75 * (1. - rub * .6)); c *= mix(.90, .66, uNight); P *= .55 + .45 * wear; c = mix(c, mix(pc, vec3(.09), rub * .62), P); if (uNight > 0.) { vec2 lq = vec2(mod(ss + uLP * .5, uLP) - uLP * .5, mod(ss, uLP) - uLP * .5); vec2 lx = vec2(uHW + 4. - la, uHW + 4. + la); vec2 pl = exp(-lq * lq / 34. - lx * lx / 90.); c *= .74 + (uFx > .5 ? 0. : .7 * (pl.x + pl.y)) + .34 * (Z.g - .5) + .30 * (Z3.g - .5); c *= mix(vec3(1.), vec3(.94, .97, 1.04), uNight); } diffuseColor.rgb = c;`,
    rough: 'roughnessFactor = mix(.86 - .20 * smoothstep(.45, .85, A.a) - .06 * Z.g, .52, rub * .75); roughnessFactor = mix(roughnessFactor, .55, P * .8);',
    normal: `vec4 NN = texture2D(tN, p * .56), NM = texture2D(tN, p2); NM.xy = (vec2(.799 * (NM.x - .5) + .602 * (NM.y - .5), -.602 * (NM.x - .5) + .799 * (NM.y - .5))) + .5; NN = mix(NN, NM, bm); vec3 wn = inverseTransformDirection(normal, viewMatrix); vec2 tn = (NN.xy * 2. - 1.) * 1.15 * (1. - P * .6) * (1. - rub * .45) / (1. + dc * .03);
      if (uWet > 0.) { float e = abs(la) / uHW, dry = 1. - uWet; float lo = texture2D(uNoise, p * .023 + .4).r * .42 + texture2D(uNoise, p * .061).g * .35 + Z3.r * .18 + (1. - A.a) * .07 + .10 * smoothstep(.62, .98, e) + .05 * grv; pud = smoothstep(.560 + dry * .30, .635 + dry * .30, lo); float film = uWet * (1. - .55 * dry * clamp(grv, 0., 1.));
        diffuseColor.rgb *= mix(1., mix(.50, .34, pud), film); roughnessFactor = mix(mix(roughnessFactor, .30, film), .035, pud * uWet); vec2 rp = vec2(0.); if (dc < 34.) { rp = (ring(p, .42) + ring(p + 3.3, .27)) * smoothstep(34., 12., dc) * uRain; } vec2 wv = (texture2D(uNoise, p * .9 + uTime * .05).ab - .5) * .10 * uRain; tn = mix(tn * mix(1., .5, film), rp * .30 + wv * .25, pud * uWet) + rp * .08 * (1. - pud); }
      normal = bend(normal, wn, tn, 1.);`,
    light: `reflectedLight.directSpecular *= mix(.38, 1., uWet); if (uNight > 0. && uFx > .5) { vec3 nw = inverseTransformDirection(normal, viewMatrix); lampRow(ss, la, vT, normalize(mix(vec3(0., 1., 0.), nw, .55)), normalize(cameraPosition - vWP), 1., uLP); reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * lampD * 1.25; reflectedLight.directSpecular += directionalLights[0].color * lampS * (.0085 + .018 * rub + .016 * smoothstep(.4, .8, NN.a)) * (.30 + 1.1 * Z.g * (.55 + .9 * Z3.r)) * (1. - .6 * uWet); } if (uNight > 0. && dc < 260.) { vec3 vd = normalize(cameraPosition - vWP); float lz = (fract(ss / 72.) - .5) * 72., sh2 = pow(1. - clamp(vd.y, 0., 1.), 6.), sp = exp(-lz * lz / 420.) * (.45 + .55 * smoothstep(.3, .75, NN.a)); reflectedLight.directSpecular += vec3(1., .955, .88) * sh2 * sp * (.075 + .13 * rub) * (1. - uWet) * smoothstep(260., 120., dc); } if (uNight > 0. && uWet < 1. && uFx > .5) { vec3 e3 = vWP - cameraPosition; vec2 hd = normalize(e3.xz) * uGlowB.zw, nu3 = (vWP.xz - uGlowB.xy) * uGlowB.zw; float gr3 = pow(1. - clamp(-e3.y / length(e3), 0., 1.), 7.); vec3 a3 = textureLod(tNeon, nu3 + hd * 12., 0.).rgb, b3 = textureLod(tNeon, nu3 + hd * 30., 0.).rgb, c3 = textureLod(tNeon, nu3 + hd * 58., 0.).rgb; reflectedLight.indirectSpecular += (a3 * a3 * .5 + b3 * b3 * .8 + c3 * c3) * gr3 * (.045 + .10 * rub + .05 * smoothstep(.45, .8, NN.a)) * (1. - uWet); } reflectedLight.indirectDiffuse *= .85 + .62 * NN.a; float nv = clamp(dot(geometryNormal, geometryViewDir), 0., 1.), gz = pow(1. - nv, 5.); reflectedLight.indirectSpecular *= .55 + 1.6 * gz * (.5 + rub);
      if (uWet > 0. && uRCw <= 0.) reflectedLight.indirectSpecular *= mix(1., .42, uWet); if (uRCw > 0.) { vec4 rq = uRCM * vec4(vWP, 1.); vec2 ru = rq.xy / rq.w + tn * vec2(.035, .16) * mix(1.5, .9, pud); float sp = mix(.030, .0025, pud), lo = mix(3.4, .3, pud); ru = clamp(ru, vec2(.02), vec2(.98)); vec3 rc = vec3(0.); for (int i = -2; i <= 2; i++) rc += textureLod(uRC, ru + vec2(0., float(i) * sp * .5), lo).rgb * (i == 0 ? .30 : i * i == 1 ? .22 : .13);
        float nv2 = clamp(dot(normalize(vNormal), geometryViewDir), 0., 1.), fr = .02 + .98 * pow(1. - nv2, 5.); fr = mix(min(fr * .55, .34) + .02, min(fr * .85, .60), pud); float k = uRCw * uWet; reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rc * fr, k * .96); }
      else if (uRCk > 0.) { vec4 rq = uRCM * vec4(vWP, 1.); vec2 ru = rq.xy / rq.w + (NN.xy - .5) * vec2(.012, .05); float lo = 2.2; vec4 rc = textureLod(uRC, ru, lo) * .4 + textureLod(uRC, ru + vec2(0., .012), lo + 1.) * .3 + textureLod(uRC, ru - vec2(0., .012), lo + 1.) * .3; float cv = 1. - rc.a, rk = (.012 + .55 * gz) * (.22 + .34 * rub + .3 * P) * uRCk * smoothstep(70., 25., length(vWP - uCar)); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rc.rgb * .5, clamp(cv * rk * 1.6, 0., .7)); reflectedLight.indirectDiffuse *= 1. - cv * rk * .8; }`
  });
  chunks(road, roadMat, RC);

  // ---------------- run-off either side of the road
  const eCols = [0, 1.5, 3.2, 5.5, 8, 11, 15, 20, 27, 64];
  for (const s of [0, 1]) {
    const sg = s ? 1 : -1, C = eCols.length;
    const v = strip(C, (i, cc, raw) => {
      const c = s ? cc : C - 1 - cc, ex = T.ext[s][i] - HW, e = c === C - 1 ? ex : Math.min(eCols[c], ex * (.12 + .88 * c / (C - 1))), a = sg * (HW + e), [x, z] = lat(i, a);
      let y = T.height(i, a, x, z) + (c === 0 ? -.004 : 0); if (c === C - 1) y -= .35; else if (c > 0 && T.gravel[s][i] > 1 && e > T.asph[s][i] && e < T.asph[s][i] + T.gravel[s][i]) y -= .05;
      return { p: [x, y, z], aV: [e, raw * T.ds, T.asph[s][i], T.gravel[s][i]], aB: [T.bar[s][i] - HW, T.pal[s][i], T.paint[s][i], T.green[s][i]], aT: [T.tx[i], T.tz[i], T.bar[0][i], T.bar[1][i]] };
    });
    const run = groundMat(X, {
      uniforms: { uPal: { value: PAL }, uLP: { value: 12 * T.ds }, uSd: { value: s }, uHW: { value: HW } }, vPars: 'attribute vec4 aV; attribute vec4 aB; attribute vec4 aT; varying vec4 vV; varying vec4 vB; varying vec4 vT;', vert: 'vV = aV; vB = aB; vT = aT;', pars: 'varying vec4 vT;' + LAMP + 'uniform float uHW; varying vec4 vV; varying vec4 vB; uniform vec3 uPal[6]; uniform float uLP, uSd;',
      color: /* glsl */`
        vec2 p = vWP.xz; float dc = length(vWP - cameraPosition), ro; vec4 nn; vec4 Z = texture2D(uNoise, p * .09), Zb = texture2D(uNoise, p * .021); vec3 c = grassCol(p, nn, ro, dc, max(uGrass + .16, vB.w * .95)); 
        float e = vV.x + (Z.b - .5) * .5; float k = 1.; float g0 = vV.z, g1 = vV.z + vV.w;
        if (vV.w > .8) { float m = smoothstep(g0 - .1, g0 + .2, e) * smoothstep(g1 + .3, g1 - .3, e); vec4 G = texture2D(tGravel, p * .46), G2 = texture2D(tGravel, p.yx * .11); vec3 gc = mix(sq(G.rgb), sq(G2.rgb), .35 + .3 * smoothstep(10., 60., dc)) * (.80 + .5 * Zb.r); float rake = sin((vV.x + Zb.r * .6) * 5.2) * .5 + .5; gc *= .88 + .16 * rake; c = mix(c, gc * vec3(1.02, .95, .84), m); nn = mix(nn, texture2D(tGravelN, p * .46), m); k = mix(1., 1.5, m); }
        if (vV.z > .4) { float m = smoothstep(vV.z + .06, vV.z - .06, vV.x + (Z.a - .5) * .1); vec4 A = texture2D(tAsph, p * .56); A = mix(A, texture2D(tAsph, mat2(.799, .602, -.602, .799) * p * .83 + .37), smoothstep(.40, .60, Zb.g)); vec3 ac = sq(A.rgb) * mix(1.55, 2.0, Zb.r) * vec3(1.01, 1., .98); float dust = smoothstep(1.2, 0., vB.x - vV.x) * .7 + smoothstep(.55, .8, Zb.g) * .25; ac = mix(ac, vec3(.20, .165, .12), dust * .75);
          // three bands of paint beyond the kerb
          float w = vB.z; if (w > .6) { float q = (vV.x - 1.46) / (w - .2), aw = fwidth(q); float in1 = smoothstep(-aw, aw, q) * smoothstep(1. + aw, 1. - aw, q); int o = vB.y > .5 ? 3 : 0; vec3 pc = mix(uPal[o], uPal[o + 1], smoothstep(.36 - aw, .36 + aw, q)); pc = mix(pc, uPal[o + 2], smoothstep(.68 - aw, .68 + aw, q)); float wr = smoothstep(.32, .62, Z.g * .6 + A.a * .45 + .1); pc *= .62 + .3 * Zb.g; ac = mix(ac, mix(ac * 1.2, pc, .55 + .42 * wr), in1 * smoothstep(.6, 1.6, w)); ro = mix(ro, .55, in1); }
          if (uNight > 0.) { vec2 jq = vec2(abs(fract(vV.y / 7.5) - .5) * 7.5, abs(fract(vV.x / 4.6 + .5) - .5) * 4.6), jw = vec2(fwidth(vV.y), fwidth(vV.x)) + .004; float jn = max(smoothstep(.016 + jw.x, .0, 3.75 - jq.x) * min(1., .03 / jw.x), smoothstep(.016 + jw.y, .0, 2.3 - jq.y) * min(1., .03 / jw.y)); float cell = fract(sin(dot(floor(vec2(vV.y / 7.5, vV.x / 4.6 + .5)), vec2(12.99, 78.2))) * 43758.5); float stn2 = smoothstep(.54, .74, texture2D(uNoise, p * .034 + .31).g * .7 + Z.r * .3); ac *= (.84 + .22 * cell) * (1. - .55 * jn) * (1. - .42 * stn2) * vec3(.93, .97, 1.05); }
          c = mix(c, ac, m); nn = mix(nn, texture2D(tAsphN, p * .56), m); ro = mix(ro, .86, m); }
        if (uNight > 0.) { float so = vV.y + (1. - uSd) * uLP * .5, lz = mod(so + uLP * .5, uLP) - uLP * .5, lx = vV.x - vB.x + 1.4; c *= .72 + (uFx > .5 ? 0. : .9 * exp(-lz * lz / 30. - lx * lx / 34.)); }
        diffuseColor.rgb = c;`,
      rough: 'roughnessFactor = ro;',
      normal: 'vec3 wn = inverseTransformDirection(normal, viewMatrix); normal = bend(normal, wn, nn.xy * 2. - 1., k * 1.2 / (1. + dc * .02));',
      light: 'if (uNight > 0. && uFx > .5) { vec3 nw = inverseTransformDirection(normal, viewMatrix); lampRow(vV.y, (uSd * 2. - 1.) * (uHW + vV.x), vT, normalize(mix(vec3(0., 1., 0.), nw, .7)), normalize(cameraPosition - vWP), 1., uLP); reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * lampD * 1.1; reflectedLight.directSpecular += directionalLights[0].color * lampS * .008; } reflectedLight.indirectDiffuse *= .5 + .7 * nn.a; reflectedLight.directDiffuse *= .72 + .4 * nn.a; reflectedLight.indirectSpecular *= .35;'
    });
    chunks(v, run, C);
  }

  // ---------------- kerbs: raised, ridged, red and white, dirty where cars hit them
  const kerbMat = std({ roughness: .6 }, {
    uniforms: { tN: { value: X.concrete[1] } }, vPars: 'attribute vec3 aK; varying vec3 vK;', vert: 'vK = aK;', pars: N2W + 'varying vec3 vK; uniform sampler2D tN;',
    color: `float b = fract(vK.y / 3.), w = fwidth(vK.y / 3.); float red = smoothstep(.5 - w, .5 + w, abs(b * 2. - 1.)); vec4 Z = texture2D(uNoise, vec2(vK.y * .05, vK.x * .4)), Zf = texture2D(uNoise, vWP.xz * .6); 
      vec3 c = mix(vec3(.66, .65, .62), vec3(.50, .022, .018), red); vec4 Zs = texture2D(uNoise, vec2(vK.y * .012, vK.x * 1.7)), Zc = texture2D(uNoise, vWP.xz * 1.9); float chip = smoothstep(.60, .66, Zc.g * .6 + Zf.r * .5) * .9; c = mix(c, vec3(.235, .225, .205) * (.8 + .5 * Zc.b), chip); float d = smoothstep(.40, .70, Zs.g * .7 + Z.g * .3 + .22 * smoothstep(.9, .1, vK.x)); c = mix(c, c * .20 + .010, d * .78); c *= .82 + .36 * Zf.b; float rid = sin(vK.y * 31.4); float rf = 1. / (1. + 60. * fwidth(vK.y)); c *= 1. - .22 * smoothstep(.2, -.9, rid) * rf; diffuseColor.rgb = c * step(.02, vK.z) + (1. - step(.02, vK.z)) * vec3(.2);`,
    rough: 'roughnessFactor = mix(.5, .8, d);', normal: '{ float hK = (.0050 * smoothstep(-.4, .5, rid) + .0016 * Zc.b - .0012 * chip) * rf * smoothstep(.02, .2, vK.x); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(hK) * r1 + dFdy(hK) * r2); normal = normalize(abs(dt) * normal - gr * 1.6); }'
  });
  const prof = [[0, 0], [.05, .012], [.35, .045], [.75, .055], [1.15, .062], [1.38, .05], [1.46, -.03]];
  for (const s of [0, 1]) {
    const sg = s ? 1 : -1; let i = 0; while (i < n && T.kerb[s][i] > .05) i++;
    for (let done = 0; done < n;) {
      while (done < n && T.kerb[s][(i + done) % n] <= .05) done++; if (done >= n) break; const a = done; while (done < n && T.kerb[s][(i + done) % n] > .05) done++; const cnt = done - a; if (cnt < 4) continue;
      const pos = [], ak = [], idx = [], C = prof.length;
      for (let q = 0; q <= cnt; q++) { const j = (i + a + q) % n, f = smooth(0, 5, q) * smooth(cnt, cnt - 5, q); for (let cc = 0; cc < C; cc++) { const c = s ? cc : C - 1 - cc, e = prof[c][0], l = sg * (HW - .02 + e), [x, z] = lat(j, l); pos.push(x, T.flat(j, l) + prof[c][1] * f + .006, z); ak.push(e, q * T.ds, f); } }
      for (let q = 0; q < cnt; q++) for (let c = 0; c < C - 1; c++) { const o = q * C + c, b = o + C; idx.push(o, o + 1, b, b, o + 1, b + 1); }
      const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 3)); e.setIndex(idx); e.computeVertexNormals(); g.add(new THREE.Mesh(e, kerbMat));
    }
  }

  // ---------------- the land around the circuit
  const PAD = (() => { const mid = (T.pit.a + (T.pitSpan >> 1)) % n, sg = T.ps ? 1 : -1, dep = 62, off = HW + 14 + dep, [x, z] = lat(mid, sg * off); return { uPad: { value: new THREE.Vector4(x, z, T.tx[mid], T.tz[mid]) }, uPadS: { value: new THREE.Vector2(Math.min(T.pitSpan * T.ds - 40, 400) / 2 + 26, dep) } }; })();
  const hillShader = far => ({
    vPars: 'attribute vec2 aF; varying vec2 vF;', vert: 'vF = aF;', uniforms: PAD, pars: 'varying vec2 vF; uniform vec4 uPad; uniform vec2 uPadS;',
    color: /* glsl */`
      vec3 wn0 = inverseTransformDirection(normalize(vNormal), viewMatrix); vec2 p = vWP.xz; float dc = length(vWP - cameraPosition), ro; vec4 nn; vec4 Zm = texture2D(uNoise, p * .011), Zb = texture2D(uNoise, p * .0021); vec3 c = grassCol(p, nn, ro, dc, uGrass * .75 + .16 + vF.x * .5); float k = 1.;
      vec3 ff = mix(vec3(.060, .052, .026), vec3(.115, .090, .045), Zm.g) * (.55 + .9 * texture2D(uNoise, p * .05).b); c = mix(c, ff, vF.x * .8);
      ${far ? `float d2 = smoothstep(500., 2600., dc); vec3 ct = mix(vec3(.21, .19, .16), vec3(.10, .115, .065), smoothstep(.42, .60, Zm.g * .6 + Zb.r * .4)); float bl = texture2D(uNoise, p * .055).a; ct *= .6 + .9 * bl; c = mix(c, ct, d2);` : ''}
      float sl = 1. - wn0.y; float rk = max(smoothstep(.16, .34, sl + (Zm.b - .5) * .25), vF.y * smoothstep(.45, .62, Zm.r * .5 + texture2D(uNoise, p * .06).g * .5 + sl)); 
      if (rk > 0.) { float sc = .07; vec3 w = pow(abs(wn0), vec3(4.)); w /= w.x + w.y + w.z; vec4 R = texture2D(tRock, vWP.zy * sc) * w.x + texture2D(tRock, vWP.xz * sc) * w.y + texture2D(tRock, vWP.xy * sc) * w.z; vec3 rc = sq(R.rgb) * vec3(1.45, 1.18, .90) * 1.35; c = mix(c, rc, rk); nn = mix(nn, texture2D(tRockN, vWP.zy * sc) * w.x + texture2D(tRockN, vWP.xz * sc) * w.y + texture2D(tRockN, vWP.xy * sc) * w.z, rk); k = mix(k, 1.6, rk); }
      { vec2 pq = p - uPad.xy, pl = vec2(dot(pq, uPad.zw), dot(pq, vec2(-uPad.w, uPad.z))); vec2 pe = abs(pl) - uPadS; float pd = max(pe.x, pe.y) + (Zm.g - .5) * 14.; float pm = smoothstep(5., -5., pd); if (pm > 0.) { vec4 A = texture2D(tAsph, p * .4); vec2 sl = fract(pl / vec2(9., 7.)); float jn = smoothstep(.012, .0, min(sl.x, sl.y)) * smoothstep(300., 40., dc); vec3 cc = mix(vec3(.185, .180, .170), vec3(.26, .25, .235), texture2D(uNoise, floor(pl / vec2(9., 7.)) * .13).g) * (.7 + .5 * Zm.r + .3 * A.a) * (1. - .6 * jn); cc *= 1. - .35 * smoothstep(.55, .75, texture2D(uNoise, p * .03).b); c = mix(c, cc, pm); ro = mix(ro, .82, pm); k *= 1. - .7 * pm; } }
      c = mix(c, vec3(.055, .05, .035), smoothstep(.2, -1.2, vWP.y + 1.0)); diffuseColor.rgb = c;`,
    rough: 'roughnessFactor = ro;',
    normal: `normal = bend(normal, wn0, nn.xy * 2. - 1., k * ${far ? '.8 / (1. + dc * .004)' : '1.2 / (1. + dc * .02)'});`,
    light: 'reflectedLight.indirectDiffuse *= .5 + .7 * nn.a; reflectedLight.directDiffuse *= .72 + .4 * nn.a; reflectedLight.indirectSpecular *= .3;'
  });
  // close land: 5 m grid, dropped below the run-off strips where they cover it
  const x0 = Math.min(...T.x) - 300, x1 = Math.max(...T.x) + 300, z0 = Math.min(...T.z) - 300, z1 = Math.max(...T.z) + 300, S = 7;
  const nx = Math.ceil((x1 - x0) / S / 32) * 32, nz = Math.ceil((z1 - z0) / S / 32) * 32; const H = new Float32Array((nx + 1) * (nz + 1)), F = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array((nx + 1) * (nz + 1)); out.box = { x0, z0, x1: x0 + nx * S, z1: z0 + nz * S };
  out.forest = T.woods || (() => 0); const rocky = T.rocky || (() => 0);
  let hint = 0;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * S, z = z0 + j * S, q = j * (nx + 1) + i, k = T.near(x, z), dx = x - T.x[k], dz = z - T.z[k], la = -T.tz[k] * dx + T.tx[k] * dz, sd = la > 0 ? 1 : 0, d = Math.max(Math.abs(la), Math.hypot(dx, dz)), ex = T.ext[sd][k];
    let y = T.height(k, Math.sign(la || 1) * d, x, z); if (d < ex - 1) y -= 1.6 * smooth(ex - 1, ex - 5, d) + .1; H[q] = y; D[q] = d - ex + 9; F[q] = out.forest(x, z, d - ex);
  }
  out.landAt = (x, z) => { const u = clamp((x - x0) / S, 0, nx - .001), v = clamp((z - z0) / S, 0, nz - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * (nx + 1) + i; const h = (A) => A[q] * (1 - a) * (1 - b) + A[q + 1] * a * (1 - b) + A[q + nx + 1] * (1 - a) * b + A[q + nx + 2] * a * b; return { y: h(H), d: h(D), f: h(F), slope: Math.hypot(H[q + 1] - H[q], H[q + nx + 1] - H[q]) / S }; };
  const landMat = groundMat(X, hillShader(false));
  const nrm = (i, j) => { const a = Math.max(i - 1, 0), b = Math.min(i + 1, nx), c = Math.max(j - 1, 0), d = Math.min(j + 1, nz); const gx = (H[j * (nx + 1) + b] - H[j * (nx + 1) + a]) / ((b - a) * S), gz = (H[d * (nx + 1) + i] - H[c * (nx + 1) + i]) / ((d - c) * S), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
  for (let cj = 0; cj < nz; cj += 32) for (let ci = 0; ci < nx; ci += 32) {
    const pos = [], no = [], af = [], idx = [];
    for (let j = 0; j <= 32; j++) for (let i = 0; i <= 32; i++) { const a = ci + i, b = cj + j, q = b * (nx + 1) + a; pos.push(x0 + a * S, H[q], z0 + b * S); no.push(...nrm(a, b)); af.push(F[q], rocky(x0 + a * S, z0 + b * S)); }
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const a = j * 33 + i, b = a + 33; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); e.setAttribute('aF', new THREE.Float32BufferAttribute(af, 2)); e.setIndex(idx); const m = new THREE.Mesh(e, landMat); g.add(m);
  }
  // distant mountains: rings that get coarser with distance
  const farMat = groundMat(X, hillShader(true)); farMat.name = 'far';
  { const R = [], A = 240; let r = 0; const cx = (out.box.x0 + out.box.x1) / 2, cz = (out.box.z0 + out.box.z1) / 2, hx = (out.box.x1 - out.box.x0) / 2 - 3, hz = (out.box.z1 - out.box.z0) / 2 - 3;
    for (let q = 0; q < 70; q++) { R.push(r); r += 22 + q * 4.6; }
    const pos = [], af = [], idx = [];
    R.forEach((rr, j) => { for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c) / hx, Math.abs(s) / hz), kr = Math.min(hx, hz) * 1.25; const m = lerp(k, kr, smooth(0, 1400, rr)); const x = cx + c * (m + rr), z = cz + s * (m + rr); const y = T.land(x, z) - (j === 0 ? 3 : 0); pos.push(x, y, z); af.push(out.forest(x, z, 99) * smooth(400, 0, rr), 0); } });
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('aF', new THREE.Float32BufferAttribute(af, 2)); e.setIndex(idx); e.computeVertexNormals();
    const N = e.attributes.normal; for (let j = 0; j < R.length; j++) { const a = j * (A + 1), b = a + A; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z); N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    const m = new THREE.Mesh(e, farMat); m.frustumCulled = false; g.add(m); out.far = m; }
  // ---------------- lakes and river: ripples, mirror image, shallow green rim with light dancing on the bed
  if (T.lakes.length) {
    const bx = [x0 - 260, z0 - 260, x1 + 260, z1 + 260], SN = 384, sd = new Uint8Array(SN * SN * 4); for (let j = 0; j < SN; j++) for (let i = 0; i < SN; i++) { const d = clamp(-T.lake(lerp(bx[0], bx[2], (i + .5) / SN), lerp(bx[1], bx[3], (j + .5) / SN)) / 60) * 255, q = (j * SN + i) * 4; sd[q] = sd[q + 1] = sd[q + 2] = d; sd[q + 3] = 255; }
    const ST = new THREE.DataTexture(sd, SN, SN); ST.minFilter = ST.magFilter = THREE.LinearFilter; ST.needsUpdate = true;
    const wm = out.water = std({ color: 0x0c1512, roughness: .05, metalness: 0 }, { wet: 0, uniforms: { tRef: { value: null }, uRefK: { value: 0 }, uRefM: { value: new THREE.Matrix4() }, tShore: { value: ST }, uSB: { value: new THREE.Vector4(bx[0], bx[1], 1 / (bx[2] - bx[0]), 1 / (bx[3] - bx[1])) } },
      pars: N2W + `uniform sampler2D tRef, tShore; uniform float uRefK; uniform mat4 uRefM; uniform vec4 uSB;
        float cau(vec2 p){ float s = 1., t = uTime * .55; mat2 m = mat2(-.6, -.8, .8, -.6); for (int i = 0; i < 3; i++) { p = m * p * 1.27; vec2 q = p + vec2(t * (.6 + .3 * float(i)), -t * .5); vec2 g = abs(fract(q + .28 * sin(q.yx * 2.9 + t)) - .5); s = min(s, length(g)); } return pow(clamp(1. - s * 2.1, 0., 1.), 5.); }`,
      color: `float dc = length(vWP - cameraPosition); vec2 p = vWP.xz; vec4 w1 = texture2D(uNoise, p * .021 + uTime * vec2(.0035, .0021)), w2 = texture2D(uNoise, p.yx * .057 - uTime * vec2(.006, .004)), w3 = texture2D(uNoise, p * .0031), w4 = texture2D(uNoise, p * .19 + uTime * vec2(-.017, .012));
        vec2 rp = ((w1.ab - .5) * .75 + (w2.gb - .5) * .7 + (w4.ga - .5) * .45 * smoothstep(120., 10., dc)) * mix(1., .30, smoothstep(40., 700., dc)); float gust = smoothstep(.40, .62, w3.g * .6 + texture2D(uNoise, p * .0011 + uTime * .0012).r * .4); rp *= .55 + .8 * gust;
        float sh = texture2D(tShore, (p - uSB.xy) * uSB.zw).r * 60. + (w1.g - .5) * 1.6, dep = sh * .16; vec2 bp = p + rp * dep * 1.4;
        vec4 bd = texture2D(tGravel2, bp * .13); vec3 bed = bd.rgb * bd.rgb * vec3(.62, .58, .40) * (.5 + .7 * texture2D(uNoise, bp * .05).g); bed *= .75 + 2.6 * cau(bp * .34) * smoothstep(0., .5, dep) * smoothstep(3.2, .6, dep) * smoothstep(260., 40., dc);
        vec3 deep = mix(vec3(.040, .060, .046), vec3(.066, .088, .064), w3.r); vec3 ex = exp(-dep * vec3(1.5, .85, 1.25)); diffuseColor.rgb = mix(deep, bed, ex); 
        float fo = smoothstep(.75, .15, sh + (w4.r - .5) * 1.2 + .25 * sin(uTime * .9 + w1.r * 20.)) * smoothstep(.42, .62, w4.g) * smoothstep(300., 60., dc); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .53, .48), fo * .7);`.replace('tGravel2', 'tGv'),
      rough: 'roughnessFactor = mix(.05, .17, smoothstep(60., 900., dc)); roughnessFactor = mix(roughnessFactor, .6, fo);', normal: 'vec3 wn = vec3(0., 1., 0.); normal = bend(normal, wn, rp, .20);',
      light: 'reflectedLight.indirectSpecular *= mix(1., .14, uNight); reflectedLight.indirectDiffuse *= .8; if (uRefK > 0.) { vec4 rq = uRefM * vec4(vWP, 1.); vec2 ruv = rq.xy / rq.w + rp * vec2(.035, .075) * smoothstep(3., 60., dc); vec3 rf = textureLod(tRef, ruv, mix(.6, 1.4, gust)).rgb; float fr = .025 + .975 * pow(1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 5.); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rf * fr, uRefK * (1. - fo)); }' });
    { const u = wm.onBeforeCompile; wm.onBeforeCompile = s => { u(s); s.uniforms.tGv = { value: X.gravel[0] }; s.fragmentShader = s.fragmentShader.replace('uniform sampler2D tRef, tShore;', 'uniform sampler2D tRef, tShore, tGv;'); out.wu = s.uniforms; }; }
    T.shores.forEach(l => { const sh = new THREE.Shape(l.map(v => new THREE.Vector2(v[0], -v[1]))), e = new THREE.ShapeGeometry(sh); e.rotateX(-Math.PI / 2); e.computeVertexNormals(); const m = new THREE.Mesh(e, wm); m.position.y = T.water; m.userData.water = true; g.add(m); (out.lakes ||= []).push(m); });
  }
  g.traverse(o => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  out.group = g; return out;
}
