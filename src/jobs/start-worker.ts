// Starts the worker beside the app, for a refresh or a first pull someone asked for. The request itself waits in
// sync_runs, so when this cannot work (or the host stops it half way) the next timed start does the job.
import { spawn } from 'node:child_process';

export function startWorker(): void {
  if (process.env.PANEL_DEMO_TIME) return; // the sample sellers have no live sources
  try {
    const worker = spawn(process.execPath, ['--env-file-if-exists=.env', 'src/worker/main.ts'], { detached: true, stdio: ['ignore', 'inherit', 'inherit'] });
    worker.on('error', () => console.error('The worker could not be started now. The next timed start does it.'));
    worker.unref();
  } catch {
    console.error('The worker could not be started now. The next timed start does it.');
  }
}
