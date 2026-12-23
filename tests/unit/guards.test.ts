// A1, B18: every page, download and action asks who is there before it does anything.
import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const OPEN = ['src/app/page.tsx', 'src/app/login/page.tsx', 'src/app/health/route.ts'];
const files = globSync('src/app/**/{page.tsx,route.ts}').filter((file) => !OPEN.includes(file));

describe('who may open what', () => {
  it.each(files)('%s', (file) => {
    const code = readFileSync(file, 'utf8');
    const guard = file.endsWith('route.ts') ? /await currentUser\(\)/
      : file.includes('(seller)') ? /await requireSeller\(\)/ : /team\/(sellers|admin)\//.test(file) ? /await requireAdmin\(\)/ : /await requireTeam\(\)/;
    expect(code).toMatch(guard);
  });
  it.each(globSync('src/app/team/**/actions.ts'))('every action in %s', (file) => {
    const actions = readFileSync(file, 'utf8').split(/^export async function /m).slice(1);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) expect(action).toMatch(file.endsWith('team/actions.ts') ? /await requireTeam\(\)/ : /await requireAdmin\(\)/);
  });
  it('no page takes the seller from its address', () => {
    for (const file of files.filter((one) => one.includes('(seller)'))) expect(readFileSync(file, 'utf8')).not.toMatch(/(searchParams|params)[^;]*seller/);
  });
});
