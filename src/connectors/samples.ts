// Saved responses: the live step writes them, tests replay them, so a test never calls a live system.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clean } from './clean.ts';
import { assertReadOnly, SourceError, type SourceReply, type SourceRequest, type Transport } from './http.ts';

export interface Sample {
  about: string;
  request: { method: string; path: string; json?: unknown };
  status: number;
  response: unknown;
}

const keyOf = ({ method, path, json }: Sample['request']) => JSON.stringify([method, path, json ?? null]);
const isTokenRequest = (request: SourceRequest) => request.form !== undefined;

/** Passes calls on and saves a cleaned copy of each answer. Token requests are never saved. */
export function recordingTransport(live: Transport, folder: string, onSaved: (file: string) => void = () => {}): Transport {
  return async (request) => {
    const reply = await live(request);
    if (isTokenRequest(request)) return reply;
    const saved = { method: request.method, path: request.path, ...(request.json === undefined ? {} : { json: request.json }) };
    const sample: Sample = {
      about: 'A real response with personal data removed. Check it before you commit it.',
      request: saved, status: reply.status, response: clean(request.source, reply.body),
    };
    const name = request.path.split('?')[0].split('/').filter(Boolean).at(-1)!.replace(/\.json$/, '');
    const file = join(folder, `${name}-${createHash('sha256').update(keyOf(saved)).digest('hex').slice(0, 10)}.json`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, `${JSON.stringify(sample, null, 2)}\n`);
    onSaved(file);
    return reply;
  };
}

/** Answers from the saved responses in a folder. A request with no saved response is an error. */
export function replayTransport(folder: string): Transport {
  const samples = new Map<string, SourceReply>();
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.json')).sort()) {
    const { request, status, response } = JSON.parse(readFileSync(join(folder, file), 'utf8')) as Sample;
    samples.set(keyOf(request), { status, body: response });
  }
  return async (request) => {
    assertReadOnly(request);
    if (isTokenRequest(request)) {
      return { status: 200, body: { access_token: 'replayed', scope: 'read_all_orders,read_inventory,read_orders,read_products', expires_in: 86_399 } };
    }
    const reply = samples.get(keyOf(request));
    if (!reply) throw new SourceError(request.source, `No saved response for ${request.method} ${request.path}.`);
    return structuredClone(reply);
  };
}
