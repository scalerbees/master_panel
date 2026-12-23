// Shows or changes a setting that is the same for every seller (SPEC.md section 13; B42).
// npm run setting                                 shows them
// npm run setting -- gst_rate 0.18 2027-04-01     a new value, from the day it starts
import { asc } from 'drizzle-orm';
import { getDatabase } from '../src/db/client.ts';
import { closePool } from '../src/db/pool.ts';
import { auditLog, globalSettings } from '../src/db/schema.ts';
import { istDay } from '../src/engine/periods.ts';

const MEANS: Record<string, { words: string; good: (value: number) => boolean }> = {
  gst_rate: { words: 'GST, as a share: 0.18 is 18%', good: (value) => value >= 0 && value < 1 },
  default_rto_pct: { words: 'RTO share used while there is no settled week: 0.35 is 35%', good: (value) => value >= 0 && value <= 1 },
  missing_cost_pct: { words: 'Product cost when Shopify has none, as a share of the price: 0.25 is 25%', good: (value) => value >= 0 && value <= 1 },
  predicted_weeks: { words: 'How many finished weeks are predicted', good: (value) => Number.isInteger(value) && value >= 1 && value <= 8 },
  month_settle_day: { words: 'The day of the next month on which a month settles', good: (value) => Number.isInteger(value) && value >= 1 && value <= 28 },
};
const [name, typed, starts_on] = process.argv.slice(2);
try {
  if (name) {
    const value = Number(typed);
    if (!Object.hasOwn(MEANS, name) || !typed || Number.isNaN(value) || !MEANS[name].good(value)) throw new Error(`Use one of: ${Object.keys(MEANS).join(', ')}, followed by its value.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(starts_on ?? '') || Number.isNaN(Date.parse(starts_on)) || starts_on < istDay(new Date())) throw new Error('End with the day it starts from, today or later, such as 2027-04-01.');
    await getDatabase().transaction(async (tx) => {
      const row = { value: String(value), set_at: new Date() };
      await tx.insert(globalSettings).values({ setting: name, starts_on, ...row }).onConflictDoUpdate({ target: [globalSettings.setting, globalSettings.starts_on], set: row });
      await tx.insert(auditLog).values({ user_name: 'Command line', role: 'admin', action: 'change_setting', detail: { [name]: value, starts_on } });
    });
    console.log('Saved. It counts from the next refresh.');
  }
  const rows = await getDatabase().select().from(globalSettings).orderBy(asc(globalSettings.setting), asc(globalSettings.starts_on));
  for (const row of rows) console.log(`${row.setting} = ${Number(row.value)} from ${row.starts_on}   ${MEANS[row.setting]?.words ?? ''}`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await closePool();
}
