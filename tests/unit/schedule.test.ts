import { describe, expect, it } from 'vitest';
import { dueJobs, latestSlots } from '../../src/jobs/schedule.ts';
import { type HealthFacts, healthOf } from '../../src/lib/health.ts';

const ist = (text: string) => new Date(`${text}:00+05:30`);

describe('section 12: when each job is due, in India time', () => {
  it('finds the newest start of every job', () => {
    // Wednesday 23 December 2026, 2:10 PM.
    const slots = latestSlots(ist('2026-12-23T14:10'));
    expect(slots).toEqual({
      product_costs: ist('2026-12-23T07:30'), full_refresh: ist('2026-12-23T08:00'), light_pull: ist('2026-12-23T14:00'),
      week_close: ist('2026-12-21T00:30'), month_close: ist('2026-12-01T00:30'), month_settle: ist('2026-12-10T00:30'),
    });
  });
  it('looks back over a month and a year', () => {
    const slots = latestSlots(ist('2027-01-01T00:10'));
    expect(slots.month_close).toEqual(ist('2026-12-01T00:30'));
    expect(slots.month_settle).toEqual(ist('2026-12-10T00:30'));
    expect(slots.full_refresh).toEqual(ist('2026-12-31T20:00'));
    expect(slots.light_pull).toEqual(ist('2026-12-31T23:00'));
  });
  const all = (at: Date) => Object.fromEntries(['product_costs', 'full_refresh', 'light_pull', 'week_close', 'month_close', 'month_settle'].map((job) => [job, { succeeded_at: at }]));
  it('runs a job once per start', () => {
    expect(dueJobs(ist('2026-12-23T14:10'), all(ist('2026-12-23T14:05')))).toEqual([]);
    expect(dueJobs(ist('2026-12-23T15:01'), all(ist('2026-12-23T14:05')))).toEqual(['light_pull']);
    expect(dueJobs(ist('2026-12-23T20:01'), all(ist('2026-12-23T19:05')))).toEqual(['full_refresh']);
    expect(dueJobs(ist('2026-12-28T00:31'), all(ist('2026-12-27T23:05')))).toEqual(['week_close']);
  });
  it('makes up a missed full refresh, and gives up on a start after three tries', () => {
    expect(dueJobs(ist('2026-12-23T03:00'), all(ist('2026-12-22T19:30')))).toEqual(['full_refresh']);
    expect(dueJobs(ist('2026-12-23T03:00'), { ...all(ist('2026-12-22T19:30')), full_refresh: { tries_since_slot: 3 } })).toEqual([]);
  });
});

describe('data-health notes (section 8; B36, B37)', () => {
  const now = ist('2026-12-23T14:00');
  const recent = ist('2026-12-23T08:05');
  const facts: HealthFacts = {
    now, setup_finished: true, waiting: false, sample: false, shopify: 'connected', failed: [],
    last_good: { shopify: recent, meta: recent, aishyp: recent, costs: recent, calculation: recent },
    products_missing_cost: 0, has_ledger: true, has_aishyp_code: true, unmapped: [], meta_token_expires_on: null,
  };
  const note = (changes: Partial<HealthFacts>) => { const { level, note: text } = healthOf({ ...facts, ...changes }); return [level, text]; };
  it.each<[Partial<HealthFacts>, string, string]>([
    [{}, 'ok', 'Up to date'],
    [{ failed: [{ source: 'meta', at: recent }] }, 'failed', 'Meta sync failed, 8:05 AM'],
    [{ shopify: 'failed' }, 'failed', 'Shopify not connected'],
    [{ products_missing_cost: 9 }, 'look', '9 products missing cost'],
    [{ unmapped: ['Out For Pickup'] }, 'look', 'Unmapped AiShyp status: Out For Pickup'],
    [{ meta_token_expires_on: '2026-12-28' }, 'look', 'Meta token expiring'],
    [{ last_good: { ...facts.last_good, meta: ist('2026-12-22T20:05') } }, 'look', 'Last refresh is over 13 hours old'],
    [{ last_good: { ...facts.last_good, aishyp: undefined } }, 'look', 'AiShyp not connected yet'],
    [{ setup_finished: false }, 'look', 'Setup not finished'],
  ])('%#', (changes, level, text) => expect(note(changes)).toEqual([level, text]));
  it('a missing ledger is quiet and does not count', () =>
    expect(healthOf({ ...facts, has_ledger: false })).toEqual({ level: 'ok', note: 'Up to date', quiet: ['Ledger missing'] }));
});
