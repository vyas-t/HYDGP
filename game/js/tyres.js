// Tyre wear. Every car starts on tyres with today's grip and loses a little each lap.
// A stop fits a softer set: more grip than at the start, still above it at the flag.
import { clamp } from './util.js';
export const WEAR = .085, WORN = .17, FRESH = .11;
export const laps = (e, L) => Math.max(0, e.lap + e.car.p.s / L);
// grip against new tyres: 0 at the start, negative when worn, positive after a stop
export function grip(e, L, total) { const p = laps(e, L); return e.stopAt == null ? -Math.min(WORN, WEAR * p) : FRESH * (1 - .8 * clamp((p - e.stopAt) / Math.max(1, total - e.stopAt))); }
// what the driver reads, in percent
export const left = g => Math.round(g <= 0 ? 100 + g / WORN * 90 : 55 + g / FRESH * 45);
// the ring inside the track map: how much tyre is left, from green through yellow to red
export const level = t => t > 70 ? 'ok' : t > 35 ? 'mid' : 'low';
export const RING = '<circle class="bed" r="10"/><circle class="life" r="10" pathLength="100" transform="rotate(-90)"/>';
export function show(g, t) { g.style.display = t ? '' : 'none'; g.dataset.s = level(t); g.lastChild.style.strokeDasharray = `${t} 100`; }
// the roomiest place inside the outline, so the ring never touches the line or a car on it: [x, y, distance to the line]
export function spot(P) {
  const n = P.length; let best = [120, 70, 0]; for (let y = 4; y < 140; y += 2) for (let x = 4; x < 240; x += 2) { let d = 1e9, inside = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = P[j], b = P[i], vx = b[0] - a[0], vy = b[1] - a[1], t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)); d = Math.min(d, Math.hypot(a[0] + vx * t - x, a[1] + vy * t - y)); if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; } if (inside && d > best[2]) best = [x, y, d]; }
  return best;
}
// size: how big the ring wants to be; it shrinks where the map is narrow
export function place(g, P, size) { const [x, y, d] = spot(P), k = Math.min(size, (d - 9) / 11.8); g.setAttribute('transform', `translate(${x} ${y}) scale(${Math.max(.45, k).toFixed(2)})`); }
// how much corner speed a computer driver finds in that grip
export const pace = g => 1 + (g < 0 ? .62 : .45) * g;
