// Championship: one race on each of the five circuits, points for the first ten, one champion.
// Alone it lives in this browser and survives a reload. In a room the server keeps the score (site/live/worker.js), and this file only shows it.
import { MAPS } from './maps.js';
import { CARS } from './livery.js';
import { play } from './sfx.js';
import { rng, fmtTime } from './util.js';

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], N = MAPS.length, KEY = 'hgp-champ';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const got = p => p > 0 ? POINTS[p - 1] || 0 : 0, sum = r => r.reduce((a, p) => a + got(p), 0), carName = i => `${CARS[i].tname} ${CARS[i].n}`, wins = (r, k = 1) => r.filter(p => p === k).length;
// res holds a finishing place per round. 0: not there, below 0: retired. Equal points: more wins first, then more second places, and so on
export function table(E) { return E.map(e => ({ ...e, pts: sum(e.res) })).sort((a, b) => { if (a.pts !== b.pts) return b.pts - a.pts; for (let k = 1; k <= CARS.length; k++) { const d = wins(b.res, k) - wins(a.res, k); if (d) return d; } return a.car - b.car; }); }

// ---------------------------------------------------------------- the page parts, added here so that index.html stays as it is
$('nonline').insertAdjacentHTML('afterend', '<button id="nchamp" type="button" title="Championship" data-sfx="next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V3.500M5 4.500h14.500v9.500H5M5 9.250h14.500M9.800 4.500v9.500M14.700 4.500v9.500"/><path d="M5 4.500h4.800v4.750H5zM14.700 4.500h4.800v4.750h-4.800zM9.800 9.250h4.900V14H9.800z" style="fill:currentColor;stroke:none"/></svg><span>Championship</span><i></i></button>');
$('donline').insertAdjacentHTML('beforebegin', `<dialog id="dchamp" class="glass" aria-labelledby="dct"><button class="x" type="button" data-close data-sfx="back" aria-label="Close">×</button><h2 id="dct">Championship</h2><p id="dcs"></p><ol id="dcr" class="crounds"></ol>
  <div id="dcnew"><div class="row"><span>Laps per race</span><div class="seg" id="dcl">${[2, 3, 5, 10].map(n => `<button type="button" data-v="${n}">${n}</button>`).join('')}</div></div><div class="row"><span>Rivals</span><div class="seg" id="dcd">${['Sleepy', 'Normal', 'Mass'].map((n, i) => `<button type="button" data-v="${i}">${n}</button>`).join('')}</div></div>
  <div class="row"><span>Your car</span><div class="ccar"><button id="dcp" class="arrow" type="button" aria-label="Previous car">‹</button><b id="dcc"></b><button id="dcn" class="arrow" type="button" aria-label="Next car">›</button></div></div></div>
  <ol id="dct2" class="ctable"></ol><div class="cacts"><button id="dcgo" class="big" type="button" data-sfx="go"></button><button id="dcx" class="plain" type="button" data-sfx="tap">Start over</button></div></dialog>`);
$('rlist').insertAdjacentHTML('beforebegin', '<div id="rtabs2" class="seg" role="group" aria-label="Show" hidden><button type="button" data-rt="table">Championship</button><button type="button" data-rt="race">This race</button></div>');
$('rlist').insertAdjacentHTML('afterend', '<ol id="rtable" hidden></ol>');

