// Shared rendering pieces: uniforms, the material patcher (sun shadows, haze, cloud shade), texture baking.
import * as THREE from 'three';
import { rng } from './util.js';

const v4 = () => ({ value: new THREE.Vector4() }), v3 = (a = 0, b = 0, c = 0) => ({ value: new THREE.Vector3(a, b, c) });
export const U = {
  uTime: { value: 0 }, uSun: v3(0, 1, 0), uHaze: { value: null }, uFog: { value: new THREE.Vector4(1 / 9800, 1 / 620, 0, 1) },
  uSh0: { value: null }, uSh1: { value: null }, uShM0: { value: new THREE.Matrix4() }, uShM1: { value: new THREE.Matrix4() }, uShT: { value: new THREE.Vector4(1 / 2048, 1 / 4096, 1, 1) }, uShQ: { value: 14 }, uFx: { value: 2 },
  uNoise: { value: null }, uCar: v3(), uWind: { value: 1 }, uRC: { value: null }, uRCM: { value: new THREE.Matrix4() }, uRCk: { value: 0 },
  uWet: { value: 0 }, uRain: { value: 0 }, uRCw: { value: 0 }, uCheer: { value: 0 }, uStN: { value: 0 }, uStP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uStC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uNight: { value: 0 }, tGlow: { value: null }, tNeon: { value: null }, uGlowB: { value: new THREE.Vector4(0, 0, 1, 1) }   // soaked ground, falling rain, how much of the mirror image is the whole scene
};

