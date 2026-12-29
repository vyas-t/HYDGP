// Levels, titles, helmets and flags. Used by the game and by the server (site/club/worker.js), so both agree on what is unlocked.
export const levelAt = l => 60 * (l - 1) * l;                                       // XP needed to reach level l: 0, 120, 360, 720, 1200 ...
export const levelOf = xp => { let l = 1; while (l < 99 && xp >= levelAt(l + 1)) l++; return l; };

// how: what the player reads. ok(level, stats): stats are r races, w wins, p podiums, l laps, c circuits driven, ds best daily streak, dn dailies, fw wins against people, ch championships, z last places
const lv = n => ({ how: `Level ${n}`, ok: l => l >= n }), st = (how, ok) => ({ how, ok: (l, s) => ok(s) });
export const TITLES = [
  { id: 'll', name: 'Learner Licence', ...lv(1) },
  { id: 'sj', name: 'Signal Jumper', ...lv(2) },
  { id: 'sa', name: 'Share Auto Captain', ...lv(3) },
  { id: 'as', name: 'Ameerpet Speedster', ...lv(5) },
  { id: 'ff', name: 'Flyover Fighter', ...lv(7) },
  { id: 'or', name: 'Outer Ring Rocket', ...lv(9) },
  { id: 'me', name: 'Mass Entry Specialist', ...lv(12) },
  { id: 'kk', name: 'Kukatpally Comet', ...lv(15) },
  { id: 'dd', name: 'Dilsukhnagar Dynamite', ...lv(19) },
  { id: 'jj', name: 'Jubilee Hills Jet', ...lv(24) },
  { id: 'bb', name: 'Boss of the Bypass', ...lv(30) },
  { id: 'ib', name: 'Interval Bang', ...st('Win a race', s => s.w >= 1) },
  { id: 'bk', name: 'Blockbuster Hit', ...st('Win 10 races', s => s.w >= 10) },
  { id: 'hd', name: 'Hundred Days Function', ...st('Win 50 races', s => s.w >= 50) },
  { id: 'pr', name: 'Podium Regular', ...st('Reach 10 podiums', s => s.p >= 10) },
  { id: 'cd', name: 'City Darshan Guide', ...st('Drive all five circuits', s => s.c === 31) },
  { id: 'dc', name: 'Daily Chai, Daily Lap', ...st('Daily challenge 3 days in a row', s => s.ds >= 3) },
  { id: 'nh', name: 'No Weekly Off', ...st('Daily challenge 7 days in a row', s => s.ds >= 7) },
  { id: 'fc', name: 'Friendship Cancelled', ...st('Win a room race against people', s => s.fw >= 1) },
  { id: 'ch', name: 'Climax Hero', ...st('Win a championship', s => s.ch >= 1) },
  { id: 'lt', name: 'Light Teesko', ...st('Finish a race last', s => s.z >= 1) },
  { id: 'th', name: 'Tyre Shop Favourite', ...st('Drive 100 laps', s => s.l >= 100) }
];
// a: shell, b: lower shell, c: stripe. The same three colours paint the driver's helmet on the car
export const HELMETS = [
  { id: 'team', name: 'Team colours', ...lv(1) },
  { id: 'white', name: 'Plain White', a: '#e9ebec', b: '#c9ced1', c: '#f63d1c', ...lv(1) },
  { id: 'auto', name: 'Auto Yellow', a: '#f2b705', b: '#14150f', c: '#1c5a2c', ...lv(2) },
  { id: 'chai', name: 'Irani Chai', a: '#c98a4b', b: '#6a3514', c: '#efdcae', ...lv(3) },
  { id: 'metro', name: 'Metro Blue', a: '#1554c0', b: '#dfe6ea', c: '#e6352b', ...lv(4) },
  { id: 'mirchi', name: 'Mirchi Red', a: '#c41414', b: '#7d0a0a', c: '#3f9a2f', ...lv(6) },
  { id: 'gulab', name: 'Gulab Pink', a: '#e0357a', b: '#5b0f34', c: '#ffd0e0', ...lv(8) },
  { id: 'lake', name: 'Tank Bund Teal', a: '#0b7f86', b: '#052f3a', c: '#9fe6df', ...lv(10) },
  { id: 'pearl', name: 'City of Pearls', a: '#f3ece0', b: '#bfae93', c: '#8f6f3d', ...lv(13) },
  { id: 'night', name: 'Old City Night', a: '#1a1440', b: '#05050f', c: '#ff9d2e', ...lv(16) },
  { id: 'gold', name: 'Nizam Gold', a: '#d8a126', b: '#6f4a08', c: '#fff1c4', ...lv(20) },
  { id: 'win', name: 'Winner Green', a: '#8fbf1f', b: '#1f3806', c: '#ffffff', ...st('Win 5 races', s => s.w >= 5) },
  { id: 'kohi', name: 'Kohinoor', a: '#bfe9f7', b: '#0d3b66', c: '#ffffff', ...st('Finish 10 daily challenges', s => s.dn >= 10) }
];
export const FLAGS = { in: 'India', np: 'Nepal', bd: 'Bangladesh', lk: 'Sri Lanka', pk: 'Pakistan', ae: 'UAE', sa: 'Saudi Arabia', qa: 'Qatar', kw: 'Kuwait', om: 'Oman', sg: 'Singapore', my: 'Malaysia', id: 'Indonesia', ph: 'Philippines', jp: 'Japan', kr: 'South Korea', au: 'Australia', nz: 'New Zealand', gb: 'United Kingdom', ie: 'Ireland', de: 'Germany', fr: 'France', it: 'Italy', es: 'Spain', nl: 'Netherlands', us: 'United States', ca: 'Canada', br: 'Brazil', za: 'South Africa', ke: 'Kenya', ng: 'Nigeria' };

// the daily challenge: the same for everybody, from the date in Hyderabad. Easy handling, so phones and keyboards are equal
export const dayOf = ms => new Date(ms + 330 * 6e4).toISOString().slice(0, 10);
export function dailyOf(day) { const n = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5), h = x => { let v = Math.imul(n * 7 + x ^ 0x5bd1e995, 0x27d4eb2d); v ^= v >>> 15; v = Math.imul(v, 0x85ebca6b); return (v ^ v >>> 13) >>> 0; }; return { day, map: (n * 2 + Math.floor(n / 5)) % 5, weather: ['dry', 'rain', 'change', 'dry'][h(1) % 4], time: ['dusk', 'golden', 'dusk', 'sunset', 'picture'][h(2) % 5], hand: 'easy' }; }
