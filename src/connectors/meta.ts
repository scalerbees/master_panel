// Meta ad spend, read through the Marketing API (FB01 to FB04). Version checked on 23 Dec 2026.
import { z } from 'zod';
import { SourceError, type Transport } from './http.ts';

export const META_API_VERSION = 'v27.0';

export interface MetaAccount { id: string; currency: string; timezone_name: string }
/** Spend as Meta reports it, without GST. */
export interface MetaDay { date: string; spend: string; currency: string }

export interface MetaConnector {
  account(): Promise<MetaAccount>;
  /** Both days included. A day on which nothing was spent is not in the answer. */
  dailySpend(since: string, until: string): Promise<MetaDay[]>;
}

const accountReply = z.object({ id: z.string(), currency: z.string(), timezone_name: z.string() });
const amount = z.string().regex(/^\d+(\.\d+)?$/);
const insightsReply = z.object({
  data: z.array(z.object({ date_start: z.iso.date(), date_stop: z.iso.date(), spend: amount, account_currency: z.string() })),
  paging: z.object({ cursors: z.object({ after: z.string().optional() }).optional(), next: z.string().optional() }).optional(),
});
const errorReply = z.object({ error: z.object({ message: z.string(), code: z.number() }) });
const PAGE = 100;

export function metaConnector({ transport, accountId, accessToken }: { transport: Transport; accountId: string; accessToken: string }): MetaConnector {
  const account = accountId.trim().replace(/^act_/, '');
  if (!/^\d+$/.test(account)) throw new SourceError('meta', 'The ad account ID must be digits, with or without act_ in front.');

  async function read<T>(path: string, parameters: Record<string, string>, shape: z.ZodType<T>): Promise<T> {
    const reply = await transport({
      source: 'meta', method: 'GET', origin: 'https://graph.facebook.com',
      path: `/${META_API_VERSION}/act_${account}${path}?${new URLSearchParams(parameters)}`,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (reply.status !== 200) {
      const known = errorReply.safeParse(reply.body);
      const why = known.success
        ? ` (code ${known.data.error.code}): ${known.data.error.message.replaceAll(accessToken, '[removed]')}` : '';
      throw new SourceError('meta', `Meta refused the request${why || ` with status ${reply.status}`}`, reply.status);
    }
    const parsed = shape.safeParse(reply.body);
    if (!parsed.success) {
      throw new SourceError('meta', `Meta's answer has an unexpected shape at ${parsed.error.issues[0].path.join('.') || 'the top'}.`, reply.status);
    }
    return parsed.data;
  }

  return {
    account: () => read('', { fields: 'id,currency,timezone_name' }, accountReply),
    async dailySpend(since, until) {
      const days: MetaDay[] = [];
      let after: string | undefined;
      do {
        const reply: z.infer<typeof insightsReply> = await read('/insights', {
          fields: 'spend,account_currency', level: 'account', time_increment: '1',
          time_range: JSON.stringify({ since, until }), limit: String(PAGE), ...(after ? { after } : {}),
        }, insightsReply);
        days.push(...reply.data.map((row) => ({ date: row.date_start, spend: row.spend, currency: row.account_currency })));
        // Only the cursor is used: Meta's own "next" link holds the access token. A short page is the last one.
        after = reply.data.length === PAGE ? reply.paging?.cursors?.after : undefined;
      } while (after);
      return days;
    },
  };
}
