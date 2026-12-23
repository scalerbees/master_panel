// The period the Master panel shows: the latest settled one, unless another is asked for (SPEC.md section 8).
import { listSellers, readSetting } from '../../data/team-pages.ts';
import type { PeriodKind } from '../../data/seller-pages.ts';
import { addDays, istDay, periodOfMonth, periodOfWeek, shownMonths, shownWeeks } from '../../engine/periods.ts';
import { dayRange, monthName } from '../../lib/format.ts';

export async function chosenPeriod(asked: Record<string, string | string[] | undefined>, now: Date) {
  const kind: PeriodKind = asked.view === 'monthly' ? 'monthly' : 'weekly';
  const today = istDay(now);
  const [sellers, weeks, settleDay] = await Promise.all([
    listSellers(), readSetting('predicted_weeks', today), readSetting('month_settle_day', today)]);
  const since = sellers.map((seller) => seller.went_live_on).sort()[0] ?? today;
  const statusOf = (start: string) => (kind === 'weekly' ? periodOfWeek(start, today, Number(weeks)) : periodOfMonth(start, today, Number(settleDay)));
  const starts = kind === 'weekly' ? shownWeeks(today, since) : shownMonths(today, since);
  const settled = starts.find((start) => statusOf(start).status === 'settled');
  const start = starts.find((one) => one === asked.period) ?? settled ?? starts[0] ?? null;
  const options = starts.map((one) => ({
    value: one,
    text: `${kind === 'weekly' ? `Week of ${dayRange(one, addDays(one, 6), today)}` : monthName(one)}${one === settled ? ' · latest settled' : statusOf(one).status === 'predicted' ? ' · predicted' : ''}`,
  }));
  return { kind, start, options, predicted: start !== null && statusOf(start).status === 'predicted', settles_on: start && statusOf(start).settles_on };
}
