// How numbers and dates look on screen (B15). Dates are IST days, written YYYY-MM-DD.
import { type Amount, Decimal } from '../engine/money.ts';
import { istDay } from '../engine/periods.ts';

const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const MINUS = '−';

export const count = (value: number) => grouped.format(value);
export const rupees = (value: number) => `${value < 0 ? MINUS : ''}₹${grouped.format(Math.abs(value))}`;

/** 0.293814 as 29.38. */
export const inPercent = (share: Amount) => new Decimal(share).times(100).toDecimalPlaces(2);
export function percent(share: Amount): string {
  const value = inPercent(share);
  return `${value.isNegative() && !value.isZero() ? MINUS : ''}${value.abs().toFixed(2)}%`;
}

const part = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options });
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
};
export const dayMonth = part({ day: 'numeric', month: 'short' });
export const longDate = part({ day: 'numeric', month: 'long', year: 'numeric' });
export const weekday = part({ weekday: 'short' });
export const monthName = part({ month: 'long', year: 'numeric' });
const weekdayLong = part({ weekday: 'long' });
const longMonth = part({ month: 'long' });
export const dayName = (date: string) => `${weekday(date)}, ${dayMonth(date)}`;
export const fullDate = (date: string) => `${weekdayLong(date)}, ${longDate(date)}`;

/** "14 – 20 Dec" or "30 Nov – 6 Dec". The year is added when it is not this year. */
export function dayRange(first: string, last: string, today: string): string {
  const year = last.slice(0, 4) === today.slice(0, 4) ? '' : ` ${last.slice(0, 4)}`;
  const start = first.slice(0, 7) === last.slice(0, 7) ? String(Number(first.slice(8))) : dayMonth(first);
  return `${start} – ${dayMonth(last)}${year}`;
}
export function longDayRange(first: string, last: string): string {
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${Number(first.slice(8))}${sameMonth ? '' : ` ${longMonth(first)}`} – ${Number(last.slice(8))} ${longMonth(last)}`;
}

const clockTime = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
/** "Updated today, 2:00 PM" */
export function updatedAt(moment: Date | null, now: Date): string {
  if (!moment) return 'Not updated yet';
  const day = istDay(moment);
  const back = Math.round((Date.parse(istDay(now)) - Date.parse(day)) / 86_400_000);
  const when = back === 0 ? 'today' : back === 1 ? 'yesterday' : dayMonth(day);
  return `Updated ${when}, ${clockTime.format(moment)}`;
}
