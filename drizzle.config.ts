import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  // Only "npm run db:browse" connects. Migrations run through "npm run db:migrate".
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
