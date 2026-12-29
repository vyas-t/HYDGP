// The opening screen's picture, alive: near things drift more than far ones, clouds move, the sun breathes, the lake ripples,
// race cars from the game drive along the lake, traffic crosses the bridge and birds pass. Without WebGL the plain picture stays.
// All places are measured on the picture as if it were 1600 x 900.
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, FOCUS = [.46, .60];
const VS = 'attribute vec2 p; uniform vec4 s; varying vec2 v; void main(){ v = s.xy + vec2(p.x * .5 + .5, .5 - p.y * .5) * s.zw; gl_Position = vec4(p, 0., 1.); }';
const FS = `precision highp float; varying vec2 v; uniform sampler2D A, M, K; uniform float t; uniform vec2 m;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main(){
  float d = texture2D(M, v).r; vec2 u = v + m * (d - .6); vec3 k = texture2D(M, u).rgb; vec2 g = vec2(u.x * 1600., u.y * 900.);
  float w = u.y > .66 ? k.g : 0., s = u.y < .56 ? k.g : 0., gl = 0.;
  if (w > .01) {                                                          // the lake: long low waves, shorter and slower far away
    float z = clamp((u.y - .74) / .26, 0., 1.), y = pow(z + .06, .55) * 62.; vec2 q = vec2(g.x / mix(26., 92., z), y);
    float a = n(q + vec2(t * .22, -t * .85)) - .5, b = n(q * vec2(1.9, 2.1) + vec2(-t * .34, -t * 1.25)) - .5, c = n(vec2(g.x / 210. - t * .05, y * .32 - t * .22)) - .5;
    u += vec2((a + b * .7) * mix(2.6, 10., z) / 1600., (a * .6 - b) * mix(1., 4.6, z) / 900.) * w; gl = (a + b) * .5 + c * .35; }
  vec3 c = texture2D(A, u).rgb;
  if (w > .01) { float l = dot(c, vec3(.3, .59, .11)); c *= 1. + gl * .30 * w; c += vec3(1., .80, .52) * smoothstep(.13, .36, gl) * smoothstep(.34, .72, l) * .30 * w; }
  if (s > .01) {                                                          // clouds: the sky slides along itself, one copy fading into the next
    vec2 f = vec2(.030, -.0035) * (.55 + .75 * (1. - u.y)); float p1 = fract(t / 46.), p2 = fract(p1 + .5); vec3 o = texture2D(K, u).rgb, a = texture2D(K, u - f * (p1 - .5)).rgb, b = texture2D(K, u - f * (p2 - .5)).rgb;
    vec3 e = mix(a, b, abs(p1 * 2. - 1.)) - o; float wi = n(vec2(u.x * 3.1 - t * .012, u.y * 13. + u.x * 2.)) * .6 + n(vec2(u.x * 8. - t * .021, u.y * 31. + u.x * 5.)) * .4; c += s * (e * 1.35 + vec3(.060, .046, .032) * smoothstep(.50, .86, wi) * smoothstep(.46, .16, u.y)); }
  float hz = smoothstep(.36, .455, u.y) * smoothstep(.60, .50, u.y) * (1. - smoothstep(.12, .46, d)); // thin mist between the far buildings
  c = mix(c, mix(vec3(.93, .80, .65), vec3(.79, .77, .77), smoothstep(.1, .8, u.x)), hz * smoothstep(.36, .80, n(vec2(u.x * 5. - t * .022, u.y * 16. + t * .01)) * .65 + n(vec2(u.x * 13. - t * .035, u.y * 30.)) * .35) * .34);
  vec2 r = (g - vec2(20., 316.)) / 900.; float sun = exp(-dot(r, r) * 9.) * .11 + exp(-length(r) * 11.) * .20; c += vec3(1., .74, .40) * sun * (.62 + .38 * sin(t * .42)) * (1. - c * .72);
  gl_FragColor = vec4(c + (h(gl_FragCoord.xy * .37) - .5) / 128., 1.); }`;
// sprites: q = place on the picture, a = place on the sheet, k = kind, strength, blur, hidden behind anything nearer than
const VQ = 'attribute vec4 q; attribute vec4 k; uniform vec4 s; uniform vec2 m; varying vec2 v, a; varying vec4 e; void main(){ v = q.xy; a = q.zw; e = k; float d = k.x > 1.5 && k.x < 2.5 ? .1 : k.w < 0. ? 1. : k.x < .5 ? .93 : .29; vec2 x = (q.xy - m * (d - .6) - s.xy) / s.zw; gl_Position = vec4(x.x * 2. - 1., 1. - x.y * 2., 0., 1.); }';
const FQ = `precision highp float; varying vec2 v, a; varying vec4 e; uniform sampler2D C, M;
void main(){ vec3 k = texture2D(M, v).rgb; float o = e.w < 0. ? 1. : 1. - smoothstep(e.w - .03, e.w, k.r); vec4 c;
  if (e.x < .5) { c = vec4(0.); for (int i = 0; i < 5; i++) c += texture2D(C, a + vec2((float(i) - 2.) * e.z, 0.)); c *= .2; o *= 1. - k.b * .75; gl_FragColor = c * o * e.y; }
  else if (e.x < 1.5) { float r = length(a), g = exp(-r * r * 9.) + exp(-r * r * 60.) * 1.2; vec3 l = e.z > .5 ? vec3(1., .22, .12) : vec3(1., .90, .68); gl_FragColor = vec4(l * g * e.y * o, 0.); }
  else { c = texture2D(C, a); gl_FragColor = c * e.y; } }`;
