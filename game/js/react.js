// Quick reactions: a fixed list of lines to send to the others in an online race. Nobody can type here, and only the line's place in the list travels.
// Add new lines at the END. The server (site/live/worker.js) passes on numbers from 0 to 31 and allows one line every four seconds.
import { play } from './sfx.js';
export const SAYS = ['Side ivvu mama!', 'Nuvvu slow, nenu flow!', 'Horn kottina vinava?', 'Sorry anna, chudaledu!', 'Interval tarvata chuddam!', 'Climax inka undi!', 'Oka biryani bet?', 'Super driving, anna!'];
export const REST = 4500, line = i => Number.isInteger(i) && i >= 0 && i < SAYS.length ? SAYS[i] : '';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; if (t === 'button') { e.type = 'button'; e.dataset.sfx = ''; } return e; };

// the list of lines, for the race screen, the phone and the phone controller. on: send(i)
// Tap the button and then a line, or press the button, slide to a line and let go: one move for a thumb.
export class Says {
  constructor(root, btn, on, keys) {
    this.on = on; this.btn = btn; this.box = el('div', 'says'); this.box.setAttribute('role', 'group'); this.box.setAttribute('aria-label', 'Quick reactions'); this.box.append(...SAYS.map((s, i) => { const b = el('button', '', s); b.dataset.say = i; if (keys) b.prepend(el('i', '', i + 1)); return b; })); root.append(this.box); let id = null, slid = false;
    const at = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-say]'), mark = b => this.box.querySelectorAll('.on').forEach(x => x !== b && x.classList.remove('on'));
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (this.up) { this.hide(); return; } if (!this.ready) return; this.show(); id = e.pointerId; slid = false; btn.setPointerCapture?.(id); });
    btn.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const b = this.box.contains(at(e)) ? at(e) : null; mark(b); if (b) { slid = true; b.classList.add('on'); } }); for (const t of ['pointerup', 'pointercancel']) btn.addEventListener(t, e => { if (e.pointerId !== id) return; id = null; const b = t === 'pointerup' && slid && at(e); mark(null); if (b && this.box.contains(b)) this.pick(+b.dataset.say); });
    btn.addEventListener('click', e => { if (e.detail === 0) this.up ? this.hide() : this.show(); });   // Enter or Space on the button
    this.box.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest('[data-say]'); if (b) this.pick(+b.dataset.say); }); this.box.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b && e.detail === 0) this.pick(+b.dataset.say); });
  }
  get ready() { return performance.now() - (this.last ?? -1e9) >= REST; } get up() { return this.box.classList.contains('open'); }
  show() { if (!this.ready) return; this.box.classList.add('open'); this.btn.setAttribute('aria-expanded', true); clearTimeout(this.t); this.t = setTimeout(() => this.hide(), 5000); }
  hide() { clearTimeout(this.t); this.box.classList.remove('open'); this.btn.setAttribute('aria-expanded', false); }
  pick(i) { this.hide(); if (!this.ready || !line(i)) return; if (this.on(i) === false) return; this.rest(); }
  rest() { this.last = performance.now(); this.btn.classList.add('resting'); clearTimeout(this.rt); this.rt = setTimeout(() => this.btn.classList.remove('resting'), REST); }
}

// the game's side: when a line may be sent, and the small notes that show what others say
export class React {
  // G: opt, net, race, deck(), paused()
  constructor(G) {
    this.G = G; this.box = $('heard'); this.want = false; this.says = new Says($('hud'), $('bsay'), i => this.send(i), true);
    addEventListener('keydown', e => { if (!this.want || e.repeat || e.ctrlKey || e.metaKey || e.altKey || G.paused() || e.target.closest?.('input,select,textarea,dialog')) return; if (e.code === 'KeyT') { e.preventDefault(); this.says.up ? this.says.hide() : this.says.show(); return; } if (!this.says.up) return; const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (n && +n[1] <= SAYS.length) { e.preventDefault(); e.stopImmediatePropagation(); this.says.pick(+n[1] - 1); } else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.says.hide(); } }, true);   // before the camera keys, which also use the numbers
  }
  // only with somebody there to read it, and not after it was turned off
  get can() { const { net, race, opt } = this.G, r = net.room; return opt.react !== false && !!net.active && !net.run?.done && ['grid', 'race', 'finish'].includes(race.phase) && r.view.players.filter(p => p.on && p.racing).length > 1; }
  frame() { const c = this.can; if (c !== this.want) { this.want = c; document.body.classList.toggle('cansay', c); this.G.deck()?.flag('cansay', c); if (!c) { this.says.hide(); this.G.deck()?.says?.hide(); } if (!this.G.net.active) this.box.replaceChildren(); } }
  send(i) { if (!this.can || !line(i) || performance.now() - (this.last ?? -1e9) < REST) return false; if (!this.G.net.room.send({ t: 'say', i })) return false; this.last = performance.now(); this.says.rest(); this.G.deck()?.says?.rest(); this.note('You', i, '#ffffff'); return true; }
  // from: a player's number in the room
  hear(m) { const { net, race, opt } = this.G; if (opt.react === false || !net.active || !line(m.i)) return; const p = net.room.view.players.find(q => q.id === m.id), e = race.list.find(x => x.k === 'p' + m.id); if (!p || e?.me) return; play('pick'); this.note(p.name, m.i, e?.def.a || '#ffffff'); }
  note(who, i, c) { const n = el('p'); n.style.setProperty('--a', c); n.append(el('b', '', who), el('span', '', SAYS[i])); while (this.box.children.length > 1) this.box.firstChild.remove(); this.box.append(n); setTimeout(() => n.classList.add('out'), 3600); setTimeout(() => n.remove(), 4000); }
  mute() { this.box.replaceChildren(); this.frame(); }
}
