// The only way out to Shopify, AiShyp and Meta. A request that is not on this list is refused (B17).
export type Source = 'shopify' | 'aishyp' | 'meta';

export interface SourceRequest {
  source: Source;
  method: 'GET' | 'POST';
  /** Server address, such as https://graph.facebook.com. Not part of a saved sample. */
  origin: string;
  /** Path and query. Never holds a secret: those go in headers, or in the form of a token request. */
  path: string;
  headers?: Record<string, string>;
  json?: unknown;
  form?: Record<string, string>;
}

export interface SourceReply {
  status: number;
  /** Parsed JSON, or the text when the answer is not JSON. */
  body: unknown;
}

/** Live calls and replayed samples both have this shape, so a connector cannot tell them apart. */
export type Transport = (request: SourceRequest) => Promise<SourceReply>;

/** A failed call. The message is safe to show and to log: it never holds a secret or a full response (B13). */
export class SourceError extends Error {
  readonly source: Source;
  readonly status: number | undefined;
  constructor(source: Source, message: string, status?: number) {
    super(message);
    this.name = 'SourceError';
    this.source = source;
    this.status = status;
  }
}

const ALLOWED: Record<Source, { method: string; origin: RegExp; path: RegExp }[]> = {
  shopify: [
    { method: 'POST', origin: /^https:\/\/[a-z0-9][a-z0-9-]*\.myshopify\.com$/, path: /^\/admin\/oauth\/access_token$/ },
    { method: 'POST', origin: /^https:\/\/[a-z0-9][a-z0-9-]*\.myshopify\.com$/, path: /^\/admin\/api\/\d{4}-\d{2}\/graphql\.json$/ },
  ],
  aishyp: [
    { method: 'POST', origin: /^https:\/\/(backend|testbe)\.aishyp\.com$/, path: /^\/customer_api\/order\/track$/ },
    { method: 'POST', origin: /^https:\/\/(backend|testbe)\.aishyp\.com$/, path: /^\/customer_api\/order\/get_order_by_uuid\/\?uuid=[\w-]+$/ },
  ],
  meta: [
    { method: 'GET', origin: /^https:\/\/graph\.facebook\.com$/, path: /^\/v\d+\.0\/act_\d+(\/insights)?\?[^#]*$/ },
  ],
};

export function assertReadOnly(request: SourceRequest): void {
  const listed = ALLOWED[request.source].some((rule) =>
    rule.method === request.method && rule.origin.test(request.origin) && rule.path.test(request.path));
  if (!listed) throw new SourceError(request.source, `Refused: ${request.method} ${request.path} is not a read the panel may make (B17).`);

  if (request.path.endsWith('/graphql.json')) {
    const { query } = (request.json ?? {}) as { query?: unknown };
    // One document, and it must be a query. "mutation" may not appear anywhere in it.
    if (typeof query !== 'string' || !/^\s*query\b/.test(query) || /\b(mutation|subscription)\b/.test(query)) {
      throw new SourceError('shopify', 'Refused: only GraphQL queries are allowed (B17).');
    }
  }
}

const wait = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });
const TRIES = 4;
const TIMEOUT_MS = 30_000;

/** Calls the source. Tries again after a network failure, a "too many calls" answer or a server error. */
export function liveTransport(send: typeof fetch = fetch, pause = wait): Transport {
  return async (request) => {
    assertReadOnly(request);
    for (let attempt = 1; ; attempt += 1) {
      let reply: Response;
      let text: string;
      try {
        reply = await send(request.origin + request.path, {
          method: request.method,
          headers: { accept: 'application/json', ...(request.json === undefined ? {} : { 'content-type': 'application/json' }), ...request.headers },
          body: request.form ? new URLSearchParams(request.form) : request.json === undefined ? undefined : JSON.stringify(request.json),
          // A redirect could lead off the list above.
          redirect: 'error',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        text = await reply.text();
      } catch {
        // The original error can hold the address and headers, so it is not passed on.
        if (attempt === TRIES) throw new SourceError(request.source, `Could not reach ${new URL(request.origin).host}.`);
        await pause(1000 * 2 ** (attempt - 1));
        continue;
      }
      if ((reply.status === 429 || reply.status >= 500) && attempt < TRIES) {
        const asked = Number(reply.headers.get('retry-after'));
        await pause(asked > 0 && asked <= 60 ? asked * 1000 : 1000 * 2 ** (attempt - 1));
        continue;
      }
      let body: unknown = text;
      try { body = JSON.parse(text); } catch { /* not JSON: keep the text */ }
      return { status: reply.status, body };
    }
  };
}
