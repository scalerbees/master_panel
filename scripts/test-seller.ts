// Makes one made-up seller with a login, or deletes that one again. It asks which database to use.
// npm run test-seller               makes it, and shows the seller ID and the password
// npm run test-seller -- delete     deletes it
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { deleteTestSeller, makeTestSeller } from '../src/data/test-seller.ts';
import { getDatabase } from '../src/db/client.ts';
import { closePool } from '../src/db/pool.ts';
import { istDay } from '../src/engine/periods.ts';

const todo = process.argv[2] ?? 'make';
const quiet = new Writable({ write(_chunk, _encoding, done) { done(); } });
const ask = createInterface({ input: process.stdin, output: quiet, terminal: process.stdin.isTTY });
try {
  if (todo !== 'make' && todo !== 'delete') throw new Error('Use "npm run test-seller", or "npm run test-seller -- delete".');
  console.log('Paste the database address from Neon and press Enter. It does not show on the screen.');
  const address = (await ask.question('')).trim().replace(/^psql\s+/, '').replace(/^['"]|['"]$/g, '');
  if (!/^postgres(ql)?:\/\/\S+$/.test(address)) throw new Error('That is not a database address. It starts with postgresql:// . Nothing was changed.');
  process.env.DATABASE_URL = address;
  if (todo === 'delete') {
    console.log(`\n${(await deleteTestSeller(getDatabase())).words}`);
  } else {
    const { made, code, password } = await makeTestSeller(istDay(new Date()), getDatabase());
    console.log(made ? `\nThe test seller is ready.\n\n  Seller ID   ${code}\n  Password    ${password}\n\nNote the password now. It is not shown again.`
      : `\nThe test seller is already there: ${code}. If you lost its password, delete it with "npm run test-seller -- delete" and make it again.`);
  }
} catch (error) {
  // The database's own message can name the server, never the password.
  console.error(`\n${(error as Error & { cause?: Error }).cause?.message ?? (error as Error).message}`);
  process.exitCode = 1;
} finally {
  ask.close();
  await closePool();
}
