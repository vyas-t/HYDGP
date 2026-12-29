// Rain you can see: falling streaks around the camera, crowns where drops land, and the timing of the weather.
// It only changes the picture. Grip and driving stay the same in every kind of weather.
import * as THREE from 'three';
import { U } from './core.js';
import { clamp, smooth } from './util.js';
export const SKIES = { dry: 'Dry', rain: 'Rain', change: 'Changing' };
// over: cloud cover, rain: how hard it falls, wet: water on the ground
export function plan(kind, t, menu) {
  if (kind === 'rain') return { over: 1, rain: 1, wet: 1 };
  if (kind !== 'change' || menu) return { over: 0, rain: 0, wet: 0 };
  const c = t % 260; // clear, clouds roll in, rain, brighter again, road dries
  return { over: smooth(18, 48, c) * smooth(178, 150, c), rain: smooth(44, 64, c) * smooth(158, 136, c), wet: smooth(48, 80, c) * smooth(245, 160, c) };
}
const N = 3600, NS = 260;
export class Rain {
  constructor(scene) {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); const r = new Float32Array(N * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('r', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = 0; this.g = g;
    this.u = { uTime: U.uTime, uHaze: U.uHaze, uRel: { value: new THREE.Vector3() }, uK: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 r; uniform float uTime; uniform vec3 uRel; varying float a; varying vec2 u; void main(){ vec3 B = vec3(30., 15., 30.), V = vec3(1.4 + r.w, -8.6 - 2.4 * r.w, .8);
        vec3 p = mod(r.xyz * B + V * uTime - cameraPosition, B) - B * .5; vec3 rel = V - uRel; float L = length(rel), len = min(L * .0125, 1.15); vec3 ax = rel / L; float d = length(p); vec3 sd = normalize(cross(ax, p / max(d, .01))); float w = .0032 + d * .00042;
        vec3 q = p + ax * position.y * len + sd * position.x * w * 2.; u = position.xy; a = smoothstep(.9, 2.6, d) * smoothstep(15., 9., d) * (.45 + .55 * r.w); gl_Position = projectionMatrix * viewMatrix * vec4(q + cameraPosition, 1.); }`,
      fragmentShader: `varying float a; varying vec2 u; uniform sampler2D uHaze; uniform float uK; void main(){ vec3 c = textureLod(uHaze, vec2(.5, .25), 0.).rgb; float e = (1. - 4. * u.x * u.x) * (1. - pow(abs(u.y) * 2., 3.)); gl_FragColor = vec4(c * 1.45 + .05, a * e * .34 * uK); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 30; this.m.visible = false; scene.add(this.m);
    const s = new THREE.InstancedBufferGeometry(); s.index = q.index; s.setAttribute('position', q.attributes.position); this.sp = new THREE.InstancedBufferAttribute(new Float32Array(NS * 4), 4).setUsage(THREE.DynamicDrawUsage); s.setAttribute('s', this.sp); s.instanceCount = NS;
    this.s = new THREE.Mesh(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.u },
      vertexShader: 'attribute vec4 s; uniform float uTime; varying vec2 u; varying float f; void main(){ f = clamp((uTime - s.w) / .22, 0., 1.); u = position.xy * 2.; vec4 p = viewMatrix * vec4(s.xyz, 1.); float z = .035 + .11 * f; p.xy += vec2(position.x * z * 1.5, (position.y + .5) * z); gl_Position = projectionMatrix * p; if (f >= 1.) gl_Position = vec4(2., 2., 2., 1.); }',
      fragmentShader: 'varying vec2 u; varying float f; uniform sampler2D uHaze; uniform float uK; void main(){ float y = u.y * .5 + .5, r = abs(abs(u.x) - (.25 + .6 * y)); float a = smoothstep(.22, .0, r) * smoothstep(1., .5, y) + smoothstep(.16, .0, length(u - vec2(0., f * 1.2 - .7))); gl_FragColor = vec4(textureLod(uHaze, vec2(.5, .2), 0.).rgb * 1.5, a * (1. - f) * .5 * uK); }' }));
    this.s.frustumCulled = false; this.s.renderOrder = 19; this.s.visible = false; scene.add(this.s); this.i = 0; this.last = new THREE.Vector3(); this.o = {};
  }
  update(dt, k, cam, T, cut, t) {
    this.m.visible = this.s.visible = k > .02; if (!this.m.visible) { this.last.copy(cam.position); return; }
    const p = cam.position, v = this.u.uRel.value; if (!cut && dt > 0) { v.copy(p).sub(this.last).divideScalar(dt); if (v.length() > 120) v.setLength(120); } this.last.copy(p); this.u.uK.value = clamp(k * 1.2); this.g.instanceCount = Math.round(N * clamp(k));
    const f = cam.getWorldDirection(new THREE.Vector3()), a = Math.atan2(f.x, f.z), n = Math.min(26, Math.round(NS * dt / .22 * k) + 1), A = this.sp.array; for (let i = 0; i < n; i++) { const w = a + (Math.random() - .5) * 1.7, d = 1.5 + 17 * Math.pow(Math.random(), .8), x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d, o = T.probe(x, z, -1, this.o); if (Math.abs(o.lat) > o.bar) continue; A.set([x, o.y + .005, z, t - Math.random() * dt], this.i++ % NS * 4); } this.sp.needsUpdate = true;
  }
}
