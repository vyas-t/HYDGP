// Puts together dist/, the folder Cloudflare Pages serves: the game plus the front door for /api.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(home, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(home, 'game'), dist, { recursive: true });
fs.copyFileSync(path.join(home, 'server/site.js'), path.join(dist, '_worker.js'));
fs.writeFileSync(path.join(dist, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }));
console.log('dist/ is ready');
