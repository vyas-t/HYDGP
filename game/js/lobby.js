// The lobby around the game: the top bar, joining rooms, and connecting a phone.
import { LIVE, WHY, tab, keep } from './net.js';
import { Pad } from './pad.js';
import { play } from './sfx.js';
import { fast, slow, track } from './deck.js';
import qrcode from '../vendor/qrcode.js';
const $ = id => document.getElementById(id);

export class Lobby {
  constructor(G) {
    this.G = G; const C = document.body.classList; C.toggle('live', LIVE); this.asked = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '').slice(0, 6);
    this.pad = new Pad({ change: () => this.phone(), once: n => this.once(n), nav: n => this.nav(n), lost: w => { this.toast(w === 'away' ? 'Phone lost. Waiting for it to come back' : 'Phone disconnected', 5); play('leave'); if (!G.net.active && ['race', 'grid'].includes(G.race.phase)) G.pause(true); }, found: back => { play('link'); this.toast(back ? 'Phone is back' : 'Phone connected. Drive!'); if (!back) setTimeout(() => { if ($('dphone').open && this.pad.linked) this.close($('dphone')); }, 1500); } });
    if (!LIVE) this.pad.close(); this.phone();
    for (const [b, d] of [['nonline', 'donline'], ['nphone', 'dphone']]) $(b).onclick = () => this.show(d);
    document.querySelectorAll('dialog').forEach(d => { d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) this.close(d); }); d.addEventListener('cancel', () => play('back')); d.addEventListener('close', () => { if (d.id === 'dphone' && this.pad.state !== 'linked' && this.pad.state !== 'lost') { this.pad.close(); this.phone(); } }); });
    $('pnew').onclick = () => this.pad.fresh(); $('pcut').onclick = () => { this.pad.close(); this.phone(); this.toast('Phone disconnected'); this.pad.fresh(); };
    const name = $('pname'); name.value = keep('kbp-name') || ''; name.oninput = () => keep('kbp-name', name.value.trim().slice(0, 14)); const code = $('pcode'); code.oninput = () => { const v = code.value.replace(/\D/g, '').slice(0, 6); code.value = v.length > 3 ? v.slice(0, 3) + ' ' + v.slice(3) : v; };
    $('fjoin').onsubmit = e => { e.preventDefault(); const c = code.value.replace(/\D/g, ''); if (c.length !== 6) { this.err('A room number has six digits.'); return; } this.enter(() => G.net.join(c, this.name)); }; $('bmake').onclick = () => this.enter(() => G.net.create(this.name)); setInterval(() => this.clock(), 500);
  }
  get name() { return $('pname').value.trim() || 'Driver'; }
  err(m) { $('oerr').textContent = m; if (m) play('err'); }
  async enter(f) { if (this.wait) return; this.wait = true; this.err(''); $('donline').classList.add('busy'); try { await f(); play('join'); this.close($('donline')); history.replaceState(null, '', location.pathname); } catch (e) { this.err(WHY[e.message] || WHY.offline); } this.wait = false; $('donline').classList.remove('busy'); }
  show(id) { const d = $(id); if (d.open) return; d.showModal(); if (id === 'donline') { this.err(''); if (LIVE) (this.asked ? $('pname') : $('pcode')).focus(); } if (id === 'dphone' && LIVE) { if (['off', 'error', 'expired'].includes(this.pad.state)) this.pad.fresh(); this.phone(); } }
  close(d) { if (!d.open) return; d.close(); if (this.pad?.linked) document.activeElement?.blur?.(); } closeAll() { document.querySelectorAll('dialog[open]').forEach(d => d.close()); }
  toast(m, s = 3.5) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), s * 1000); }

  // ---------------------------------------------------------------- phone panel
  phone() {
    const p = this.pad; if (!p) return; const on = p.state === 'linked', known = on || p.state === 'lost'; document.body.classList.toggle('padon', on); document.body.classList.toggle('padlost', p.state === 'lost'); $('nphonet').textContent = on ? 'Phone connected' : p.state === 'lost' ? 'Phone lost' : 'Phone controller'; $('pwait').hidden = known; $('plinked').hidden = !known;
    if (known) { $('pstat').textContent = on ? 'Your phone is the controller now.' : 'The phone went quiet. Wake it up and it comes back by itself.'; $('pvia').textContent = on ? (p.direct ? 'Direct line to the phone.' : 'Connected through the server. Being on the same Wi-Fi is quicker.') : ''; return; }
    const show = p.state === 'waiting'; if (show && this.qrFor !== p.code) { this.qrFor = p.code; const q = qrcode(0, 'M'); q.addData(p.url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; $('qr').innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path fill="#0b0e14" d="${d}"/></svg>`; $('pcodebig').replaceChildren(...[...p.code].map(c => { const e = document.createElement('i'); e.textContent = c; return e; })); }
    if (!show) { this.qrFor = ''; $('qr').replaceChildren(); $('pcodebig').replaceChildren(); } $('purl').textContent = p.url.replace(/^https?:\/\//, '').replace(/#.*/, ''); $('pwait').classList.toggle('none', !show); this.clock();
  }
  clock() { const p = this.pad; if (!$('dphone').open) return; const s = p.state; $('ptime').textContent = s === 'waiting' ? (() => { const t = Math.max(0, Math.round((p.until - Date.now()) / 1000)); return `Works once, for ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} more.`; })() : s === 'making' ? 'Making a new code…' : s === 'expired' ? 'That code ran out. Make a new one.' : s === 'error' ? WHY[p.why] || WHY.offline : ''; }
  // the phone's buttons, during a race
  once(n) { const G = this.G, ph = G.race.phase; if (ph === 'film') { G.skip(); return; } const play1 = ph === 'race' || ph === 'grid' || ph === 'finish'; if (!play1 || document.body.classList.contains('result')) { if (n === 'pause') this.nav('back'); return; } if (n === 'pause') { G.pause(!G.isPaused()); play('tap'); return; } if (G.isPaused()) return; if (n === 'up' || n === 'down' || n === 'aero') G.edge[n] = 1; else if (n === 'view') G.setCam(); else if (n === 'horn') G.horn(); else if (n === 'reset') G.rescue(); }
  // ... and in the menus: arrows move between buttons, OK presses, Back goes back
  nav(b) {
    if (/^say\d\d?$/.test(b)) { this.G.say?.(+b.slice(3)); return; }
    if (this.G.watch?.nav(b)) return;
    if (b === 'pit' || b === 'skip') { this.G.pit?.(b === 'pit'); return; }
    const C = document.body.classList, d = document.querySelector('dialog[open]'); if (this.G.race.phase === 'film' && !C.contains('result')) { if (b === 'ok' || b === 'back') this.G.skip(); return; }
    const root = d || (C.contains('pause') ? $('pause') : C.contains('result') ? $('result') : document.body), L = [...root.querySelectorAll('button,a[href],input,summary')].filter(e => { if (e.disabled || !d && e.closest('dialog,#hud,#film')) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.checkVisibility?.({ visibilityProperty: true }) !== false; }); if (!L.length) return; const f = L.includes(document.activeElement) ? document.activeElement : null;
    if (b === 'back') { play('back'); if (d) this.close(d); else if (C.contains('pause')) this.G.pause(false); else if (C.contains('result')) $('back').click(); else if (!C.contains('inroom') && document.body.dataset.view === 'car') $('mback').click(); else if (!C.contains('inroom') && document.body.dataset.view === 'map') $('mhome').click(); return; } if (b === 'ok') { if (!f) this.aim(L.find(e => e.classList.contains('big')) || L[0]); else if (f.type !== 'range') f.click(); return; } if (!f) { this.aim(L.find(e => e.classList.contains('big')) || L[0]); return; }
    if (f.type === 'range' && (b === 'left' || b === 'right')) { b === 'left' ? f.stepDown() : f.stepUp(); f.dispatchEvent(new Event('input', { bubbles: true })); play('pick'); return; } const a = f.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, bd = 1e9; for (const e of L) { if (e === f) continue; const r = e.getBoundingClientRect(), dx = (r.left + r.right) / 2 - ax, dy = (r.top + r.bottom) / 2 - ay, ox = Math.max(0, r.left - a.right, a.left - r.right), oy = Math.max(0, r.top - a.bottom, a.top - r.bottom); let m, c; if (b === 'left' || b === 'right') { m = b === 'left' ? -dx : dx; c = oy; } else { m = b === 'up' ? -dy : dy; c = ox; } if (m < 4) continue; const s = m + c * 3; if (s < bd) { bd = s; best = e; } } if (best) this.aim(best);
  }
  aim(e) { e.focus({ preventScroll: false }); document.body.classList.add('padnav'); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); play('over'); clearTimeout(this.nv); this.nv = setTimeout(() => document.body.classList.remove('padnav'), 8000); }
  frame() { const p = this.pad; if (!p.linked) return; const G = this.G, c = G.car, ph = G.race.phase, res = document.body.classList.contains('result'); const see = !G.isPaused() && G.watch?.hint; if (see) { p.tell({ m: 'menu', ...see }); return; } if (ph === 'menu' || res || G.isPaused() || !c) { p.tell({ m: G.isPaused() && ph !== 'menu' ? 'pause' : 'menu' }); return; } if (ph === 'film') { p.tell({ m: 'film' }); return; } p.tell({ m: 'drive', ...fast(G.feed), pit: Math.ceil((G.asking?.() || 0) * 10) / 10, pn: G.opt.laps > 2 ? 1 : 0 }); p.tell(() => ({ m: 'tower', ...slow(G.feed) }), 'tower', 500, 1100); if (G.feed.mapPts) p.tell(() => ({ m: 'map', ...track(G.feed) }), 'map', 4000, 9000); }

  // when the page opens: back to the room this tab was in, or into the room the link names
  open() { if (!LIVE) return; const back = tab('kbp-room'); if (back && (!this.asked || back.code === this.asked)) { this.toast('Going back to your room…'); this.enter(() => this.G.net.join(back.code, this.name)).then(() => { if (!this.G.net.inRoom) { tab('kbp-room', null); this.toast('That room has closed.'); } }); return; } if (this.asked) { const a = this.asked; $('pcode').value = a.slice(0, 3) + ' ' + a.slice(3); this.show('donline'); } }
}
