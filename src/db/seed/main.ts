import { readEnv } from '../../config/env.ts';
import { getDatabase } from '../client.ts';
import { closePool } from '../pool.ts';
import { OAKLINE, SAMPLE_PASSWORD, seed } from './seed.ts';

const host = new URL(readEnv().DATABASE_URL).hostname;
if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) {
  throw new Error('Sample data is only for the database on your own computer. Nothing was changed.');
}
try {
  await seed(getDatabase());
  console.log('Sample sellers loaded: Oakline Home and Kesar Kitchenware.');
  console.log(`Sign in as ${OAKLINE} with the password ${SAMPLE_PASSWORD}`);
} finally {
  await closePool();
}