// the road along the lake: x, y under the wheels, length of a car seen from the side, heading on the sheet
const ROAD = [[1680, 676, 62, 0], [1480, 675.5, 61, .1], [1330, 674, 60, .5], [1200, 668.5, 58, .8], [1100, 662, 56, .9], [1000, 655.5, 53, .8], [900, 650, 51, .6], [690, 647, 50, .6], [600, 649, 51, 1], [520, 651.5, 52, 1.4], [440, 656, 54, 2], [350, 664, 56, 2.9], [260, 676, 60, 4], [180, 695, 66, 5], [90, 722, 74, 5.8], [0, 752, 84, 6.2], [-90, 785, 95, 6.4]];
const LEN = ROAD.map((p, i) => i ? Math.hypot(p[0] - ROAD[i - 1][0], (p[1] - ROAD[i - 1][1]) * 1.6) : 0); for (let i = 1; i < LEN.length; i++) LEN[i] += LEN[i - 1];
const at = s => { let i = 1; while (i < LEN.length - 1 && LEN[i] < s) i++; const f = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1]), a = ROAD[i - 1], b = ROAD[i]; return a.map((x, j) => x + (b[j] - x) * f); };
const DECK = [[676, 513.5], [838, 500.5], [1000, 493.5], [1108, 488.5], [1192, 485.5], [1430, 481.5], [1600, 480]], deck = x => { let i = 1; while (i < DECK.length - 1 && DECK[i][0] < x) i++; const a = DECK[i - 1], b = DECK[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
const STANDS = [[4, 622, 104, 660], [584, 584, 690, 612], [954, 588, 1112, 614]], R = (a, b) => a + Math.random() * (b - a);
export class Town {
  constructor(on) {
    this.on = on; this.cv = $('town'); this.img = $('hpic'); this.t = R(20, 300); this.m = [0, 0]; this.to = [0, 0]; this.cars = []; this.next = 1.2; this.scale = 1; this.slow = 0; this.flash = [];
    this.lights = Array.from({ length: 22 }, (_, i) => ({ x: R(676, 1600), v: (i % 2 ? 1 : -1) * R(15, 26), b: R(.5, .95) })); this.birds = Array.from({ length: 7 }, (_, i) => ({ x: -i * 24 - R(0, 16), y: (i % 2 ? 1 : -1) * i * 7 + R(-5, 5), f: R(0, 8), r: R(.85, 1.15), z: R(12, 18) })); this.flock = -60; this.high = 175;
    if (calm) return; addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.to = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; }, { passive: true }); this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; this.cv.classList.remove('on'); }); this.start().catch(e => console.warn('town', e));
  }
  async start() {
    const pic = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); }; await this.img.decode(); const [M, K, C] = await Promise.all(['m', 'sky', 'cars'].map(n => pic(`./img/home-${n}.webp`)));
    const gl = this.cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return; const make = (v, f) => { const P = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(P, o); } gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error('link'); return { P, u: n => gl.getUniformLocation(P, n), a: n => gl.getAttribLocation(P, n) }; };
    this.A = make(VS, FS); this.Q = make(VQ, FQ); [this.img, M, K, C].forEach((im, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, i === 3); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); const f = i === 3 ? gl.RGBA : gl.RGB; gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, im); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
    gl.useProgram(this.A.P); ['A', 'M', 'K'].forEach((n, i) => gl.uniform1i(this.A.u(n), i)); this.full = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.full); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); this.quads = gl.createBuffer(); gl.useProgram(this.Q.P); gl.uniform1i(this.Q.u('C'), 3); gl.uniform1i(this.Q.u('M'), 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.U = { s: this.A.u('s'), t: this.A.u('t'), m: this.A.u('m'), s2: this.Q.u('s'), m2: this.Q.u('m'), p: this.A.a('p'), q: this.Q.a('q'), k: this.Q.a('k') }; this.gl = gl; this.last = 0; const run = now => { requestAnimationFrame(run); if (document.hidden || !this.gl || !this.on()) { this.last = 0; return; } const ms = this.last ? now - this.last : 16; this.last = now; this.step(Math.min(ms, 60) / 1000); this.draw(); this.cv.classList.add('on'); this.adapt(ms); }; requestAnimationFrame(run);
  }
  // weak devices get a slightly softer picture before they get a stuttering one
  adapt(ms) { if (ms > 200) return; this.slow = this.slow * .96 + (ms > 26 ? 1 : 0) * .04; this.age = (this.age || 0) + 1; if (this.age > 90 && this.slow > .6 && this.scale > .5) { this.scale *= .82; this.slow = 0; this.age = 0; } }
  step(dt) {
    this.t += dt; const g = 1 - Math.exp(-dt * 1.8); this.m[0] += (this.to[0] - this.m[0]) * g; this.m[1] += (this.to[1] - this.m[1]) * g;
    if ((this.next -= dt) < 0) { const n = [1, 2, 2, 3][Math.random() * 4 | 0]; let s = 0; for (let i = 0; i < n; i++) { let c; do c = Math.random() * 6 | 0; while (this.cars.some(o => o.c === c)); this.cars.push({ s: -s, c, v: R(300, 325) }); s += R(95, 190); } this.next = R(6.5, 10); }
    const end = LEN[LEN.length - 1]; for (const c of this.cars) c.s += c.v * dt * (c.s > 1150 ? .78 : 1); this.cars = this.cars.filter(c => c.s < end); for (const l of this.lights) { l.x += l.v * dt; if (l.x > 1604) l.x = 676; if (l.x < 676) l.x = 1604; }
    this.flock += dt * 21; if (this.flock > 1850) { this.flock = -R(150, 500); this.high = R(120, 215); } for (const b of this.birds) b.f += dt * 9 * b.r * (Math.sin(this.t * .55 + b.r * 30) > -.1 ? 1 : .0);
    if (Math.random() < dt * 1.5) { const s = STANDS[Math.random() * 3 | 0]; this.flash.push({ x: R(s[0], s[2]), y: R(s[1], s[3]), a: 1 }); } for (const f of this.flash) f.a -= dt * 5.5; this.flash = this.flash.filter(f => f.a > 0);
  }
  draw() {
    const gl = this.gl, U = this.U, w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; const d = Math.min(devicePixelRatio || 1, 2, 2560 / w) * this.scale, W = Math.round(w * d), H = Math.round(h * d); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } gl.viewport(0, 0, W, H);
    // a slow breath of the camera: a little closer, a little to the side
    const r = w / h, z = .972 - .012 * Math.sin(this.t * .10), T = this.t; let sw = 1, sh = 1; if (r > 16 / 9) sh = 16 / 9 / r; else sw = r / (16 / 9); sw *= z; sh *= z; const s = [(1 - sw) * FOCUS[0], (1 - sh) * FOCUS[1], sw, sh], m = [(Math.sin(T * .16) * .75 + this.m[0] * .55) * .0062, (Math.sin(T * .115 + 1) * .6 + this.m[1] * .45) * .0040];
    gl.disable(gl.BLEND); gl.useProgram(this.A.P); gl.uniform4fv(U.s, s); gl.uniform2fv(U.m, m); gl.uniform1f(U.t, T % 4600); gl.bindBuffer(gl.ARRAY_BUFFER, this.full); gl.enableVertexAttribArray(U.p); gl.vertexAttribPointer(U.p, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(U.p);
    const V = [], quad = (x0, y0, x1, y1, a0, b0, a1, b1, k) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) V.push((i ? x1 : x0) / 1600, (j ? y1 : y0) / 900, i ? a1 : a0, j ? b1 : b0, ...k); }, glow = (x, y, r, a, red, hide) => quad(x - r, y - r, x + r, y + r, -1, -1, 1, 1, [1, a, red, hide]);
    for (const l of this.lights) glow(l.x, deck(l.x) + (l.v > 0 ? -1.2 : .8), 4.2, l.b, l.v < 0 ? 0 : 1, .42); for (const f of this.flash) glow(f.x, f.y, 5.5, f.a * f.a * .9, 0, -1);
    for (const c of this.cars) { if (c.s < 0) continue; const [x, y, l, a] = at(c.s), i = Math.min(6.999, a), b = i | 0, L = l * 1.3, hh = L * 80 / 192, put = (n, o) => { const u = n * .125, v0 = c.c * 80 / 528; quad(x - L / 2, y - hh * .70, x + L / 2, y + hh * .30, u + .004, v0 + .004, u + .121, v0 + 80 / 528 - .004, [0, o, .0005, x > 560 && x < 1010 ? .97 : 2]); }; put(Math.round(i), 1); }
    for (const b of this.birds) { const x = this.flock + b.x + Math.sin(T * .3 + b.r * 9) * 6, y = this.high + b.y + Math.sin(T * .42 + b.r * 21) * 7, f = b.f % 8 | 0; quad(x - b.z / 2, y - b.z / 4, x + b.z / 2, y + b.z / 4, f / 16 + .001, 481 / 528, f / 16 + .0615, 527 / 528, [2, .72, 0, 2]); }
    if (!V.length) return; gl.enable(gl.BLEND); gl.useProgram(this.Q.P); gl.uniform4fv(U.s2, s); gl.uniform2fv(U.m2, m); gl.bindBuffer(gl.ARRAY_BUFFER, this.quads); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(U.q); gl.enableVertexAttribArray(U.k); gl.vertexAttribPointer(U.q, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(U.k, 4, gl.FLOAT, false, 32, 16); gl.drawArrays(gl.TRIANGLES, 0, V.length / 8); gl.disableVertexAttribArray(U.q); gl.disableVertexAttribArray(U.k);
  }
}
