// Quick checks without a browser: every script parses, every file the game names exists,
// and the import map still matches its hash in game/_headers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const game = path.join(home, 'game');
const read = f => fs.readFileSync(path.join(home, f), 'utf8');
const problems = [];

const scripts = [...fs.readdirSync(path.join(game, 'js')).filter(f => f.endsWith('.js')).map(f => 'game/js/' + f), 'server/worker.js', 'server/site.js', 'server/club/worker.js', 'server/club/limits.js', 'server/club/clubdata.js'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydgp-'));
for (const f of scripts) {
  const copy = path.join(tmp, 'x.mjs');
  fs.copyFileSync(path.join(home, f), copy);
  const r = spawnSync(process.execPath, ['--check', copy], { encoding: 'utf8' });
  if (r.status) problems.push(`${f} does not parse: ${r.stderr.split('\n')[4] || ''}`);
}
fs.rmSync(tmp, { recursive: true });

for (const page of fs.readdirSync(game).filter(f => f.endsWith('.html'))) {
  for (const m of read('game/' + page).matchAll(/(?:src|href)="\.?\/([^"#?]+)"/g)) {
    const f = path.join(game, m[1]);
    if (!fs.existsSync(f) && !fs.existsSync(f + '.html')) problems.push(`${page} names a missing file: ${m[1]}`);
  }
}
for (const id of JSON.parse(read('game/snd/voice/list.json'))) {
  if (!fs.existsSync(path.join(game, 'snd/voice', id + '.mp3'))) problems.push('missing announcer line: ' + id);
}

if (read('game/js/clubdata.js') !== read('server/club/clubdata.js')) problems.push('game/js/clubdata.js and server/club/clubdata.js must be the same');

const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(read('game/index.html'))[1];
const hash = 'sha256-' + createHash('sha256').update(map).digest('base64');
if (!read('game/_headers').includes(hash)) problems.push(`game/_headers needs the import map's new hash: '${hash}'`);

for (const p of problems) console.error('FAIL ' + p);
console.log(problems.length ? `${problems.length} problem(s)` : `ok, ${scripts.length} scripts checked`);
process.exit(problems.length ? 1 : 0);
