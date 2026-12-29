// Small maths, random and noise helpers shared by every module.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const P = new Uint8Array(512);
{ const r = rng(7), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU), Math.sin(i / 16 * TAU)]);

// 2D gradient noise, about -1..1
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (h, a, b) => { const q = G[h & 15]; return q[0] * a + q[1] * b; };
  const a = g(P[P[X] + Y], xf, yf), b = g(P[P[X + 1] + Y], xf - 1, yf);
  const c = g(P[P[X] + Y + 1], xf, yf - 1), d = g(P[P[X + 1] + Y + 1], xf - 1, yf - 1);
  return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}
export function fbm(x, y, oct = 5, gain = 0.5, lac = 2.03) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y); n += a; a *= gain; x = x * lac + 17.3; y = y * lac - 9.1; }
  return s / n;
}
export function ridged(x, y, oct = 6) {
  let a = 1, s = 0, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(noise(x, y)); v *= v; v *= w; w = clamp(v * 1.7);
    s += a * v; n += a; a *= 0.5; x = x * 2.07 + 31.7; y = y * 2.07 + 11.9;
  }
  return s / n;
}
export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '–:––.–––';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
export function fmtRs(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
