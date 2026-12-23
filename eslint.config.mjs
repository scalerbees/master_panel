import next from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const sources = ['**/connectors/**', '**/connectors'];
const database = ['**/db/**', '**/data/**', 'pg', 'drizzle-orm', 'drizzle-orm/**'];
const network = ['http', 'https', 'net', 'node:http', 'node:https', 'node:net', 'undici'];

const config = [
  { ignores: ['.next/**', 'docs/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
  ...next,
  ...nextTypescript,
  {
    // The calculation engine is plain functions: no database and no network (CLAUDE.md).
    files: ['src/engine/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: [...database, ...sources, ...network], message: 'The engine has no database and no network.' },
      ] }],
      'no-restricted-globals': ['error', { name: 'fetch', message: 'The engine has no network.' }],
    },
  },
  {
    // Screens read our own database. They never call Shopify, AiShyp or an ad platform (B06).
    files: ['src/app/**', 'src/components/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: [...sources, '**/jobs/**'], message: 'Screens never call Shopify, AiShyp or an ad platform (B06).' },
      ] }],
    },
  },
  {
    // The one exception: Check access, Check connection and starting the worker, for team admins only.
    files: ['src/app/team/sellers/actions.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: [...sources, '**/jobs/pull-*', '**/jobs/refresh*'], message: 'Use src/jobs/checks.ts (B06).' },
      ] }],
    },
  },
];

export default config;
