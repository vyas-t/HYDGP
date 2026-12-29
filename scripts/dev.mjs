// The whole site on this machine: static files, front door, live server and player server with an empty database, as on Cloudflare.
// usage: npm start [port]      FAST=1 shortens the server's waiting times for the tests
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(home, 'game');
const club = path.join(home, 'server/club');
const port = Number(process.argv[2] || process.env.PORT || 8788);

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', mp3: 'audio/mpeg', wav: 'audio/wav', webp: 'image/webp', jpg: 'image/jpeg', xml: 'application/xml', svg: 'image/svg+xml', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };

// game/_headers, in the format Cloudflare Pages reads
const rules = [];
for (const line of fs.readFileSync(path.join(root, '_headers'), 'utf8').split('\n')) {
  if (!line.trim() || line[0] === '#') continue;
  if (!/^\s/.test(line)) rules.push({ path: line.trim(), headers: [] });
  else { const i = line.indexOf(':'); rules.at(-1).headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}

const { Response } = await import('miniflare');
function assets(req) {
  const url = new URL(req.url);
  let name = decodeURIComponent(url.pathname);
  if (name.endsWith('/')) name += 'index.html';
  let file = path.join(root, path.normalize(name));
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  const found = file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
  if (!found) return new Response('not found', { status: 404 });
  const headers = { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' };
  for (const r of rules) {
    const hit = r.path.endsWith('*') ? url.pathname.startsWith(r.path.slice(0, -1)) : r.path === url.pathname;
    if (hit) for (const [k, v] of r.headers) headers[k] = v;
  }
  return new Response(fs.readFileSync(file), { headers });
}

let live = fs.readFileSync(path.join(home, 'server/worker.js'), 'utf8');
if (process.env.FAST) {
  const swap = [['GRACE = 45e3', 'GRACE = 6e3'], ['INTRO = 11500', 'INTRO = 300'], ['LIGHTS = 5200', 'LIGHTS = 100'], ['TAIL = 90e3', 'TAIL = 5e3'], ['LOAD = 100e3', 'LOAD = 4e3'], ['/ 95 * 1000', '/ 9500 * 1000'], ['/ 95 * 1000', '/ 9500 * 1000'], ['>= 7.5e3', '>= 2e3'], ['p.lost + 8e3', 'p.lost + 2.2e3'], ['p.lost + 8e3', 'p.lost + 2.2e3']];
  for (const [a, b] of swap) { if (!live.includes(a)) throw new Error('server/worker.js changed, cannot find: ' + a); live = live.replace(a, b); }
}

const mf = new Miniflare(convertV4MiniflareOptions({
  port, host: '127.0.0.1',
  workers: [
    { name: 'site', modules: true, scriptPath: path.join(home, 'server/site.js'), compatibilityDate: '2026-10-01', serviceBindings: { LIVE: 'live', CLUB: 'club', ASSETS: assets } },
    { name: 'club', modules: ['worker.js', 'limits.js', 'clubdata.js'].map(f => ({ type: 'ESModule', path: path.join(club, f) })), modulesRoot: club, compatibilityDate: '2026-10-01', d1Databases: ['DB'], bindings: process.env.GOOGLE_ID ? { GOOGLE_ID: process.env.GOOGLE_ID } : {} },
    { name: 'live', modules: true, script: live, compatibilityDate: '2026-10-01', durableObjects: { ROOMS: { className: 'Room', useSQLite: true }, PADS: { className: 'Pad', useSQLite: true } } }
  ]
}));
const db = await mf.getD1Database('DB', 'club');
for (const line of fs.readFileSync(path.join(club, 'schema.sql'), 'utf8').split(';\n')) if (line.trim()) await db.prepare(line).run();
console.log('HYDGP is running at ' + await mf.ready);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { await mf.dispose(); process.exit(0); });
