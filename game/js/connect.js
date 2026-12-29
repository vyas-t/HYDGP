// The phone's side: join a screen by code or by scanning, then send steering, gas and brake sixty times a second.
import { Wire, tab, keep } from './net.js';
import { Direct, ONCE, packInput } from './link.js';
import { Deck, untrack } from './deck.js';
import { sideways } from './rotate.js';
import { play, wire as sounds, wake } from './sfx.js';
const $ = id => document.getElementById(id), B = document.body.classList, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const WHY = { none: 'No screen is showing that code. Check it, or make a new code on the screen.', expired: 'That code ran out. Make a new one on the screen.', taken: 'That code was already used by another phone. Make a new one on the screen.', slow: 'Too many tries. Wait a minute, then try again.', offline: 'Could not reach the game server. Check the phone’s internet, then try again.', lost: 'The connection was lost. Connect again with a new code.', unlinked: 'The screen disconnected this phone.', moved: 'This controller is open in another tab.', busy: 'That code is busy. Make a new one on the screen.', closed: 'The screen closed the connection.' };
const set = { steer: 'slide', size: 'medium', sens: 1, auto: 0, vib: 1, ...keep('kbp-ctl') }, C = new Array(8).fill(0); let link = null, rtc = null, code = '', token = '', n = 0, mode = 'menu', lock = null, lastSent = '', lastT = 0;
const press = n => { const i = ONCE.indexOf(n); C[i] = (C[i] + 1) & 15; play('pick'); send(true); };
const deck = new Deck($('deck'), { once: press, setup: () => { rest(); $('setup').hidden = false; }, feel: ms => buzz(ms), say: i => { if (!link?.send({ t: 'btn', b: 'say' + i })) return false; buzz(14); play('pick'); } }), S = deck.S; const seeTurn = sideways(() => !$('rig').hidden, v => { if (v) rest(); });
const save = () => keep('kbp-ctl', set), err = m => { $('err').textContent = m; if (m) play('err'); };
sounds();

// ---------------------------------------------------------------- connecting
const clean = v => v.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 6); $('code').oninput = e => { const v = clean(e.target.value); e.target.value = v.length > 3 ? v.slice(0, 3) + ' ' + v.slice(3) : v; if (v.length === 6) join(v); };
$('f').onsubmit = e => { e.preventDefault(); const v = clean($('code').value); if (v.length !== 6) { err('A code has six letters and numbers.'); return; } join(v); };
function join(c, t = '') {
  if (link && !link.dead && code === c) return; link?.close(); err(''); code = c; token = t; $('join').classList.add('busy'); $('bgo').textContent = 'Connecting…'; stopScan();
  rtc = new Direct(false, { sig: d => link.send({ t: 'rtc', d }), txt: s => { try { got(JSON.parse(s)); } catch { } }, state: () => { } }); const me = link = new Wire(`pad/${c}/ws`, { hello: () => ({ t: 'phone', token }), msg: m => { if (me !== link) return; if (m.t === 'you') { token = m.token; tab('kbp-phone', { code: c, token }); C.fill(0); enter(); note(m.linked ? '' : 'Waiting for the screen'); } else if (m.t === 'linked') { C.fill(0); note(''); } else if (m.t === 'lost') { rtc.stop(); note('Waiting for the screen'); } else if (m.t === 'rtc') { if (m.d && typeof m.d === 'object') rtc.sig(m.d); } else got(m); }, down: () => note('Reconnecting…'), up: () => { }, gone: w => { if (me !== link) return; rtc.stop(); tab('kbp-phone', null); leave(w === 'bye' ? '' : WHY[w] || WHY.closed); } }, 100e3);
}
function enter() { $('join').classList.remove('busy'); $('bgo').textContent = 'Connect'; if (!$('rig').hidden) return; $('join').hidden = true; $('rig').hidden = false; view('menu'); play('link'); buzz(60); awake(); if (set.steer === 'tilt') askTilt(); paint(); seeTurn(); }
function leave(why) { $('join').classList.remove('busy'); $('bgo').textContent = 'Connect'; $('rig').hidden = true; $('setup').hidden = true; $('join').hidden = false; seeTurn(); $('code').value = ''; lock?.release?.().catch(() => { }); lock = null; if (why) err(why); }
const note = m => { $('over').textContent = m; $('over').classList.toggle('show', !!m); };
async function awake() { try { if (!lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { } }
document.addEventListener('visibilitychange', () => { rest(); if (!document.hidden && !$('rig').hidden) awake(); });

// ---------------------------------------------------------------- scanning the square with the camera
let stream = null, scanning = false, jsq = null; $('bstop').onclick = () => { stopScan(); $('code').focus(); };
const found = t => /\/connect(?:\.html)?#([2-9A-HJ-NP-Z]{6})$/.exec(t || '')?.[1];
// the reader that comes with the site, for phones whose browser has none of its own (iPhones, for one)
const reader = () => jsq ||= new Promise((r, j) => { if (window.jsQR) return r(); const s = document.createElement('script'); s.src = './vendor/jsqr.js'; s.onload = r; s.onerror = () => { jsq = null; j(); }; document.head.append(s); });
const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
const look = (img, w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); w = canvas.width = Math.round(w * k); h = canvas.height = Math.round(h * k); ctx.drawImage(img, 0, 0, w, h); return window.jsQR?.(ctx.getImageData(0, 0, w, h).data, w, h)?.data || ''; };
const noCam = why => { stopScan(); err(why); $('bshot').hidden = false; };
$('bscan').onclick = async () => {
  if (scanning) return; err(''); if (!navigator.mediaDevices?.getUserMedia) { noCam('This browser cannot open the camera. Open the page in Safari or Chrome, take a photo of the code, or type it.'); return; }
  scanning = true; $('shint').textContent = 'Allow the camera to scan the code'; $('scan').hidden = false; let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }); } catch (e) { if (scanning) noCam(e?.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in the browser’s settings, take a photo of the code, or type it.' : e?.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again, or type the code.' : 'No camera was found. Type the code instead.'); return; }
  if (!scanning) { s.getTracks().forEach(t => t.stop()); return; } stream = s; const v = $('cam'); v.srcObject = s; await v.play().catch(() => { }); $('shint').textContent = 'Point the camera at the code on the big screen';
  let own = null; if ('BarcodeDetector' in window) try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) own = new BarcodeDetector({ formats: ['qr_code'] }); } catch { } if (!own) try { await reader(); } catch { noCam('The scanner did not load. Type the code instead.'); return; }
  while (scanning && stream === s) { let t = ''; if (v.videoWidth) try { t = own ? (await own.detect(v))[0]?.rawValue : look(v, v.videoWidth, v.videoHeight, 720); } catch { if (own) { own = null; await reader().catch(() => { }); } } const c = found(t); if (c && scanning) { buzz(60); play('link'); join(c); return; } if (t) $('shint').textContent = 'That is not a controller code. Use the one under Phone controller'; await new Promise(r => setTimeout(r, 90)); }
};
$('bshot').onclick = () => $('shot').click(); $('shot').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; err(''); try { await reader(); const u = URL.createObjectURL(f), i = new Image(); i.src = u; await i.decode(); let t = ''; for (const m of [900, 1600, 500]) if (t = look(i, i.naturalWidth, i.naturalHeight, m)) break; URL.revokeObjectURL(u); const c = found(t); if (c) join(c); else err('No controller code in that photo. Move closer and try again.'); } catch { err('That photo could not be read. Type the code instead.'); } };
function stopScan() { scanning = false; $('scan').hidden = true; stream?.getTracks().forEach(t => t.stop()); stream = null; $('cam').srcObject = null; }

