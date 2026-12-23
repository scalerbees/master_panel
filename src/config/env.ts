import { z } from 'zod';

const secret32 = z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
  message: 'must be 32 random bytes in base64; run "npm run setup"',
});

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SESSION_SECRET: secret32,
  SECRETS_ENCRYPTION_KEY: secret32,
});

export type Env = z.infer<typeof schema>;

/** Reads the settings the panel cannot run without. Errors name the setting, never its value (B13). */
export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    return source[name] ? `${name} is not valid` : `${name} is missing`;
  });
  throw new Error(`Check the .env file: ${problems.join('; ')}.`);
}
