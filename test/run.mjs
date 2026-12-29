// Starts the local site with short waiting times, runs the server test against it, and stops it again.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = 8799;
const site = spawn(process.execPath, [path.join(here, '../scripts/dev.mjs'), String(port)], { env: { ...process.env, FAST: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ready, fail) => {
  site.stdout.on('data', d => { if (String(d).includes('running at')) ready(); });
  site.on('exit', c => fail(new Error('the local site stopped, code ' + c)));
  setTimeout(() => fail(new Error('the local site did not start')), 60000).unref();
});
const test = spawn(process.execPath, [path.join(here, 'rooms.mjs'), `http://127.0.0.1:${port}`], { stdio: 'inherit' });
test.on('exit', code => { site.removeAllListeners('exit'); site.kill('SIGTERM'); process.exitCode = code ?? 1; });
