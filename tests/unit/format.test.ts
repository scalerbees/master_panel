import { describe, expect, it } from 'vitest';
import type { SavedPeriod } from '../../src/data/seller-pages.ts';
import { periodsBetween } from '../../src/lib/export-file.ts';
import { dayRange, percent, rupees, updatedAt } from '../../src/lib/format.ts';

describe('B15 numbers and dates', () => {
  it('groups rupees the Indian way and puts the minus first', () => {
    expect([463611, -13385, 0].map(rupees)).toEqual(['₹4,63,611', '−₹13,385', '₹0']);
  });
  it('shows percentages to two decimals, half away from zero', () => {
    expect(['0.293814', '-0.10136', '0.00005', '0'].map(percent)).toEqual(['29.38%', '−10.14%', '0.01%', '0.00%']);
  });
  it('names weeks, with the year when it is not this one', () => {
    expect(dayRange('2026-12-14', '2026-12-20', '2026-12-23')).toBe('14 – 20 Dec');
    expect(dayRange('2026-11-30', '2026-12-06', '2026-12-23')).toBe('30 Nov – 6 Dec');
    expect(dayRange('2026-11-30', '2026-12-06', '2027-01-05')).toBe('30 Nov – 6 Dec 2026');
  });
  it('tells the time of the last refresh in IST', () => {
    const now = new Date('2026-12-23T19:00:00Z'); // 00:30 on the 24th in India
    expect(updatedAt(new Date('2026-12-23T08:30:00Z'), now)).toBe('Updated yesterday, 2:00 PM');
  });
});

it('P15 a period is exported when any of its days is in the range', () => {
  const months = ['2026-12-01', '2026-11-01', '2026-10-01'].map((start) => ({ start }) as SavedPeriod);
  expect(periodsBetween('monthly', months, '2026-11-09', '2026-11-30').map(({ start }) => start)).toEqual(['2026-11-01']);
  expect(periodsBetween('monthly', months, null, null)).toHaveLength(3);
});