// ---------------------------------------------------------------- what the screen tells us
const SAY = { menu: ['Connected', 'Choose on the big screen with these buttons, then start the race.'], pause: ['Paused', 'OK chooses on the big screen. Back returns to the race.'] };
function view(m) { if (m === mode && B.contains('set')) return; B.add('set'); mode = m; for (const k of ['menu', 'pause', 'film', 'drive']) B.toggle('v-' + k, m === k); const t = SAY[m]; if (t) { wText = ''; $('mtext').children[0].textContent = t[0]; $('mtext').children[1].textContent = t[1]; } if (m !== 'drive') rest(); send(true); }
function got(m) { if (m.t === 'buzz') { buzz(clamp(+m.ms || 0, 0, 400) * (.4 + .6 * clamp(+m.k || 0, 0, 1))); return; } if (m.t !== 'ui') return; if (m.m === 'tower') { if (Array.isArray(m.R) && Array.isArray(m.C)) deck.flag('cansay', m.S); deck.tower(m.R.slice(0, 6).filter(Array.isArray), m.C.slice(0, 20).map(Number)); return; } if (m.m === 'map') { const P = untrack(m); if (P.length > 8 && Array.isArray(m.c)) deck.circuit(String(m.n || '').slice(0, 24), P, m.c.slice(0, 24).map(Number)); return; } if (['menu', 'pause', 'film', 'drive'].includes(m.m)) view(m.m); if (m.m === 'menu') watching(m); if (m.m === 'drive') deck.show(m); $('pno').textContent = m.pn ? 'Next lap' : 'Skip'; pitCard(m.m === 'drive' ? clamp(+m.pit || 0, 0, 20) : 0); }
// after your finish the arrows change the car on the big screen
let wText = ''; function watching(m) { const k = typeof m.w === 'string' ? m.w.slice(0, 24) + (m.wr ? 1 : 0) : ''; if (k === wText) return; wText = k; const [a, b] = $('mtext').children; [a.textContent, b.textContent] = k ? ['Watching ' + m.w.slice(0, 24), `Arrows change the car, OK changes the camera, Back ${m.wr ? 'shows the results' : 'opens the pause screen'}.`] : SAY.menu; }
// the question before a pit stop, answered here or on the big screen
let pitOn = false, pitSaid = 0; function pitCard(k) { if (!k) pitSaid = 0; const on = k > 0 && !pitSaid; if (on !== pitOn) { pitOn = on; $('pitask').hidden = !on; $('pitask').classList.toggle('in', on); if (on) { buzz(40); play('join'); } } if (on) $('pbar').style.transform = `scaleX(${Math.min(1, k / 8.5).toFixed(3)})`; }
for (const [id, b] of [['pgo', 'pit'], ['pno', 'skip']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); if (!pitOn) return; link?.send({ t: 'btn', b }); pitSaid = 1; pitCard(1); buzz(20); play(b === 'pit' ? 'go' : 'tap'); });
function buzz(ms) { if (set.vib && ms > 4) try { navigator.vibrate?.(Math.round(ms)); } catch { } }

