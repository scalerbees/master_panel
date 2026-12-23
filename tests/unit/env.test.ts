import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env.ts';

const good = {
  DATABASE_URL: 'postgres://panel:panel@127.0.0.1:5432/panel',
  SESSION_SECRET: randomBytes(32).toString('base64'),
  SECRETS_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
};

describe('settings from .env', () => {
  it('accepts a complete set', () => {
    expect(readEnv(good)).toEqual(good);
  });

  it('names a missing setting', () => {
    expect(() => readEnv({ ...good, DATABASE_URL: '' })).toThrow('DATABASE_URL is missing');
  });

  it('never repeats a wrong secret in the error (B13)', () => {
    const wrong = 'my-short-secret';
    let message = '';
    try {
      readEnv({ ...good, SECRETS_ENCRYPTION_KEY: wrong });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('SECRETS_ENCRYPTION_KEY is not valid');
    expect(message).not.toContain(wrong);
  });
});