const PARS = /* glsl */`
varying vec3 vWP;
uniform float uFx; uniform float uTime; uniform vec3 uSun; uniform sampler2D uHaze; uniform vec4 uFog; uniform sampler2D uNoise; uniform vec3 uCar; uniform float uWet, uRain, uNight;
vec2 eqUv(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, acos(clamp(d.y, -1., 1.)) * 0.31830989); }
vec3 haze(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float l = length(d); d /= l;
  float hf = uFog.y, k = uFog.x * exp(-max(cameraPosition.y, 0.) * hf);
  float q = d.y * hf, od = abs(q * l) > 1e-3 ? k * (1. - exp(-q * l)) / q : k * l;
  float f = 1. - exp(-max(od, 0.));
  vec3 h = textureLod(uHaze, vec2(eqUv(vec3(d.x, 0., d.z)).x, 0.485), 0.).rgb;
  float sg = max(dot(vec3(d.x, d.y * .5, d.z), uSun), 0.);
  return mix(col, h * (.80 + .35 * uFog.w * pow(sg, 6.)), f * .96);
}`;
const SHADOW = /* glsl */`
uniform float uShQ, uStN; uniform vec4 uStP[4]; uniform vec3 uStC[4];
uniform highp sampler2DShadow uSh0; uniform highp sampler2DShadow uSh1; uniform mat4 uShM0; uniform mat4 uShM1; uniform vec4 uShT; uniform sampler2D tGlow, tNeon; uniform vec4 uGlowB;
float shNear(vec3 c){
  // how far away is the caster? compare again as if the point sat .35, 1.6 and 6 m nearer to the sun
  float px = uShT.x * 1.6 / uShT.z, a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, s = 0.; const float D = 1. / 439.;
  float n = 0., far = 0.; vec2 q0 = vec2(cos(a), sin(a)) * px * .16;
  for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? q0 : i == 1 ? -q0 : i == 2 ? vec2(-q0.y, q0.x) : vec2(q0.y, -q0.x); float h = 1. - texture(uSh0, vec3(c.xy + o, c.z)); if (h > 0.) { n += 1.; far += .25 + 1.2 * (1. - texture(uSh0, vec3(c.xy + o, c.z - .35 * D))) + 3.4 * (1. - texture(uSh0, vec3(c.xy + o, c.z - 1.6 * D))) + 9. * (1. - texture(uSh0, vec3(c.xy + o, c.z - 6. * D))); } }
  float rad = max(uShT.x * 1.1, px * (n > 0. ? .012 + .030 * far / n : .05));
  if (n < .5 || n > 3.5) { vec2 q1 = vec2(cos(a + .8), sin(a + .8)) * max(rad, px * .07); float e = texture(uSh0, vec3(c.xy + q1, c.z)) + texture(uSh0, vec3(c.xy - q1, c.z)) + texture(uSh0, vec3(c.xy + vec2(-q1.y, q1.x), c.z)) + texture(uSh0, vec3(c.xy + vec2(q1.y, -q1.x), c.z)); if (n < .5 && e > 3.99) return 1.; if (n > 3.5 && e < .01) return 0.; }
  for (int i = 0; i < 14; i++) { if (float(i) >= uShQ) break; float f = sqrt((float(i) + .5) / uShQ), t = float(i) * 2.39996 + a; s += texture(uSh0, vec3(c.xy + vec2(cos(t), sin(t)) * f * rad, c.z)); }
  return s / uShQ;
}
float shFar(vec3 c){
  float r = uShT.y * .8; return .25 * (texture(uSh1, vec3(c.xy + vec2(r, r * .4), c.z)) + texture(uSh1, vec3(c.xy + vec2(-r * .4, r), c.z)) + texture(uSh1, vec3(c.xy + vec2(-r, -r * .4), c.z)) + texture(uSh1, vec3(c.xy + vec2(r * .4, -r), c.z)));
}
float sunLit(vec3 wp, vec3 n){
  float nl = clamp(dot(n, uSun), 0., 1.); if (dot(n, uSun) < -.05) return 0.;
  vec3 a = (uShM0 * vec4(wp + n * uShT.z * (1.6 - nl), 1.)).xyz, e = abs(a - .5) * 2.; float m = smoothstep(.86, .98, max(e.x, e.y));
  float s = 1.;
  if (m < 1.) s = shNear(a);
  if (m > 0.) { vec3 b = (uShM1 * vec4(wp + n * uShT.w * (1.8 - nl), 1.)).xyz; vec3 g = abs(b - .5); float f = max(g.x, g.y) < .498 ? shFar(b) : 1.; s = mix(s, f, m); }
  float c = textureLod(uNoise, wp.xz * .00016 + uTime * .00035, 0.).r * .65 + textureLod(uNoise, wp.xz * .00052 + uTime * .0007, 0.).g * .35;
  if (uNight > 0.) { vec4 g = textureLod(tGlow, (wp.xz - uGlowB.xy) * uGlowB.zw, 0.); float h = wp.y - (g.g * 255. - 40.); return s * mix(1., g.r * mix(1., .30, smoothstep(14., 60., h)) + g.b * .75, uNight); }   // floodlights reach the circuit, not the whole city
  return s * mix(1., smoothstep(.36, .46, c) * .62 + .38, uFog.z);
}`;
// neon light from the street fronts: a soft tint on everything near them, and a gleam on smooth surfaces
const NEON = `if (uNight > 0.) { vec2 nu = (vWP.xz - uGlowB.xy) * uGlowB.zw; float nh = exp(-max(0., vWP.y - (textureLod(tGlow, nu, 0.).g * 255. - 40.)) * .035); vec3 n1 = textureLod(tNeon, nu, 0.).rgb, nr = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); vec3 n2 = textureLod(tNeon, nu + nr.xz * 16. * uGlowB.zw, 0.).rgb; float nf = pow(1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 4.), ng = 1. - clamp(material.roughness, 0., 1.); reflectedLight.indirectDiffuse += material.diffuseColor * n1 * n1 * nh * .42; reflectedLight.indirectSpecular += n2 * n2 * nh * (.02 + .5 * nf) * (.12 + ng * ng) * .9; }`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= sunLit(vWP, inverseTransformDirection(nonPerturbedNormal, viewMatrix));');

