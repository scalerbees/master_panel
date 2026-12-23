'use server';
// Every action of Seller setup. Each one starts by checking that the person is a team admin (B18).
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../../../auth/current.ts';
import { askForRefresh, createSeller, goLiveWhenReady, readSetup, saveSeller, unlockSeller } from '../../../data/seller-setup.ts';
import { type FieldErrors, readSetupForm } from '../../../data/setup-form.ts';
import { getDatabase } from '../../../db/client.ts';
import { sellers } from '../../../db/schema.ts';
import { istDay } from '../../../engine/periods.ts';
import { checkAdAccess, checkShopify } from '../../../jobs/checks.ts';
import { startWorker } from '../../../jobs/start-worker.ts';
import { panelNow } from '../../../lib/clock.ts';

export interface SetupState { errors: FieldErrors; message?: string; tone?: 'good' | 'bad'; saved?: number; created?: string }

const bad = (message: string, errors: FieldErrors = {}): SetupState => ({ errors, message, tone: 'bad' });

export async function setupAction(code: string | null, _before: SetupState, form: FormData): Promise<SetupState> {
  const user = await requireAdmin();
  const intent = String(form.get('intent') ?? 'save');
  // A saved seller's picture, texts and lists are far below this.
  const { input, errors } = readSetupForm(form, { creating: code === null, today: istDay(panelNow()) });
  const wrong = Object.keys(errors).length;
  if (wrong > 0) return bad(`Nothing is saved yet. ${wrong === 1 ? 'One field needs' : `${wrong} fields need`} a look.`, errors);

  const result = code === null ? await createSeller(input, user) : await saveSeller(code, input, user);
  if (!result.ok) return bad(result.errors.form ?? 'Nothing is saved yet. One field needs a look.', result.errors);

  let message = code === null ? 'The seller is created.' : result.changes > 0 ? 'Saved.' : 'Nothing had changed.';
  let tone: SetupState['tone'] = 'good';
  const [seller] = await getDatabase().select({ id: sellers.id }).from(sellers).where(eq(sellers.code, result.code));
  if (intent === 'check_access') {
    try {
      await checkAdAccess(seller.id);
      message = 'The ad accounts are checked.';
    } catch (error) {
      message = (error as Error).message;
      tone = 'bad';
    }
  }
  // A new key is checked as soon as it is saved, so a wrong one shows at once.
  if (intent === 'check_connection' || input.shopify.secret) {
    await checkShopify(seller.id);
    const setup = await readSetup(result.code);
    const connected = setup?.shopify?.status === 'connected';
    message = `${message} ${connected ? 'Shopify is connected.' : setup?.shopify?.last_error ?? 'Shopify is not connected yet. Add its client ID and secret.'}`;
    if (!connected) tone = 'bad';
  }
  if (await goLiveWhenReady(result.code, user)) message += ' The first data pull has started.';
  await startWorkerIfAsked();
  revalidatePath('/team', 'layout');
  return { errors: {}, message, tone, saved: Date.now(), created: code === null ? result.code : undefined };
}

/** Queued pulls wait in the database. This only wakes the worker sooner. */
async function startWorkerIfAsked(): Promise<void> {
  const { rows } = await getDatabase().execute<{ waiting: boolean }>("select exists(select 1 from sync_runs where status = 'queued') as waiting");
  if (rows[0].waiting) startWorker();
}

export async function refreshAction(code: string): Promise<SetupState> {
  const user = await requireAdmin();
  if (process.env.PANEL_DEMO_TIME) return bad('The sample sellers have no live data to refresh.');
  const problem = await askForRefresh(code, user);
  if (problem) return bad(problem);
  startWorker();
  revalidatePath('/team', 'layout');
  return { errors: {}, message: 'The refresh has started. The numbers follow in a few minutes.', tone: 'good' };
}

export async function unlockAction(code: string): Promise<SetupState> {
  await unlockSeller(code, await requireAdmin());
  revalidatePath('/team', 'layout');
  return { errors: {}, message: 'The login is open again.', tone: 'good' };
}
