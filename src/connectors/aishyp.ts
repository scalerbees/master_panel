// AiShyp: only track and get_order_by_uuid, ever (B17). What they answer is unknown until the first live
// call (O1), so this hands back the response as it came. The parser follows from the saved samples.
import { SourceError, type SourceReply, type Transport } from './http.ts';

export const AISHYP_SERVERS = { test: 'https://testbe.aishyp.com', production: 'https://backend.aishyp.com' } as const;
export type AishypServer = keyof typeof AISHYP_SERVERS;

export interface AishypConnector {
  track(by: { awbs: string[] } | { ref_ids: string[] }): Promise<SourceReply>;
  orderByUuid(uuid: string): Promise<SourceReply>;
}

export function aishypConnector({ transport, server, apiKey }: { transport: Transport; server: AishypServer; apiKey: string }): AishypConnector {
  const post = async (path: string, json: unknown) => {
    const reply = await transport({
      source: 'aishyp', method: 'POST', origin: AISHYP_SERVERS[server], path, headers: { 'x-api-key': apiKey }, json,
    });
    if (reply.status === 401 || reply.status === 403) {
      throw new SourceError('aishyp', `AiShyp's ${server} server did not accept the API key.`, reply.status);
    }
    return reply;
  };
  return {
    async track(by) {
      const [[field, values]] = Object.entries(by) as [string, string[]][];
      const reply = await post('/customer_api/order/track', { [field]: values });
      // The AiShyp document does not say whether this is a list or text with commas, so a refused list is sent as text.
      return reply.status === 400 || reply.status === 422
        ? post('/customer_api/order/track', { [field]: values.join(',') }) : reply;
    },
    orderByUuid: (uuid) => post(`/customer_api/order/get_order_by_uuid/?uuid=${encodeURIComponent(uuid)}`, {}),
  };
}

/** Every AiShyp order ID in a response, wherever it sits. */
export function findUuids(value: unknown, field = ''): string[] {
  if (Array.isArray(value)) return [...new Set(value.flatMap((item) => findUuids(item, field)))];
  if (value !== null && typeof value === 'object') {
    return [...new Set(Object.entries(value).flatMap(([key, item]) => findUuids(item, key)))];
  }
  return /uuid/i.test(field) && typeof value === 'string' && /^[\w-]{8,64}$/.test(value) ? [value] : [];
}
