// Makes a .env file for this computer. It never changes a .env that already exists.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const made: Record<string, string> = {
  DATABASE_URL: 'postgres://panel:panel@127.0.0.1:5432/panel',
  SESSION_SECRET: randomBytes(32).toString('base64'),
  SECRETS_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
};

const text = readFileSync('.env.example', 'utf8').replace(
  /^([A-Z_]+)=$/gm,
  (line, name: string) => (made[name] ? `${name}=${made[name]}` : line),
);

try {
  writeFileSync('.env', text, { flag: 'wx', mode: 0o600 });
  console.log('Made .env. Add your keys to it when a milestone asks for them.');
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  console.log('.env already exists, so nothing was changed.');
}
