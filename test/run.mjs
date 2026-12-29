// Starts the local site with short waiting times, runs the server tests against it, and stops it again.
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
let failed = false;
for (const file of ['rooms.mjs', 'championship.mjs', 'club.mjs']) {
  console.log('\n' + file);
  let out = '';
  const code = await new Promise(done => {
    const test = spawn(process.execPath, [path.join(here, file), `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    test.stdout.on('data', d => { out += d; process.stdout.write(d); });
    test.on('close', done);
  });
  if (code || !out.includes('all good') || /^FAIL/m.test(out)) { failed = true; console.log(file + ' FAILED'); }
}
site.removeAllListeners('exit');
site.kill('SIGTERM');
process.exitCode = failed ? 1 : 0;
