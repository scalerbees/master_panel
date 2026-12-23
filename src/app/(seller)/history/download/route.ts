// The CSV and Excel download, for the signed-in seller only (P15, A1).
import { z } from 'zod';
import { currentUser, sellerOf } from '../../../../auth/current.ts';
import { readPeriods, readSeller, recordExport } from '../../../../data/seller-pages.ts';
import { istDay } from '../../../../engine/periods.ts';
import { panelNow } from '../../../../lib/clock.ts';
import { lastDayOf, periodsBetween, toCsv, toExcel } from '../../../../lib/export-file.ts';

const asked = z.object({
  period: z.enum(['lifetime', 'year', 'custom']).default('lifetime'),
  rows: z.enum(['weekly', 'monthly']).default('weekly'),
  format: z.enum(['csv', 'xlsx']).default('csv'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ period, from, to }) => period !== 'custom' || (from && to && from <= to));

const TYPES = { csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

export async function GET(request: Request): Promise<Response> {
  const user = await currentUser();
  const sellerId = user && sellerOf(user);
  if (!user || !sellerId) return new Response('Sign in to download your numbers.', { status: 401 });
  const parsed = asked.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return new Response('Choose a From date that is not after the To date.', { status: 400 });
  const { period, rows, format } = parsed.data;
  const from = period === 'custom' ? parsed.data.from! : period === 'year' ? `${istDay(panelNow()).slice(0, 4)}-01-01` : null;
  const to = period === 'custom' ? parsed.data.to! : null;

  const [{ seller }, saved] = await Promise.all([readSeller(sellerId, 'other'), readPeriods(sellerId, rows)]);
  const periods = periodsBetween(rows, saved, from, to);
  const span = periods.length ? `-${periods.at(-1)!.start}-to-${lastDayOf(rows, periods[0].start)}` : '';
  const file_name = `${seller.code}-${rows}${span}.${format}`;
  const body = format === 'csv' ? toCsv(rows, periods) : new Uint8Array(await toExcel(rows, periods));
  await recordExport(sellerId, user, {
    period_type: rows, period_from: from, period_to: to, format, file_name, rows_written: periods.length }, seller.code);
  return new Response(body, { headers: {
    'content-type': TYPES[format], 'content-disposition': `attachment; filename="${file_name}"`, 'cache-control': 'private, no-store' } });
}
