// Which jobs are due (SPEC.md section 12). Plain functions: the worker is started by a timer and asks this.
import { addDays, istDay, weekStart } from '../engine/periods.ts';
import type { JobName } from './runs.ts';

export type ScheduledJob = Exclude<JobName, 'backfill'>;

/** The moment an IST day and time falls on. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);

/** The newest moment each job should have started at, up to now. */
export function latestSlots(now: Date): Record<ScheduledJob, Date> {
  const today = istDay(now);
  const latest = (moments: Date[]) => moments.filter((moment) => moment <= now).reduce((a, b) => (a > b ? a : b));
  const days = [addDays(today, -1), today];
  const month = `${today.slice(0, 7)}-01`;
  const lastMonth = `${addDays(month, -1).slice(0, 7)}-01`;
  const hours = Array.from({ length: 15 }, (_, i) => `${String(9 + i).padStart(2, '0')}:00`);
  return {
    product_costs: latest(days.map((day) => at(day, '07:30'))),
    full_refresh: latest(days.flatMap((day) => [at(day, '08:00'), at(day, '20:00')])),
    light_pull: latest(days.flatMap((day) => hours.map((hour) => at(day, hour)))),
    week_close: latest([at(addDays(weekStart(today), -7), '00:30'), at(weekStart(today), '00:30')]),
    month_close: latest([at(lastMonth, '00:30'), at(month, '00:30')]),
    month_settle: latest([at(`${lastMonth.slice(0, 8)}10`, '00:30'), at(`${month.slice(0, 8)}10`, '00:30')]),
  };
}

/** Costs come first, so new orders are saved with today's cost. A full refresh covers what a light pull does. */
const ORDER: ScheduledJob[] = ['product_costs', 'week_close', 'month_close', 'month_settle', 'full_refresh', 'light_pull'];

/**
 * The jobs to run now, given when each last ran well and how often it was tried since its slot. A slot missed while the worker was down
 * is made up once. A failed job is tried again at the next start of the worker, three times at most.
 */
export function dueJobs(now: Date, history: Partial<Record<JobName, { succeeded_at?: Date; tries_since_slot?: number }>>): ScheduledJob[] {
  const slots = latestSlots(now);
  const due = ORDER.filter((job) => {
    const past = history[job];
    return !(past?.succeeded_at && past.succeeded_at >= slots[job]) && (past?.tries_since_slot ?? 0) < 3;
  });
  // The light pull's work is part of a full refresh. An hourly pull that was missed overnight is not worth making up.
  const stale = now.getTime() - slots.light_pull.getTime() > 3_600_000;
  return due.filter((job) => job !== 'light_pull' || (!stale && !due.includes('full_refresh')));
}