// ---------------------------------------------------------------- hands
function rest() { deck.rest(); }
$('bskip').addEventListener('pointerdown', () => { buzz(14); press('pause'); }); $('bskip').dataset.sfx = '';
document.querySelectorAll('[data-nav]').forEach(b => { b.dataset.sfx = ''; let rep = 0; b.addEventListener('pointerdown', () => { const go = () => { link?.send({ t: 'btn', b: b.dataset.nav }); }; go(); play(b.dataset.nav === 'ok' ? 'tap' : 'pick'); buzz(14); clearInterval(rep); if (!['ok', 'back'].includes(b.dataset.nav)) rep = setInterval(go, 260); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => clearInterval(rep)); });
addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('#setup,#join')) e.preventDefault(); }, { passive: false });
const center = () => deck.center();
async function askTilt() { const why = await deck.askTilt(); if (why && set.steer === 'tilt') { set.steer = 'slide'; paint(); note(why + ' Use the wheel.'); setTimeout(() => note(''), 2800); } }

// ---------------------------------------------------------------- sending: straight to the screen if possible, else through the server
function send(now) { if (!link?.ok) return; if (mode !== 'drive' && !now) return; const s = { ...S, thr: set.auto && !S.brk && mode === 'drive' ? 1 : S.thr }, key = [s.steer.toFixed(2), s.thr.toFixed(2), s.brk.toFixed(2), s.boost, s.back, C.join('')].join(), t = performance.now(), direct = rtc?.open; if (!now && !direct && (t - lastT < 31 || key === lastSent && t - lastT < 110)) return; lastT = t; lastSent = key; const b = packInput(++n, s, C); if (!direct || !rtc.send(b)) link.send(b); }
setInterval(send, 16);

// ---------------------------------------------------------------- setup
function paint() { deck.options({ size: set.size, steer: set.steer, sens: set.sens, auto: !!set.auto }); $('bcenter').hidden = set.steer !== 'tilt'; $('sens').value = set.sens; document.querySelectorAll('[data-steer]').forEach(b => b.setAttribute('aria-pressed', b.dataset.steer === set.steer)); document.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === set.size)); document.querySelectorAll('[data-auto]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.auto === set.auto)); document.querySelectorAll('[data-vib]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.vib === set.vib)); save(); }
$('bset').onclick = () => { rest(); $('setup').hidden = false; }; $('bdone').onclick = () => { $('setup').hidden = true; }; $('sens').oninput = e => { set.sens = +e.target.value; deck.options({ sens: set.sens }); save(); }; $('bcenter').onclick = center; $('bcut').onclick = () => { const l = link; link = null; l?.close({ t: 'unlink' }); rtc?.stop(); tab('kbp-phone', null); leave('Disconnected.'); }; $('bfull').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')))?.catch?.(() => { }); };
$('setup').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.steer) { set.steer = b.dataset.steer; if (set.steer === 'tilt') askTilt().then(center); } if (b.dataset.size) set.size = b.dataset.size; if (b.dataset.auto) set.auto = +b.dataset.auto; if (b.dataset.vib) { set.vib = +b.dataset.vib; buzz(50); } paint(); }); paint();
window.PADTEST = { S, set, deck, got, get mode() { return mode; }, get direct() { return !!rtc?.open; }, get link() { return link; } };
// a scanned code arrives in the address. A reload goes back to the same screen
{ const raw = location.hash.slice(1), h = raw === 'scan' ? '' : clean(raw), old = tab('kbp-phone'); if (h.length === 6) { history.replaceState(null, '', location.pathname); join(h); } else if (raw === 'scan') { history.replaceState(null, '', location.pathname); $('bscan').click(); } else if (old) join(old.code, old.token); } addEventListener('hashchange', () => { const h = clean(location.hash.slice(1)); if (h.length === 6) { history.replaceState(null, '', location.pathname); join(h); } });
