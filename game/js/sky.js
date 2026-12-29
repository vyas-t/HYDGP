// Sky: real light scattering plus ray-marched clouds, baked once into a panorama for the chosen time of day.
import * as THREE from 'three';
import { fsq, blit, U, NOISE } from './core.js';

export const TIMES = {
  picture: { name: 'Afternoon', exp: 1.20, cov: .06, dust: .85, wb: [1.03, 1, .965], sat: 1.10 }, golden: { name: 'Golden hour', el: 13, exp: 1.04, cov: .13, wb: [1.05, .975, .97], sat: 1.06, ray: .7 }, sunset: { name: 'Sunset', el: 4.2, exp: 1.70, cov: .16, wb: [1.12, .885, 1.06], sat: .98, ray: .75 }, dusk: { name: 'Night race', el: -14, night: 1, sky: 1, exp: 1.58, cov: -.16, wb: [1.015, 1., .985], sat: 1.09, ray: 0 }, noon: { name: 'Midday', el: 56, exp: .86, cov: .10 }
};
const ATM = /* glsl */`
uniform vec3 uS; 
const vec3 BR = vec3(5.5e-6, 13.0e-6, 28.4e-6); const float BM = 7.5e-6, RE = 6371e3, RA = 6451e3;
float hit(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; return q < 0. ? -1. : -b + sqrt(q); }
vec3 sunT(vec3 p){ float t = hit(p, uS, RA), ds = t / 8.; vec2 o = vec2(0.); for (int i = 0; i < 8; i++) { float h = length(p + uS * ds * (float(i) + .5)) - RE; o += exp(-h / vec2(8000., 1500.)) * ds; } return exp(-(BR * o.x + BM * 1.1 * o.y * .62)); }
vec3 sky(vec3 d){
  d.y = max(d.y, .0015); d = normalize(d); vec3 o = vec3(0., RE + 600., 0.); float t = hit(o, d, RA), mu = dot(d, uS); vec2 od = vec2(0.); vec3 R = vec3(0.), M = vec3(0.); float p0 = 0.;
  for (int i = 0; i < 20; i++) { float f = (float(i) + 1.) / 20., p1 = t * f * f, ds = p1 - p0; vec3 p = o + d * (p0 + p1) * .5; p0 = p1; float h = length(p) - RE; vec2 q = exp(-h / vec2(8000., 1500.)) * ds; od += q * .5; vec3 a = exp(-(BR * od.x + BM * 1.1 * od.y)) * sunT(p); od += q * .5; R += a * q.x; M += a * q.y; }
  float g = .78, pr = .0597 * (1. + mu * mu), pm = .1193 * ((1. - g * g) * (1. + mu * mu)) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5));
  vec3 L = R * BR * pr + M * BM * pm; vec3 ms = (R * BR + M * BM) * .032;   // light scattered more than once
  vec3 c = (L + ms) * 21.; float l = dot(c, vec3(.25, .6, .15)); return mix(c, l * vec3(1.02, 1.0, .98), .02 + .16 * smoothstep(.30, .0, d.y)) * 1.04;
}`;
export function sunColour(el) {   // same maths as sunT, for the direct light
  const s = Math.sin(el), c = Math.cos(el), RE = 6371e3, RA = 6451e3, y0 = RE + 600, b = y0 * s, t = -b + Math.sqrt(b * b - y0 * y0 + RA * RA), n = 40; let r = 0, m = 0;
  for (let i = 0; i < n; i++) { const q = t * (i + .5) / n, h = Math.hypot(c * q, y0 + s * q) - RE; r += Math.exp(-h / 8000) * t / n; m += Math.exp(-h / 1500) * t / n; }
  return [5.5e-6, 13e-6, 28.4e-6].map(k => Math.exp(-(k * r + 12.1e-6 * m * .62)));
}
export class Sky {
  constructor(r, scene, w) {
    this.r = r;
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping };
    this.pano = new THREE.WebGLRenderTarget(w, w / 2, o); this.low = new THREE.WebGLRenderTarget(256, 128, o); this.lowA = this.low.clone(); this.lowB = this.low.clone(); this.grey = new THREE.WebGLRenderTarget(1024, 512, o); this.over = 0; U.uHaze.value = this.low.texture;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true,
      uniforms: { t: { value: this.pano.texture }, uS: U.uSun, uC: { value: new THREE.Color() }, uDisc: { value: 1 }, t2: { value: this.grey.texture }, uOv: { value: 0 }, uLp: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform sampler2D t, t2; uniform vec3 uS, uC; uniform float uDisc, uOv, uLp;
        void main(){ vec3 q = normalize(d); vec2 u = vec2(atan(q.z, q.x) * .15915494 + .5, acos(clamp(q.y, -1., 1.)) * .31830989); vec4 s = mix(textureLod(t, u, 0.), vec4(textureLod(t2, u, 0.).rgb, 0.), uOv); float m = dot(q, uS);
        vec3 c = s.rgb + uDisc * uC * s.a * (smoothstep(.99994, .99998, m) * 900. + pow(max(m, 0.), 2600.) * 4. + pow(max(m, 0.), 220.) * .35); if (uLp > 0.) { vec2 lq = vec2((fract(u.x * 9.) - .5) * 40., (asin(clamp(q.y, -1., 1.)) * 57.3 - 17. - 9. * fract(floor(u.x * 9.) * .37)) ); c += vec3(1., .95, .86) * uLp * smoothstep(1., .55, length(lq / vec2(6., 4.))); float zc = floor(u.x * 26.), sf = fract(u.x * 26.), se = asin(clamp(q.y, -1., 1.)) * 57.3, zh = fract(zc * .618); vec3 nc = zh < .45 ? vec3(.10, .28, 1.) : zh < .7 ? vec3(1., .12, .5) : vec3(1., .55, .14); c += nc * uLp * .55 * smoothstep(.10, .05, abs(sf - .5)) * step(1., se) * step(se, 9. + 20. * zh); } gl_FragColor = vec4(min(c, vec3(900.)), 1.); }`
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.layers.enable(2); this.mesh.layers.enable(5); scene.add(this.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.layers.enableAll(); scene.add(this.sun, this.sun.target);
  }
  // a rain sky: two sheets of torn cloud, bright near the horizon
  greySky() {
    const m = fsq(`varying vec2 vUv; uniform vec3 uK; ${NOISE}
      float h3(vec2 p){ return h21(floor(p)); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
      float f2(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
      void main(){ float a = (vUv.x - .5) * 6.2831853, b = vUv.y * 3.14159265; vec3 d = vec3(sin(b) * cos(a), cos(b), sin(b) * sin(a)); float y = max(d.y, 0.); vec2 p = d.xz / (y + .10) * 1.1 + 40.; float w = f2(p * .7), c1 = f2(p + w * 1.7), c2 = f2(p * 2.6 + w * 2.5 + 9.);
        float l = mix(.20, .86, smoothstep(.25, .74, c1 * .72 + c2 * .28)); l = mix(l, .80, exp(-y * 7.)); l *= mix(1.0, .72, smoothstep(.0, .8, y)); if (d.y < 0.) l *= mix(1., .3, smoothstep(0., -.2, d.y)); gl_FragColor = vec4(l * uK, 0.); }`, { uK: { value: new THREE.Vector3(1.02, 1.12, 1.24).multiplyScalar(U.uNight.value ? .16 : 1.15 * Math.min(1, .35 + U.uSun.value.y * 2.4)) } });
    blit(this.r, m, this.grey); m.dispose();
  }
  // k: 0 clear, 1 fully overcast
  weather(k) {
    this.over = k; this.mat.uniforms.uOv.value = k; this.sun.intensity = this.base * (1 - .965 * k);
    const m = this.mixM ||= fsq('varying vec2 vUv; uniform sampler2D a, b; uniform float k; void main(){ gl_FragColor = vec4(mix(textureLod(a, vUv, 0.).rgb, textureLod(b, vUv, 0.).rgb, k), 1.); }', { a: { value: null }, b: { value: null }, k: { value: 0 } }); m.uniforms.a.value = this.lowA.texture; m.uniforms.b.value = this.grey.texture; m.uniforms.k.value = k; blit(this.r, m, this.low);
  }
  *bake(key, map, steps = 56, tiles = 8) {
    const T = TIMES[key], el = (T.el ?? map.sun[0]) * Math.PI / 180, az = map.sun[1] * Math.PI / 180;
    U.uSun.value.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const c = sunColour(el); this.mat.uniforms.uC.value.setRGB(...c); this.sun.color.setRGB(...c); this.sun.intensity = 21 / Math.PI * 1.22; this.sun.position.copy(U.uSun.value).multiplyScalar(100); this.exposure = T.exp; U.uFog.value.x = T.dust ? 1 / 6200 : 1 / 9800;
    U.uNight.value = T.night ? 1 : 0; const uS = { value: U.uSun.value.clone() }, K = `vec3(${(T.sky || 1).toFixed(2)})`, SKY = T.night ? 'dusk(d)' : T.dust ? 'dusty(sky(d), d)' : 'sky(d)', DUSK = `vec3 dusty(vec3 c, vec3 d){ float y = max(d.y, 0.), l = dot(c, vec3(.25, .6, .15)), k = ${(T.dust || 0).toFixed(2)} * (.46 + .54 * exp(-y * 2.6)); return mix(c, l * vec3(1.09, 1.0, .87), k); } vec3 dusk(vec3 d){ float y = max(d.y, 0.), w = pow(max(dot(normalize(vec3(d.x, .0, d.z) + 1e-5), normalize(vec3(uS.x, 0., uS.z))) * .5 + .5, 0.), 2.2); vec3 z = vec3(.0036, .0062, .0165), m = vec3(.0125, .0150, .0290), h = mix(vec3(.050, .042, .046), vec3(.088, .062, .046), w); vec3 c = mix(h, m, smoothstep(0., .22, y)); return mix(c, z, smoothstep(.12, .85, y)); }`;
    if (T.night) { const a = az + 1.1, e = 58 * Math.PI / 180; U.uSun.value.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); this.mat.uniforms.uC.value.setRGB(0, 0, 0); this.sun.color.setRGB(1, .955, .88); this.sun.intensity = 3.7; this.sun.position.copy(U.uSun.value).multiplyScalar(100); }
    const lowM = fsq(`varying vec2 vUv; ${ATM} ${DUSK} void main(){ float a = (vUv.x - .5) * 6.2831853, b = vUv.y * 3.14159265; vec3 d = vec3(sin(b) * cos(a), cos(b), sin(b) * sin(a)); gl_FragColor = vec4(${SKY}, 1.); }`, { uS });
    blit(this.r, lowM, this.lowA); lowM.dispose(); this.base = this.sun.intensity; this.greySky(); this.weather(this.over);
    const m = fsq(`varying vec2 vUv; uniform vec4 uTile; uniform float uCov; uniform sampler2D uLow; ${ATM} ${DUSK}
      float hh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float f3(vec3 p, int o){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * n3(p); p = p * 2.03 + vec3(7.1, 3.3, 5.7); a *= .5; } return s; }
      const float B = 1500., H = 2500.;
      float dens(vec3 p, int o){ float h = (p.y - B) / H; if (h < 0. || h > 1.) return 0.; float cov = smoothstep(.50 - uCov, .74 - uCov * .5, f3(vec3(p.x, 0., p.z) / 5200. + 11.4, 3)); float shape = f3(p / 1500., o) * .82 + f3(p / 330., max(o - 3, 1)) * .18; float prof = smoothstep(0., .06, h) * smoothstep(.35 + .65 * cov, .10, h); return max(0., shape - .90 + cov * .50 * prof) * 3.4; }
      void main(){
        vec2 uv = uTile.xy + vUv * uTile.zw; float a = (uv.x - .5) * 6.2831853, b = uv.y * 3.14159265; vec3 d = vec3(sin(b) * cos(a), cos(b), sin(b) * sin(a));
        vec3 c = ${SKY}; if (d.y < 0.) c *= mix(1., .35, smoothstep(0., -.25, d.y)); float T = 1.; 
        if (d.y > .012) {
          vec3 zen = textureLod(uLow, vec2(.5, .08), 0.).rgb, sc = sunT(vec3(0., RE + 2500., 0.)) * 21. * .52 * ${K}; float mu = dot(d, uS);
          float ci = f3(vec3(d.xz / (d.y + .12) * vec2(1.1, 3.2), 2.), 6); ci = smoothstep(.46, .90, ci) * smoothstep(.04, .4, d.y) * .30; c = mix(c, sc * .13 * (1. + 1.4 * pow(max(mu, 0.), 6.)) + zen * .5, ci);
          float t0 = B / d.y, t1 = min((B + H) / d.y, t0 + 16000.), st = (t1 - t0) / float(${steps}), t = t0 + st * hh(vec3(gl_FragCoord.xy, 3.)); vec3 L = vec3(0.); float far = 0., wa = 0.;
          float ph = mix(.0796 * (1. - .25) / pow(1.25 - 1. * mu, 1.5), .0796 * (1. - .64) / pow(1.64 - 1.6 * mu, 1.5), .45);
          if (t0 < 60000.) for (int i = 0; i < ${steps}; i++) { vec3 p = d * t; float de = dens(p, 6);
            if (de > .001) { float o = 0., q = 90.; for (int j = 0; j < 5; j++) { o += dens(p + uS * q, 3) * 170.; q *= 1.85; }
              float sh = exp(-o * .010) + .42 * exp(-o * .0022) * .55, hgt = clamp((p.y - B) / H, 0., 1.); vec3 e = sc * sh * (ph * 2.6 + .11) * (1. - .45 * exp(-de * 14.)) + zen * (.42 + .62 * hgt);
              float dt = exp(-de * st * .0165); L += T * (1. - dt) * e; far += T * (1. - dt) * t; wa += T * (1. - dt); T *= dt; if (T < .02) break; }
            t += st; }
          if (wa > 0.) { float f = 1. - exp(-(far / wa) / 26000.); L = mix(L, c * wa, f); T = mix(T, 1., f * .15); } c = c * T + L; T *= 1. - ci * .5; }
        gl_FragColor = vec4(c, T); }`, { uS, uTile: { value: new THREE.Vector4() }, uLow: { value: this.lowA.texture }, uCov: { value: T.cov } });
    const R = this.pano, W = R.width, Hh = R.height;
    for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
      m.uniforms.uTile.value.set(x / tiles, y / tiles, 1 / tiles, 1 / tiles); R.viewport.set(x * W / tiles, y * Hh / tiles, W / tiles, Hh / tiles); R.scissor.copy(R.viewport); R.scissorTest = true; blit(this.r, m, R);
      if (x % 4 === 3) yield (y * tiles + x + 1) / (tiles * tiles);
    }
    m.dispose();
  }
}
