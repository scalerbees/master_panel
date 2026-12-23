// A fresh database of its own for the screen tests, so they never touch the one you are using.
import pg from 'pg';

const wanted = new URL(process.env.DATABASE_URL ?? '');
const name = wanted.pathname.slice(1);
if (name !== 'panel_screens' || !['localhost', '127.0.0.1', '[::1]'].includes(wanted.hostname)) throw new Error('This only makes the panel_screens database on your own computer.');
wanted.pathname = '/postgres';
const client = new pg.Client({ connectionString: wanted.href });
await client.connect();
await client.query(`drop database if exists ${name} with (force)`);
await client.query(`create database ${name}`);
await client.end();