export const champ = {
  on: false,          // a championship race of your own is loaded, running or just finished
  S: null, view: null, last: null, crowning: false, final: false,
  mount(G) {
    this.G = G; this.S = this.read(); const o = G.opt; this.pick = { laps: 3, diff: 1, car: null }; $('nchamp').onclick = () => { this.pick.car = null; this.draw(); G.show('dchamp'); };
    $('dcl').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { this.pick.laps = +b.dataset.v; this.draw(); } }; $('dcd').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { this.pick.diff = +b.dataset.v; this.draw(); } };
    const turn = d => { this.pick.car = ((this.pick.car ?? o.car) + d + CARS.length) % CARS.length; this.draw(); }; $('dcp').onclick = () => turn(-1); $('dcn').onclick = () => turn(1);
    $('dcgo').onclick = () => this.run(); $('dcx').onclick = () => { if (!this.sure) { this.sure = true; $('dcx').textContent = 'Tap again to erase it'; clearTimeout(this.st); this.st = setTimeout(() => { this.sure = false; $('dcx').textContent = 'Start over'; }, 4000); return; } this.sure = false; this.S = null; this.write(); this.draw(); };
    $('rtabs2').onclick = e => { const b = e.target.closest('[data-rt]'); if (b) this.tab(b.dataset.rt); }; this.badge();
  },
  // ---------------------------------------------------------------- your own championship
  read() { try { const s = JSON.parse(localStorage.getItem(KEY)); const good = s && s.v === 1 && Array.isArray(s.res) && s.res.length <= N && s.res.every(r => Array.isArray(r) && r.length === CARS.length && new Set(r).size === r.length && r.every(i => Number.isInteger(i) && CARS[i])) && CARS[s.car] && [2, 3, 5, 10].includes(s.laps) && [0, 1, 2].includes(s.diff) && Number.isInteger(s.seed); return good ? s : null; } catch { return null; } },
  write() { try { this.S ? localStorage.setItem(KEY, JSON.stringify(this.S)) : localStorage.removeItem(KEY); } catch { } this.badge(); },
  badge() { document.body.classList.toggle('champing', !!this.S && this.S.res.length > 0 && this.S.res.length < N); },
  get round() { return this.S ? this.S.res.length : 0; },
  mine() { const S = this.S; return table(CARS.map((c, i) => ({ car: i, res: S ? S.res.map(r => r.indexOf(i) + 1) : [], me: S?.car === i }))); },
  async run() {
    if (this.busy || this.G.busy()) return; if (this.S && this.round >= N) this.S = null; if (!this.S) { this.S = { v: 1, seed: Math.random() * 2 ** 31 | 0, laps: this.pick.laps, diff: this.pick.diff, car: this.pick.car ?? this.G.opt.car, res: [] }; this.write(); } this.G.close(); await this.go();
  },
  async go() { const S = this.S; this.busy = true; this.on = true; this.no = this.round; this.final = this.crowning = false; try { if (!await this.G.race(S, this.round)) this.leave(); } finally { this.busy = false; } },
  // the grid: every car has a form for the season and a good or bad day on top, so the order changes from race to race. How a rival drives does not change
  grid() { const S = this.S, day = rng(S.seed + this.raceNo * 7919 + 13), yr = rng(S.seed), team = Array.from({ length: CARS.length / 2 }, () => yr()), own = CARS.map(() => yr()); const f = CARS.map((c, i) => team[c.team] * .55 + own[i] * .45 + day() * .55); return CARS.map((_, i) => i).sort((a, b) => f[b] - f[a]); },
  get raceNo() { return this.no ?? this.round; },
  record(list) { if (!this.on || this.round !== this.no) return; this.S.res.push(list.map(e => e.def.idx)); this.write(); if (this.round >= N) this.tell(this.mine(), false); },
  // the others were watched to the end: their places are the real ones now, yours stays
  amend(list) { if (!this.on || this.S?.res.length !== this.no + 1) return; this.S.res[this.no] = list.map(e => e.def.idx); this.write(); },
  tell(T, room) { const pos = T.findIndex(e => e.me) + 1; if (pos) dispatchEvent(new CustomEvent('hydgp', { detail: { t: 'champ', pos, n: T.length, room } })); },
  leave() { if (!this.on) return; this.on = this.final = this.crowning = false; this.G.free(); },
  // ---------------------------------------------------------------- the panel
  draw() {
    const S = this.S, r = this.round, over = r >= N, fresh = !S || r === 0 && !S; $('dcnew').hidden = !!S; const T = S ? this.mine() : []; this.rounds($('dcr'), S ? S.res.map(x => x.indexOf(S.car) + 1) : [], over ? -1 : r); this.rows($('dct2'), T); $('dct2').hidden = !S || r === 0; $('dcx').hidden = !S || over;
    $('dcs').textContent = fresh ? `Five circuits, 13 rivals, one champion. The first ten score ${POINTS.slice(0, 3).join(', ')} and down to 1.` : over ? `${T[0].me ? 'You are the champion' : carName(T[0].car) + ' is the champion'}, with ${T[0].pts} points.` : `${S.laps} laps per race, in ${carName(S.car)}. ${r ? `You are P${T.findIndex(e => e.me) + 1} with ${T.find(e => e.me).pts} points.` : ''}`;
    $('dcgo').textContent = over ? 'New championship' : `Round ${r + 1}: ${MAPS[r].name}`; if (over) $('dcgo').onclick = () => { this.S = null; this.write(); this.draw(); }; else $('dcgo').onclick = () => this.run(); const p = this.pick; for (const [id, v] of [['dcl', p.laps], ['dcd', p.diff]]) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === v)); $('dcc').textContent = carName(p.car ?? this.G.opt.car);
  },
  rounds(box, res, now) { box.replaceChildren(...MAPS.map((m, i) => { const li = el('li', i === now ? 'now' : i < res.length ? 'past' : ''); li.innerHTML = `<svg viewBox="0 0 120 68" aria-hidden="true"><path d="${this.G.outline(m)}"/></svg>`; li.append(el('span', '', m.name), el('b', '', i < res.length ? res[i] > 0 ? 'P' + res[i] : '–' : i === now ? 'Next' : '')); return li; })); },
  rows(box, T, round) { box.replaceChildren(...T.map((e, i) => { const li = el('li', e.me ? 'me' : ''), n = el('span', '', e.name || carName(e.car)), p = el('em'), sw = el('i'), c = CARS[e.car]; sw.style.cssText = `--a:${c.a};--b:${c.b}`; if (e.away) n.append(el('small', '', ' away')); if (round !== undefined && got(e.res[round])) p.append(el('small', '', '+' + got(e.res[round]))); p.append(String(e.pts)); li.append(el('b', '', i + 1), sw, n, p); return li; })); },

  // ---------------------------------------------------------------- after a race
  score() {        // the championship this result belongs to, or null
    if (this.on) return { T: this.mine(), round: this.round, room: false }; const c = this.G.shared() && this.last; return c ? { T: this.shared(c), round: c.round, room: true } : null;
  },
  shared(c) { const v = this.G.roomView(), P = v?.players || [], id = this.G.roomId(); return table(c.E.map(([car, , res, name]) => { const p = P.find(q => q.car === car); return { car, res, name: p?.name || name, me: !!p && p.id === id, away: !!name && !p }; })); },
  tab(k) { $('rtabs2').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.rt === k)); $('rlist').hidden = k !== 'race'; $('rtable').hidden = k !== 'table'; },
  // called at the end of results(), when the normal screen is already filled in
  results() {
    const C = this.score(), head = $('rlist').parentElement.querySelector('h2'); $('rtabs2').hidden = !C || this.final; head.hidden = !!C && !this.final; head.textContent = 'Finishing order'; $('rlist').hidden = false; $('rtable').hidden = true; if (!C) { if (this.G.shared() && this.view) $('rmeta').textContent += '. Nobody finished, so this round is run again.'; return; }
    const { T, round, room } = C, i = T.findIndex(e => e.me), me = T[i], done = round >= N; this.rows($('rtable'), T, this.final ? undefined : round - 1); this.tab('table'); const stats = L => { $('rstats').innerHTML = ''; for (const [a, b] of L) { const d = el('div'); d.append(el('span', '', a), el('b', '', b)); $('rstats').append(d); } };
    if (this.final) {
      head.textContent = 'Final standings'; $('rhead').textContent = i === 0 ? 'You are the champion' : `P${i + 1} in the championship`; $('rmeta').textContent = i === 0 ? 'Five circuits, and Hyderabad is yours.' : `${T[0].name || carName(T[0].car)} takes the title.`; const R = me ? me.res.filter(p => p > 0) : [], gap = i === 0 ? T[0].pts - (T[1]?.pts || 0) : T[0].pts - (me?.pts || 0);
      if (me) stats([['Points', me.pts], [i === 0 ? 'Ahead of second' : 'Behind the champion', gap], ['Wins', wins(R)], ['Podiums', R.filter(p => p <= 3).length], ['Best finish', R.length ? 'P' + Math.min(...R) : '–'], ['Races finished', `${R.length} of ${N}`]]); $('again').textContent = room ? 'Back to the room' : 'New championship'; $('again').dataset.sfx = 'next';
    } else {
      $('rmeta').textContent = `Round ${round} of ${N}, ${$('rmeta').textContent}`; if (me) { const L = [...$('rstats').children].slice(0, 4); $('rstats').replaceChildren(...L); for (const [a, b] of [['Points from this race', '+' + got(me.res[round - 1])], ['Championship', `P${i + 1}, ${me.pts} points`]]) { const d = el('div'); d.append(el('span', '', a), el('b', '', b)); $('rstats').append(d); } }
      if (!room) [...$('rlist').children].forEach((li, k) => { li.lastElementChild.textContent = POINTS[k] ? '+' + POINTS[k] : ''; }); if (done) { $('again').textContent = 'Crown the champion'; $('again').dataset.sfx = 'go'; } else if (!room) { $('again').textContent = `Next: ${MAPS[round].name}`; $('again').dataset.sfx = 'go'; }
    }
    if (!room) $('back').textContent = 'Back to the garage';
  },
  // the big button on the result screen. Returns true if the championship took it
  again() {
    const C = this.score(); if (!C) return false; if (C.round >= N && !this.final) { this.crown(C.T); return true; } if (C.room) return false;
    if (this.final) { this.G.menu(); this.S = null; this.write(); this.pick.car = null; this.draw(); this.G.show('dchamp'); return true; } this.go(); return true;
  },
  crown(T) { this.crowning = true; this.crownT = T; this.G.crown(T.map(e => e.car), () => { this.crowning = false; this.final = true; }); },
  // titles in the films
  title(a, b) {
    if (this.crowning) { const T = this.crownT, nm = e => e.name || carName(e.car); if (a === 'Chequered flag') return ['Hyderabad champion', `${nm(T[0])}, ${T[0].pts} points`]; if (a === 'The podium') return ['The championship', T.slice(0, 3).map((e, i) => `${nm(e)} ${['first', 'second', 'third'][i]}`).join(', ')]; const m = /^P\d+(, and still.*)/.exec(a); if (m) return [`P${T.findIndex(e => e.me) + 1}${m[1]}`, b]; return [a, b]; }
    const no = this.on ? this.raceNo + 1 : this.view && !this.view.done ? this.view.round + 1 : 0; return no && b.startsWith('Hyderabad Grand Prix.') ? [a, b.replace('Hyderabad Grand Prix.', `Round ${no} of ${N}.`)] : [a, b];
  },

  // ---------------------------------------------------------------- in a room. v: what the server says, host: this browser is the host
  take(v) { this.view = v?.champ || null; },
  over(m) { this.last = m.champ || null; this.final = this.crowning = false; if (m.champ?.done) setTimeout(() => this.tell(this.shared(m.champ), true), 0); },
  get fixed() { return !!this.view && this.view.round > 0 && !this.view.done; },
  locks(k) { return this.fixed && ['laps', 'grid', 'diff'].includes(k); },
  // the part of the room panel above the race settings. Returns true if it also shows the circuits
  room(box, v, host, id) {
    const c = v.champ, row = el('div', 'row'); row.append(el('span', '', 'Format')); if (host) { const g = el('div', 'seg'); for (const [x, y] of [[0, 'Single race'], [1, 'Championship']]) { const b = el('button', '', this.drop && !x ? 'Tap to erase' : y); b.type = 'button'; b.dataset.champ = x; b.setAttribute('aria-pressed', !!c === !!x); g.append(b); } g.onclick = e => { const b = e.target.closest('[data-champ]'); if (!b) return; const want = b.dataset.champ === '1'; if (want === !!c) return; if (!want && this.fixed && !this.drop) { this.drop = true; b.textContent = 'Tap to erase'; setTimeout(() => { this.drop = false; b.textContent = 'Single race'; }, 4000); return; } this.drop = false; this.G.send({ t: 'champ', v: want }); }; row.append(g); } else row.append(el('b', '', c ? 'Championship' : 'Single race')); box.append(row); if (!c) return false;
    const T = this.shared(c), me = T.find(e => e.me), L = el('ol', 'crounds'); this.rounds(L, me ? Array.from({ length: c.round }, (_, i) => me.res[i] || 0) : Array(c.round).fill(0), c.done ? -1 : c.round); box.append(L); if (c.round) { const t = el('ol', 'ctable'); this.rows(t, T, c.round - 1); box.append(t); } return true;
  },
  button(v) { const c = v.champ; return !c ? 'Start the race' : c.done ? 'New championship' : `Start round ${c.round + 1}`; }
};
