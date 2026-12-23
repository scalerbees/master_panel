import { currentUser } from '../../../auth/current.ts';
import { readMaster, recordTeamExport } from '../../../data/team-pages.ts';
import { shareOfSales } from '../../../engine/compute.ts';
import { panelNow } from '../../../lib/clock.ts';
import { csvText } from '../../../lib/export-file.ts';
import { inPercent } from '../../../lib/format.ts';
import { totalsOf } from '../../../lib/totals.ts';
import { chosenPeriod } from '../period.ts';

export async function GET(request: Request): Promise<Response> {
  const user = await currentUser();
  if (!user) return new Response('Sign in to download this file.', { status: 401 });
  if (user.role === 'seller') return new Response('This file is for the Scalerbees team.', { status: 403 });
  const now = panelNow();
  const { kind, start } = await chosenPeriod(Object.fromEntries(new URL(request.url).searchParams), now);
  if (!start) return new Response('No finished period yet.', { status: 404 });
  const { rows, last } = await readMaster(kind, start, now);
  const of = (sales: number, value: number) => inPercent(shareOfSales(value, sales)).toString();
  const line = (code: string, name: string, row: ReturnType<typeof totalsOf>, status: string, health: string) => [
    code, name, kind === 'weekly' ? 'week' : 'month', start, last, status, row.total_orders, inPercent(row.rto_pct).toString(), row.total_sales, row.marketing_spend,
    of(row.total_sales, row.marketing_spend), -row.scalerbees_fees || 0, row.net_profit, of(row.total_sales, row.net_profit), health];
  const body = csvText([
    ['seller_id', 'seller', 'period_type', 'period_start', 'period_end', 'status', 'total_orders', 'rto_pct', 'total_sales', 'marketing_spend',
      'marketing_pct', 'scalerbees_fees', 'net_profit', 'net_profit_pct', 'data_health'],
    ...rows.map((row) => (row.total_orders === null
      ? [row.code, row.display_name, kind === 'weekly' ? 'week' : 'month', start, last, 'No numbers', '', '', '', '', '', '', '', '', row.health.note]
      : line(row.code, row.display_name, totalsOf([row]), row.is_predicted ? 'Predicted' : 'Settled', row.health.note))),
    line('', 'All sellers', totalsOf(rows), '', ''),
  ]);
  const file_name = `all-sellers-${kind}-${start}-to-${last}.csv`;
  await recordTeamExport(user, { period_type: kind, period_from: start, period_to: last, file_name, rows_written: rows.length });
  return new Response(body, { headers: {
    'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${file_name}"`, 'cache-control': 'private, no-store' } });
}
