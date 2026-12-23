// Shows the panel with the sample sellers, as it looks at 2 PM on 23 December 2026.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { AS_OF } from '../src/db/seed/seed.ts';

if (!existsSync('.env')) spawnSync(process.execPath, ['scripts/make-env.ts'], { stdio: 'inherit' });
for (const step of ['src/db/migrate.ts', 'src/db/seed/main.ts']) {
  const { status } = spawnSync(process.execPath, ['--env-file=.env', step], { stdio: 'inherit' });
  if (status !== 0) {
    console.error('The database did not answer. Start it with "npm run db:up", then run this again.');
    process.exit(1);
  }
}
console.log('Opening at http://localhost:3000. Press Ctrl and C to stop.');
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', 'localhost'], {
  stdio: 'inherit', env: { ...process.env, PANEL_DEMO_TIME: AS_OF.toISOString() },
});
app.on('exit', (code) => { process.exitCode = code ?? 0; });
process.on('SIGINT', () => app.kill('SIGINT'));