// lamps of the film scenes (podium, finish, grid). uStN is 0 while driving, so they cost nothing there
const STAGE = `
if (uStN > 0.) for (int si = 0; si < 4; si++) { if (float(si) >= uStN) break; vec3 sd = uStP[si].xyz - vWP; float s2 = dot(sd, sd); IncidentLight sl; sl.direction = normalize((viewMatrix * vec4(sd, 0.)).xyz); float sw = max(0., 1. - s2 / (uStP[si].w * uStP[si].w)); sl.color = uStC[si] * sw * sw; sl.visible = true; if (sw > 0.) RE_Direct(sl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
`;

// rain on anything outdoors: upward faces soak and shine, walls get dark streaks
const WETS = `if (uWet > 0.) { float wy = inverseTransformDirection(nonPerturbedNormal, viewMatrix).y, wk = uWet * smoothstep(.15, .75, wy) * KD, wv = uWet * (1. - smoothstep(.0, .6, abs(wy))) * smoothstep(.42, .62, texture2D(uNoise, vec2((vWP.x + vWP.z) * .13, vWP.y * .02)).g) * KD; diffuseColor.rgb *= 1. - .46 * wk - .30 * wv; roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .30), max(wk * .85, wv * .6)); }`;
// Adds our lighting to a standard or physical material, plus optional custom code.
// o: { vPars, vert (edits `transformed`), pars, color, rough, normal, emissive, light, end, uniforms, mask, key, lit }
export function patch(m, o = {}) {
  const basic = m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime; uniform float uWind; uniform vec3 uCar;\n${o.vPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vWP = (modelMatrix * q).xyz; }\n${o.vEnd || ''}`);
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}\n${basic ? '' : SHADOW}\n${o.pars || ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal || ''}\n${basic || o.mask || o.wet === 0 ? '' : WETS.replaceAll('KD', (o.wet ?? 1).toFixed(2))}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive || ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${o.phys || ''}`)
      .replace('#include <lights_fragment_begin>', LIGHTS.replace('sunLit(vWP, ', o.shOff ? `sunLit(vWP + uSun * ${o.shOff.toFixed(1)}, ` : 'sunLit(vWP, ').replace('directLight.color *= sunLit', o.sunMin ? `directLight.color *= ${(1 - o.sunMin).toFixed(2)} * sunLit` : 'directLight.color *= sunLit').replace(/viewMatrix\)\);/, o.sunMin ? `viewMatrix)) + ${o.sunMin.toFixed(2)};` : 'viewMatrix));') + STAGE)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${o.light || ''}\n${basic ? '' : NEON}`)
      .replace('#include <opaque_fragment>', `${o.end || ''}\n#include <opaque_fragment>\n${o.noFog ? '' : 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vWP);'}\n${o.mask ? 'gl_FragColor.a = 0.;' : ''}`);
    s.fragmentShader = f;
  };
  const key = o.key || JSON.stringify([o.vPars, o.vert, o.pars, o.color, o.rough, o.normal, o.emissive, o.phys, o.light, o.end, o.vNormal, o.vEnd, !!o.mask, !!o.noFog, o.shOff, o.sunMin, o.wet]);
  m.customProgramCacheKey = () => key;
  return m;
}
export const std = (p, o) => patch(new THREE.MeshStandardMaterial(p), o);
export const phys = (p, o) => patch(new THREE.MeshPhysicalMaterial(p), o);

// ------------------------------------------------------------ texture baking on the GPU
export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 7.7)); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); 
  float a = h21(mod(i, per)), b = h21(mod(i + vec2(1,0), per)), c = h21(mod(i + vec2(0,1), per)), d = h21(mod(i + 1., per)); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fb(vec2 u, float per, int oct){ float s = 0., a = .5, n = 0.; for (int i = 0; i < 8; i++) { if (i >= oct) break; s += a * vn(u * per + float(i) * 3.7, per); n += a; a *= .52; per *= 2.; } return s / n; }
