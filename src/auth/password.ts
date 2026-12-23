import { hash, verify } from '@node-rs/argon2';

/** Argon2id with the library's defaults (A2). */
export const hashPassword = (password: string) => hash(password);

let standIn: Promise<string> | undefined;

/** Takes the same time for an unknown login as for a wrong password, so the answer gives nothing away. */
export async function passwordMatches(saved: string | null | undefined, typed: string): Promise<boolean> {
  standIn ??= hash('no login has this password');
  const matches = await verify(saved ?? await standIn, typed);
  return matches && Boolean(saved);
}
