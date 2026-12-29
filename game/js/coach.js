// The first race's short tip on the grid: what the ring in the track map means. The look is the opening tour's.
const KEY = 'hgp-tyre-tip', $ = id => document.getElementById(id), read = () => { try { return localStorage.getItem(KEY); } catch { return '1'; } };
export class Coach {
  // G: ready() a race with tyre wear, live() in a room, touch(), film(), laps()
  constructor(G) { this.G = G; this.on = false; this.asked = false; addEventListener('click', e => { if (e.target.closest?.('#htour,#htour2')) try { localStorage.removeItem(KEY); } catch { } }, true); }
  // called when the cars stand on the grid
  grid() { this.close(); this.asked = !read() && this.G.ready(); }
  // called every step before the lights, with their clock. True: the lights wait
  wait(t) {
    const live = this.G.live(); if (this.asked && (!live || t > -30)) { this.asked = false; if (!live || t < -2.5) this.open(live); }
    if (this.on && live && t > 1) this.close(); return this.on && !live;
  }
  open(live) {
    let d = this.d; if (!d) { d = this.d = document.createElement('dialog'); d.id = 'dtyre'; d.setAttribute('aria-labelledby', 'dtyret'); d.innerHTML = '<i class="spot"></i><div class="tcard"><h2 id="dtyret">Tyre health</h2><p></p><div><button type="button" class="tnext" data-sfx="next"></button></div></div>'; document.body.append(d); d.addEventListener('keydown', e => { if (e.code !== 'Tab') e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); this.close(); } }); d.querySelector('button').onclick = () => this.close(); d.onclose = () => { this.on = false; removeEventListener('resize', this.put); $('view')?.focus?.(); }; }
    const two = this.G.laps() < 3; d.querySelector('p').textContent = `This ring empties as your tyres wear, and the car grips less. A pit stop gives new tyres and full nitro. ${two ? 'You can stop after lap 1.' : 'Stop after lap 1, or the crew brings you in after lap 2.'}`; d.querySelector('button').textContent = live ? 'Got it' : 'Start';
    this.on = true; this.at = performance.now(); this.hold = true; try { localStorage.setItem(KEY, '1'); } catch { } d.showModal(); this.put(); addEventListener('resize', this.put); requestAnimationFrame(this.put); d.querySelector('button').focus({ preventScroll: true });
  }
  // the light on the ring, the card beside it
  put = () => {
    if (!this.on) return; const g = [...document.querySelectorAll('#mini .tyre, .deck .tyre')].find(e => e.getClientRects().length && e.style.display !== 'none' && e.getBoundingClientRect().width), spot = this.d.querySelector('.spot'), card = this.d.querySelector('.tcard'), W = innerWidth, H = innerHeight, w = card.offsetWidth, h = card.offsetHeight, m = 14; let x = (W - w) / 2, y = (H - h) / 2; spot.classList.toggle('none', !g);
    if (g) { const r = g.getBoundingClientRect(), p = 9, up = r.top > H / 2; Object.assign(spot.style, { left: r.left - p + 'px', top: r.top - p + 'px', width: r.width + p * 2 + 'px', height: r.height + p * 2 + 'px', borderRadius: '50%' }); x = Math.min(W - w - m, Math.max(m, r.left + r.width / 2 - w / 2)); y = up ? r.top - h - p - m : r.bottom + p + m; if (y < m || y + h > H - m) { y = Math.min(H - h - m, Math.max(m, r.top + r.height / 2 - h / 2)); x = r.left > W / 2 ? r.left - w - p - m : r.right + p + m; } } card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  };
  // a gamepad, a phone controller or a pedal closes it too, with a fresh press
  feel(press) { if (!this.on) return; if (!press) this.hold = false; else if (!this.hold && performance.now() - this.at > 1200) this.close(); }
  close() { this.asked = false; if (this.on) { this.on = false; this.d.close(); } }
}