vec4 vor(vec2 u, float per){ vec2 p = u * per, i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), o = h22(c) * .86 + .07; float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; id = c; } else if (d < d2) d2 = d; }
  return vec4(d1, d2, id); }`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function blit(r, mat, target) { const old = r.getRenderTarget(); quad.material = mat; r.setRenderTarget(target); r.render(qs, qc); r.setRenderTarget(old); }
export const fsq = (frag, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
export let ANISO = 8;
export const setAniso = a => { ANISO = a; };
export function bake(r, size, body, uniforms = {}, strength = 0) {
  const [w, h] = Array.isArray(size) ? size : [size, size];
  const mk = () => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: ANISO }); return t; };
  const a = mk(), head = `varying vec2 vUv; ${NOISE} ${body}\n`;
  const m1 = fsq(head + 'void main(){ gl_FragColor = tex(vUv); }', uniforms); blit(r, m1, a); m1.dispose();
  if (!strength) return [a.texture];
  const b = mk(), m2 = fsq(head + `void main(){ vec2 e = vec2(1. / ${w.toFixed(1)}, 0.), y = vec2(0., 1. / ${h.toFixed(1)}); float c = tex(vUv).a, dx = tex(vUv + e).a - tex(vUv - e).a, dy = tex(vUv + y).a - tex(vUv - y).a;
    float l = tex(vUv + e * 3.).a + tex(vUv - e * 3.).a + tex(vUv + y * 3.).a + tex(vUv - y * 3.).a; vec3 n = normalize(vec3(-dx, -dy, ${(2 / strength).toFixed(4)}));
    gl_FragColor = vec4(n.xy * .5 + .5, c, clamp(.5 + (c - l * .25) * 1.6, 0., 1.)); }`, uniforms);
  blit(r, m2, b); m2.dispose();
  return [a.texture, b.texture];   // [ sqrt(albedo) + height, normal.xy + height + cavity ]
}
// pictures and models made in Blender. If one does not arrive, the older drawn version is used instead
export const ART = {};
export async function loadArt(base = './mdl/') {
  const tex = (n, rep) => new Promise(ok => { new THREE.TextureLoader().load(base + n + '.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; if (rep) t.wrapS = THREE.RepeatWrapping; if (rep === 2) t.wrapT = THREE.RepeatWrapping; ART[n] = t; ok(); }, undefined, () => ok()); });
  const bin = async (n, f) => { for (let go = 0; go < 2 && !ART[n]; go++) try { const r = await fetch(base + n + '.json', { signal: AbortSignal.timeout(20000 + go * 20000) }); if (r.ok) ART[n] = f(Uint8Array.from(atob((await r.json()).b64), c => c.charCodeAt(0)).buffer); } catch { } };
  const part = (b, o, k, n, tot, off, s) => { const p = new Int16Array(b, o + off * 6, n * 3), q = new Int8Array(b, o + tot * 6 + off * 3, n * 3), c = new Uint8Array(b, o + tot * 9 + off, n), P = new Float32Array(n * 3), N = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { P[i] = p[i] / s; N[i] = q[i] / 127; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.BufferAttribute(Float32Array.from(c), 1)); return g; };
  await Promise.all([tex('leaf'), tex('palm'), tex('people0', 2), tex('people1', 2),
    fetch(base + 'carao.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { ART.carao = {}; for (const k in j) ART.carao[k] = Uint8Array.from(atob(j[k]), c => c.charCodeAt(0)); } }).catch(() => { }),
    bin('people', b => { const h = new Uint32Array(b, 0, 4), tot = h[1] + h[2] + h[3]; let o = 0; return [1, 2, 3].map(k => { const g = part(b, 16, k, h[k], tot, o, 15000); o += h[k]; return g; }); }),
    fetch(base + 'cast.json').then(r => r.ok ? r.json() : null).then(j => { if (j) ART.team = j.v.map(t => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer, [n, m] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s)); let o = 8 + m * 2 + m * 2 % 4; const V = (T, w, s) => { const a = Float32Array.from(new T(b, o, n * w), v => v / s); o += n * w * T.BYTES_PER_ELEMENT; return a; }; g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, 8, m), 1)); A('position', V(Int16Array, 3, 15000), 3); A('normal', V(Int8Array, 3, 127), 3); A('aT', V(Uint8Array, 1, 1), 1); A('aB', V(Uint8Array, 2, 1), 2); A('aW', V(Uint8Array, 1, 255), 1); A('aA', V(Uint8Array, 1, 255), 1); return g; }); }).catch(() => { }),
    fetch(base + 'crew.json').then(r => r.ok ? r.json() : null).then(j => { if (j) ART.crew = j.v.map(t => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer, n = new Uint32Array(b, 0, 1)[0], P = new Int16Array(b, 4, n * 3), N = new Int8Array(b, 4 + n * 6, n * 3), g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s)); A('position', Float32Array.from(P, v => v / 15000), 3); A('normal', Float32Array.from(N, v => v / 127), 3); A('aT', Float32Array.from(new Uint8Array(b, 4 + n * 9, n)), 1); A('aB', Float32Array.from(new Uint8Array(b, 4 + n * 10, n * 2)), 2); A('aW', Float32Array.from(new Uint8Array(b, 4 + n * 12, n), v => v / 255), 1); return g; }); }).catch(() => { }),
    ...['charminar', 'buddha', 'secretariat', 'bronze'].map(k => bin(k, b => { const [n, m, m1] = new Uint32Array(b, 0, 3), S = new Float32Array(b, 12, 1)[0], P = new Int16Array(b, 16, n * 3); let o = 16 + n * 6 + n * 6 % 4; const I = n > 65535 ? new Uint32Array(b, o, m * 3) : new Uint16Array(b, o, m * 3); o += n > 65535 ? m * 12 : m * 6 + m * 6 % 4; const N = new Int8Array(b, o, n * 3), A = new Uint8Array(b, o + n * 3, n), T = new Uint8Array(b, o + n * 4, n), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / S), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, v => v / 127), 3)); g.setAttribute('aO', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i & 1 ? T[i >> 1] : A[i >> 1] / 255), 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, m, m1 }; })),
    fetch(base + 'pit.json').then(r => r.ok ? r.json() : null).then(j => { if (j) ART.pit = j; }).catch(() => { }),
    bin('hand', b => { const n = new Uint32Array(b, 0, 1)[0]; return part(b, 4, 0, n, n, 0, 60000); })]);
}
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = ANISO;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flipY === false) t.flipY = false; return t;
}

export function makeTextures(r) {
  const X = {};
  { const q = rng(99), d = new Uint8Array(256 * 256 * 4), g = new Float32Array(65536);
    // soft tiling noise for clouds, wear and colour changes
    [X.noise] = bake(r, 512, 'vec4 tex(vec2 u){ return vec4(fb(u, 4., 7), fb(u + .31, 8., 6), fb(u + .67, 24., 5), fb(u + .13, 64., 3)); }'); U.uNoise.value = X.noise; }
  X.asphalt = bake(r, 1024, `vec4 tex(vec2 u){
    vec4 a = vor(u, 190.), b = vor(u + .37, 310.); float s = h21(a.zw + 3.), s2 = h21(b.zw + 9.);
    float ha = smoothstep(.66, .10, a.x) * (.45 + .55 * s), hb = smoothstep(.6, .15, b.x) * (.35 + .35 * s2), h = max(ha, hb); float f = fb(u, 256., 2), g = fb(u, 9., 5);
    vec3 st = mix(vec3(.088, .088, .089), mix(vec3(.118, .113, .106), vec3(.172, .170, .168), step(.6, s2)), s * s); vec3 c = mix(vec3(.070, .070, .071), st, smoothstep(.12, .6, ha) * .75); c = mix(c, vec3(.112, .111, .109) * (.78 + .5 * s2), smoothstep(.2, .55, hb) * .45); c *= .90 + .20 * f;
    return vec4(sqrt(c), h * .8 + f * .2); }`, {}, .95);
  X.concrete = bake(r, 512, `vec4 tex(vec2 u){ float n = fb(u, 6., 6), g = fb(u, 128., 2), p = smoothstep(.2, .05, vor(u, 40.).x) * step(.86, h21(vor(u, 40.).zw)); vec3 c = mix(vec3(.30, .295, .28), vec3(.47, .46, .44), n) * (.86 + .28 * g) * (1. - p * .5); return vec4(sqrt(c), n * .3 + g * .3 - p * .6 + .4); }`, {}, 1.2);
  X.gravel = bake(r, 1024, `vec4 tex(vec2 u){ vec4 a = vor(u, 34.), b = vor(u + .21, 72.); float s = h21(a.zw + 1.), t = h21(b.zw + 5.); float ha = sqrt(max(0., 1. - a.x * a.x * 3.2)) * (.6 + .4 * s) * step(.25, s), hb = sqrt(max(0., 1. - b.x * b.x * 3.)) * .5 * (.6 + .4 * t);
    float h = max(ha, hb); vec3 c = ha > hb ? mix(vec3(.36, .31, .24), vec3(.60, .55, .47), s) : mix(vec3(.31, .27, .20), vec3(.52, .47, .39), t); c *= .35 + .75 * smoothstep(.05, .6, h); c *= .85 + .3 * fb(u, 128., 2); return vec4(sqrt(c), h); }`, {}, 4.5);
  X.rock = bake(r, 1024, `float rd(vec2 u, float p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { float n = 1. - abs(vn(u * p + float(i) * 5.1, p) * 2. - 1.); s += a * n * n * n; a *= .55; p *= 2.; } return s; }
    vec4 tex(vec2 u){ vec2 w = u + .06 * (vec2(fb(u, 3., 5), fb(u + .5, 3., 5)) - .5); float big = fb(w, 5., 7), a = rd(w + .2, 7.), g = fb(u, 48., 4), fine = fb(u, 160., 2); float lay = fb(vec2(floor(w.y * 1.) , w.y) + .015 * g, 22., 3); 
      float h = big * .55 + lay * .22 + g * .16 + fine * .07 - smoothstep(.62, .95, a) * .22; vec3 c = mix(vec3(.10, .098, .096), vec3(.36, .345, .325), smoothstep(.28, .66, h)); c = mix(c, vec3(.27, .22, .165), smoothstep(.52, .72, fb(u + .3, 4., 5)) * .45); c *= .75 + .5 * fine; return vec4(sqrt(c), h); }`, {}, 9);
  // grass seen from above: thousands of overlapping blades
  const q = rng(5);
  const grass = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = '#1c2410'; g.fillRect(0, 0, w, w); g.lineCap = 'round';
    for (let i = 0; i < 26000; i++) {
      const t = i / 26000, x = q() * w, y = q() * w, a = q() * 6.283, l = 10 + q() * 26, dry = q() < .13;
      const L = 14 + t * 30 + q() * 10; g.strokeStyle = dry ? `hsl(${46 + q() * 12} ${32 + q() * 16}% ${L + 12}%)` : `hsl(${74 + q() * 26} ${34 + q() * 20}% ${L * .82}%)`; g.lineWidth = 1 + q() * 1.9;
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bx = (q() - .5) * 9, by = (q() - .5) * 9;
      for (const ox of [0, -w, w]) for (const oy of [0, -w, w]) { if (x + ox < -40 || x + ox > w + 40 || y + oy < -40 || y + oy > w + 40) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx * .5 + bx, y + oy + dy * .5 + by, x + ox + dx, y + oy + dy); g.stroke(); }
    }
  }, { repeat: true });
  X.grass = bake(r, 1024, 'uniform sampler2D t; vec4 tex(vec2 u){ vec3 c = texture2D(t, u).rgb; return vec4(sqrt(c), dot(c, vec3(1.2))); }', { t: { value: grass } }, 5); grass.dispose();
  X.carbon = bake(r, 256, `vec4 tex(vec2 u){ vec2 p = u * 16., i = floor(p), f = fract(p); float d = mod(i.x + i.y, 4.); bool w = d < 2.; float t = w ? f.x : f.y, s = w ? f.y : f.x; float h = 1. - pow(abs(s * 2. - 1.), 3.) * .7; h *= .85 + .15 * sin(t * 60.); return vec4(vec3(w ? .20 : .13) * h, h); }`, {}, 1.4);
  return X;
}
