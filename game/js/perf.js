// Keeps the race smooth: measures how long pictures really take, and trades sharpness and reflections for time before the eye notices.
// It climbs again when there is time to spare, remembers what suited this machine, and leaves slow screens (30 a second) alone.
const LV = [[1, 0], [.9, 0], [.8, 0], [.8, 1], [.7, 1], [.7, 2], [.6, 2], [.6, 3], [.5, 3], [.42, 3]], KEY = 'hgp-perf';
export const easeOf = l => LV[l][1], LEVELS = LV.length;
// what each step gives up, in order: lake mirror and half-rate car reflections, then car mirrors, then contact shading
export function ease(q, k) {
  const o = { ...q }; if (k > 0) Object.assign(o, { rl: 0, cf: Math.max(2, q.cf), rc: Math.min(q.rc, .25), fx: Math.min(q.fx, 1), sh: Math.min(q.sh, 8), aoN: Math.min(q.aoN, 8) });
  if (k > 1) Object.assign(o, { cube: 0, mir: 0, fx: 0, rc: Math.min(q.rc, .2), det: Math.min(q.det, 260), sh: Math.min(q.sh, 5), grass: Math.min(q.grass, 30) }); if (k > 2) Object.assign(o, { ao: 0, rc: 0, det: Math.min(q.det, 200), grass: 0, blur: 0 }); return o;
}
export class Perf {
  constructor(gl, apply) { this.gl = gl; this.apply = apply; this.lv = 0; this.ema = 16.7; this.hold = 1500; this.good = 0; this.wait = 4000; this.tick = 16.7; this.gpu = 0; this.n = 0; this.hitch = 0; this.log = []; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.box = null; this.cap = -1; }
  // start where this machine settled last time with the same settings
  begin(name, start) { this.name = name + '|' + Math.round(innerWidth * (devicePixelRatio || 1) / 300); let l = start; try { const m = JSON.parse(localStorage.getItem(KEY) || '{}')[this.name]; if (m >= 0 && m < LV.length) l = m; } catch { } this.set(l, true); this.hold = 1500; }
  set(l, quiet) { l = Math.max(0, Math.min(LV.length - 1, l)); if (l === this.lv && !quiet) return; this.lv = l; this.apply(LV[l][0], LV[l][1]); this.hold = 900; this.good = 0; if (!quiet) { this.n0 = this.n; try { const m = JSON.parse(localStorage.getItem(KEY) || '{}'); m[this.name] = l; localStorage.setItem(KEY, JSON.stringify(m)); } catch { } } }
  rest(ms = 1200) { this.hold = Math.max(this.hold, ms); }     // loading, a new scene: these pictures say nothing about the race
  // real work of the graphics chip, where the browser tells it (Chrome and Edge)
  q0() { if (!this.ext || this.Q || this.n % 12) return; const g = this.gl; this.Q = g.createQuery(); g.beginQuery(this.ext.TIME_ELAPSED_EXT, this.Q); this.open = true; }
  q1() { const g = this.gl; if (this.open) { g.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false; return; } if (!this.Q || !g.getQueryParameter(this.Q, g.QUERY_RESULT_AVAILABLE)) return; if (!g.getParameter(this.ext.GPU_DISJOINT_EXT)) { const v = g.getQueryParameter(this.Q, g.QUERY_RESULT) / 1e6; if (v > 0 && v < 500) this.gpu = this.gpu ? this.gpu * .7 + v * .3 : v; } g.deleteQuery(this.Q); this.Q = null; }
  frame(ms) {
    this.n++; this.log.push(ms); if (this.log.length > 240) this.log.shift(); if (ms > 50) this.hitch++;
    this.long = ms < 70 ? 0 : (this.long || 0) + 1; const fine = Math.min(ms, 60);   // one long picture is a hiccup, four in a row are a slow machine
    if (!this.long || this.long > 3) this.ema += (fine - this.ema) * .05; this.hold -= ms; if (this.hold > 0) return;
    // the screen's own rhythm: 120, 60 or 30 a second
    if (this.trial) { const [from, was] = this.trial; this.trial = null; if (this.ema > was * .955 && Math.abs(was - 33.3) < 2.2) { this.cap = this.n; this.capMs = this.ema; this.set(from); this.ema = this.capMs; return; } }   // two steps down changed nothing: the screen itself runs at 30
    const slow = 19.4, capped = this.cap >= 0 && this.n - this.cap < 1800 && this.ema < this.capMs * 1.08;
    if (this.ema > slow && !capped) { if (this.lv < LV.length - 1) { const was = this.ema, from = this.lv, step = this.ema > 40 ? 3 : this.ema > 27 ? 2 : 1; if (this.up && this.n - this.up < 900) this.wait = Math.min(180000, this.wait * 2.5); this.set(this.lv + step); if (Math.abs(was - 33.3) < 2.2 && step === 2) this.trial = [from, was]; } return; }
    if (this.lv > 0 && (this.ema < 17.6 || capped)) { this.good += ms; const px = (LV[this.lv - 1][0] / LV[this.lv][0]) ** 2 * (LV[this.lv - 1][1] < LV[this.lv][1] ? 1.25 : 1), room = this.gpu ? this.gpu * px < (capped ? 24 : 12.5) : this.good > this.wait; if (room && this.good > (this.gpu ? 1500 : this.wait)) { this.up = this.n; this.set(this.lv - 1); } } else this.good = 0;
  }
  // ?fps in the address shows this line
  show(R, post, name) { const b = this.box ||= (() => { const e = document.createElement('div'); e.id = 'fpsbox'; e.style.cssText = 'position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:99;padding:3px 9px;background:rgba(0,0,0,.72);color:#fff;font:600 12px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;white-space:nowrap'; document.body.append(e); return e; })(); if (this.n % 20 || !this.log.length) return; const L = this.log.slice(-120), a = L.reduce((x, y) => x + y, 0) / L.length; b.textContent = `${Math.round(1000 / a)} fps  slowest ${Math.round(Math.max(...L))} ms  ${this.gpu ? 'gpu ' + this.gpu.toFixed(1) + ' ms  ' : ''}${post.w}x${post.h}  ${name} step ${this.lv}  ${R.info.render.calls} draws ${(R.info.render.triangles / 1e6).toFixed(2)}M  hitches ${this.hitch}`; }
}
