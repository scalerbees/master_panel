import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

async function brokenRules(filePath: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

describe('what each part of the code may reach', () => {
  it.each([
    ["import { getPool } from '../db/pool.ts';\ngetPool();\n"],
    ["import pg from 'pg';\nnew pg.Pool();\n"],
    ["import { orders } from '../connectors/shopify/index.ts';\norders();\n"],
    ["import { request } from 'node:https';\nrequest('');\n"],
  ])('the engine cannot use a database, a connector or the network: %s', async (code) => {
    expect(await brokenRules('src/engine/example.ts', code)).toContain('no-restricted-imports');
  });

  it('the engine cannot call fetch', async () => {
    expect(await brokenRules('src/engine/example.ts', "void fetch('');\n")).toContain('no-restricted-globals');
  });

  it('a screen cannot use a connector (B06)', async () => {
    const code = "import { orders } from '../connectors/shopify/index.ts';\norders();\n";
    expect(await brokenRules('src/app/example.ts', code)).toContain('no-restricted-imports');
  });

  it('a screen cannot reach a source through a job, except the setup actions', async () => {
    const code = (depth: string) => `import { checkShopify } from '${depth}jobs/checks.ts';\nvoid checkShopify(1);\n`;
    expect(await brokenRules('src/app/example.ts', code('../'))).toContain('no-restricted-imports');
    expect(await brokenRules('src/app/team/sellers/actions.ts', code('../../../'))).toEqual([]);
  });

  it('a job can use a connector', async () => {
    const code = "import { orders } from '../connectors/shopify/index.ts';\norders();\n";
    expect(await brokenRules('src/jobs/example.ts', code)).toEqual([]);
  });
});
