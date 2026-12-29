// The front page picture: the circuit photograph fills the screen, with a slow drift that moves near things more than far ones,
// live water, moving haze, and a soft dissolve from one circuit to the next. Falls back to plain pictures without WebGL.
import { MAPS } from './maps.js';
const $ = id => document.getElementById(id), FOCUS = { hitec: [.56, .42], charminar: [.57, .40], sagar: [.56, .34], durgam: [.52, .42], golconda: [.56, .38] };
const small = Math.max(screen.width, screen.height) * Math.min(devicePixelRatio || 1, 2) < 1700, url = id => `./img/${id}${small ? '-s' : ''}.webp`, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const VS = 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }', FS = `precision highp float; varying vec2 v; uniform sampler2D A, B, MA, MB; uniform vec4 sA, sB; uniform float t, k; uniform vec2 m;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
vec3 pic(sampler2D T, sampler2D M, vec4 s, float z){
  vec2 q = v; q.y = 1. - q.y; vec2 u = s.xy + ((q - .5) / z + .5) * s.zw;
  float near = smoothstep(.08, 1., u.y); u += (vec2(m.x, m.y * .5) * (near - .35)) * .014;
  float w = texture2D(M, u).r; vec2 r = vec2(u.x * 1.6, u.y * 1.0) * mix(420., 150., near);
  float gl = 0., hz = 0.; if (w > .01) { float a = n(r + vec2(t * .9, t * .5)) - .5, b = n(r * 1.7 - vec2(t * .7, -t * 1.1)) - .5; u += vec2(a, b) * w * .0011 * (.35 + near); gl = smoothstep(.30, .62, a * b * 4. + a * .5 + .12); }
  vec3 c = texture2D(T, u).rgb; c += w * gl * .07 * dot(c, vec3(.33));
  if (u.y < .34) hz = smoothstep(.34, .02, u.y) * (n(vec2(u.x * 3.2 - t * .035, u.y * 7.)) * .6 + n(vec2(u.x * 7. - t * .05, u.y * 15. + 3.)) * .4); return mix(c, vec3(.93, .90, .84), hz * .20 * (1. - w)); }
void main(){ float e = k * k * (3. - 2. * k); vec3 c = pic(B, MB, sB, 1.045 - .045 * e); if (k < 1.) c = mix(pic(A, MA, sA, 1. + .05 * e), c, e); gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - .5) / 255., 1.); }`;

export class Front {
  constructor() {
    this.cv = $('front'); this.now = null; this.old = null; this.k = 1; this.mx = this.my = this.tx = this.ty = 0; this.t = 0; this.tex = new Map(); this.imgs = new Map(); this.first = true;
    try { this.init(); } catch (e) { this.gl = null; }
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { this.tx = e.clientX / innerWidth * 2 - 1; this.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; this.cv.hidden = true; });
  }
  init() {
    const gl = this.cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return; const S = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
    const P = gl.createProgram(); gl.attachShader(P, S(gl.VERTEX_SHADER, VS)); gl.attachShader(P, S(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error('link'); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['A', 'B', 'MA', 'MB', 'sA', 'sB', 't', 'k', 'm'].map(n => [n, gl.getUniformLocation(P, n)])); ['A', 'B', 'MA', 'MB'].forEach((n, i) => gl.uniform1i(this.u[n], i)); this.gl = gl; this.max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }
  // a picture is only shown once it is completely decoded, so nothing flashes or paints in strips
  load(id) { if (!this.imgs.has(id)) { const get = src => { const i = new Image(); i.decoding = 'async'; i.src = src; return (i.decode ? i.decode() : new Promise((r, x) => { i.onload = r; i.onerror = x; })).then(() => i); }; this.imgs.set(id, Promise.all([get(url(id)), get(`./img/${id}-m.webp`).catch(() => null)]).catch(e => { this.imgs.delete(id); throw e; })); } return this.imgs.get(id); }
  up(img, mip) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
  async show(id) {
    if (this.want === id) return; this.want = id; let L; try { L = await this.load(id); } catch { return; } if (this.want !== id) return;
    // plain pictures underneath: the fallback, and what the loading screen shows
    const ims = document.querySelectorAll('.pic'); this.a = 1 - (this.a || 0); const F = FOCUS[id]; Object.assign(ims[this.a].style, { backgroundImage: `url(${url(id)})`, backgroundPosition: `${F[0] * 100}% ${F[1] * 100}%` }); ims[this.a].classList.add('on'); ims[1 - this.a].classList.remove('on');
    if (this.gl) { const e = this.tex.get(id) || { c: this.up(L[0]), m: this.up(L[1]), r: L[0].naturalWidth / L[0].naturalHeight, id }; this.tex.set(id, e); if (this.now && this.now !== e) { if (this.k < 1) { this.next = e; } else { this.k = 0; this.old = this.now; this.now = e; } } else { this.now = e; this.next = null; }
      for (const [k, v] of this.tex) if (v !== this.now && v !== this.old && v !== e && this.tex.size > 3) { this.gl.deleteTexture(v.c); this.gl.deleteTexture(v.m); this.tex.delete(k); break; } this.draw(0); this.cv.classList.add('on'); }
    if (this.first) { this.first = false; document.body.classList.add('shown'); setTimeout(() => document.body.classList.add('settled'), 1700); } this.ahead(id);
  }
  ahead(id) { const i = MAPS.findIndex(m => m.id === id), go = () => { for (const d of [1, -1]) this.load(MAPS[(i + d + MAPS.length) % MAPS.length].id).catch(() => { }); }; clearTimeout(this.idle); this.idle = setTimeout(go, 600); }
  fit(e, w, h) { const r = w / h, F = FOCUS[e.id]; let sw = 1, sh = 1; if (r > e.r) sh = e.r / r; else sw = r / e.r; sw *= .985; sh *= .985; return [(1 - sw) * F[0], (1 - sh) * F[1], sw, sh]; }
  draw(dt) {
    const gl = this.gl; if (!gl || !this.now) return; const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; const d = Math.min(devicePixelRatio || 1, small ? 1.6 : 2, 2560 / w), W = Math.round(w * d), H = Math.round(h * d); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    this.t += dt; if (this.k < 1) this.k = Math.min(1, this.k + dt / (this.next ? .45 : 1.1)); if (this.k >= 1 && this.next) { this.old = this.now; this.now = this.next; this.next = null; if (this.old !== this.now) this.k = 0; } const g = 1 - Math.exp(-dt * 2.2); this.mx += (this.tx * .55 - this.mx) * g; this.my += (this.ty * .55 - this.my) * g;
    gl.viewport(0, 0, W, H); const U = this.u, o = this.old || this.now, s = still ? 0 : 1; [[o.c, 0], [this.now.c, 1], [o.m, 2], [this.now.m, 3]].forEach(([t, i]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform4fv(U.sA, this.fit(o, w, h)); gl.uniform4fv(U.sB, this.fit(this.now, w, h)); gl.uniform1f(U.t, s * this.t % 900); gl.uniform1f(U.k, this.k); gl.uniform2f(U.m, s * (Math.sin(this.t * .11) * .8 + this.mx), s * (Math.sin(this.t * .083 + 1) * .5 + this.my)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
