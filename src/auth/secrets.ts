// Encrypts what is stored in connections (B13). The key lives in the settings, outside the database.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readEnv } from '../config/env.ts';

const key = () => Buffer.from(readEnv().SECRETS_ENCRYPTION_KEY, 'base64');

/** "Belongs to" ties a value to its row, so a copy placed on another seller's row does not open. */
export function encryptSecret(secret: string, belongsTo: string): Buffer {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), nonce).setAAD(Buffer.from(belongsTo));
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]);
}

export function decryptSecret(stored: Buffer, belongsTo: string): string {
  const opened = createDecipheriv('aes-256-gcm', key(), stored.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(belongsTo)).setAuthTag(stored.subarray(12, 28));
  return Buffer.concat([opened.update(stored.subarray(28)), opened.final()]).toString('utf8');
}

export const shopifySecretOf = (sellerId: number) => `shopify secret of seller ${sellerId}`;
export const shopifyTokenOf = (sellerId: number) => `shopify token of seller ${sellerId}`;
