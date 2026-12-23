// Makes a team admin login from the terminal. Needed once, for the first one. After that, use the Admin page.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { addTeamLogin } from '../src/data/admin.ts';
import { getDatabase } from '../src/db/client.ts';
import { closePool } from '../src/db/pool.ts';

let quiet = false;
const screen = new Writable({ write(chunk, _encoding, done) { if (!quiet) process.stdout.write(chunk); done(); } });
const ask = createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY });
const lines = process.stdin.isTTY ? null : ask[Symbol.asyncIterator]();
const question = async (text: string) => {
  if (!lines) return ask.question(text);
  return String((await lines.next()).value ?? '');
};
try {
  const name = await question('Name: ');
  const email = await question('E-mail: ');
  process.stdout.write('Password, at least 10 characters (it does not show while you type): ');
  quiet = true;
  const password = await question('');
  quiet = false;
  process.stdout.write('\n');
  const problem = await addTeamLogin({ name, email, role: 'admin', password }, null, getDatabase());
  console.log(problem || `${name.trim()} can sign in now, on the team sign-in page.`);
  if (problem) process.exitCode = 1;
} finally {
  ask.close();
  await closePool();
}
