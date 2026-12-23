// Weeks, months and when they settle (SPEC.md section 5.3). Dates are IST days, written YYYY-MM-DD.

export type PeriodStatus = 'running' | 'predicted' | 'settled';

export interface Period {
  first_day: string;
  last_day: string;
  status: PeriodStatus;
  settles_on: string;
}

const DAY = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The IST day of a moment in time. India keeps UTC+5:30 all year. */
export function istDay(moment: Date): string {
  return toDate(moment.getTime() + 330 * 60_000);
}

export function addDays(date: string, days: number): string {
  return toDate(toTime(date) + days * DAY);
}

/** The Monday of the week a day is in (P02). */
export function weekStart(date: string): string {
  return addDays(date, -((new Date(toTime(date)).getUTCDay() + 6) % 7));
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function nextMonth(date: string): string {
  return monthStart(addDays(monthStart(date), 31));
}

/** W-1 and W-2 are predicted, W-3 and older are settled (P07, P08). The rule goes by week, not by days. */
export function periodOfWeek(start: string, today: string, predictedWeeks: number): Period {
  const weeksBack = (toTime(weekStart(today)) - toTime(start)) / (7 * DAY);
  return {
    first_day: start,
    last_day: addDays(start, 6),
    status: weeksBack < 1 ? 'running' : weeksBack <= predictedWeeks ? 'predicted' : 'settled',
    settles_on: addDays(start, 7 * (predictedWeeks + 1)),
  };
}

/** Predicted from the 1st of the next month, settled from the settle day (P12). */
export function periodOfMonth(start: string, today: string, settleDay: number): Period {
  const next = nextMonth(start);
  const settlesOn = addDays(next, settleDay - 1);
  return {
    first_day: start,
    last_day: addDays(next, -1),
    status: today < next ? 'running' : today < settlesOn ? 'predicted' : 'settled',
    settles_on: settlesOn,
  };
}

/**
 * How one week's orders count inside a month (section 5.4.4). In a predicted month, settled weeks use
 * actual results and every newer week is predicted, the running one included (B26). A settled month
 * settles all of its orders, even those in a week that is still predicted (B25).
 */
export function monthPart(week: string, month: Period, today: string, predictedWeeks: number): 'predicted' | 'settled' {
  if (month.status === 'settled') return 'settled';
  return periodOfWeek(week, today, predictedWeeks).status === 'settled' ? 'settled' : 'predicted';
}

/** The newest completed weeks, newest first (P05), back to the week the seller went live in (B21). */
export function shownWeeks(today: string, wentLiveOn: string, limit = Infinity): string[] {
  const first = weekStart(wentLiveOn);
  const weeks: string[] = [];
  for (let week = addDays(weekStart(today), -7); week >= first && weeks.length < limit; week = addDays(week, -7)) {
    weeks.push(week);
  }
  return weeks;
}

/** The newest completed months, newest first (P06), back to the month the seller went live in (B21). */
export function shownMonths(today: string, wentLiveOn: string, limit = Infinity): string[] {
  const first = monthStart(wentLiveOn);
  const months: string[] = [];
  for (let month = monthStart(addDays(monthStart(today), -1)); month >= first && months.length < limit;
    month = monthStart(addDays(month, -1))) {
    months.push(month);
  }
  return months;
}
