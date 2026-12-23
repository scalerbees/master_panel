'use client';
// S7 Seller setup (SPEC.md section 9). One form: every button saves what is typed, and then does its own check.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { box, edge, Field, FieldNote, smallButton, StateChip } from '../../../components/fields.tsx';
import { ArrowIcon, CopyIcon, CrossIcon, LockIcon, PlusIcon, RefreshIcon, TickIcon } from '../../../components/icons.tsx';
import { Accent, goldButton } from '../../../components/parts.tsx';
import { Avatar } from '../../../components/seller-parts.tsx';
import type { FieldErrors } from '../../../data/setup-form.ts';
import type { Health } from '../../../lib/health.ts';
import { openSellerAction } from '../actions.ts';
import { refreshAction, setupAction, type SetupState, unlockAction } from './actions.ts';
import type { SetupView, Tile } from './view.ts';

const FORM = 'setup';
const PERMISSIONS = ['read_orders', 'read_all_orders', 'read_products', 'read_inventory'];
const SECTIONS: { id: string; name: string; fields: string[] }[] = [
  { id: 's1', name: 'Basic details', fields: ['display_name', 'first_name', 'last_name', 'email', 'contact_number', 'whatsapp_number', 'additional_login_number', 'custom_domain', 'description', 'picture'] },
  { id: 's2', name: 'Billing and GST', fields: ['gst_number', 'company_name', 'billing_address', 'pincode', 'city', 'state'] },
  { id: 's3', name: 'Marketing ad accounts', fields: ['ad_accounts'] },
  { id: 's4', name: 'Rates and commissions', fields: ['shipping_fee', 'shipping_fee_from', 'commission', 'commission_from'] },
  { id: 's5', name: 'Login', fields: ['password'] },
  { id: 's6', name: 'Store and shipping', fields: ['shopify_store', 'shopify_client_id', 'shopify_secret', 'aishyp_customer_code', 'went_live_on'] },
];

function needsLook(view: SetupView | null, errors: FieldErrors): boolean[] {
  return SECTIONS.map(({ id, fields }) => {
    if (fields.some((field) => errors[field])) return true;
    if (!view) return true;
    if (id === 's3') return view.accounts.length === 0 || view.accounts.some((account) => account.tone !== 'ok');
    if (id === 's5') return view.login.tone !== 'ok';
    if (id === 's6') return view.shopify.tone !== 'ok' || !view.values.aishyp_customer_code;
    return false;
  });
}

function Section({ at, title, intro, action, children }: { at: number; title: string; intro: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={`s${at}`} aria-labelledby={`s${at}-h`} className="scroll-mt-6 rounded-card border border-line bg-white p-5 sm:p-7">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_320px] items-start gap-3.5">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-ink text-[15px] font-bold text-gold">{at}</span>
          <div>
            <h2 id={`s${at}-h`} className="text-[22px] leading-8 font-semibold tracking-[-0.02em]">{title}</h2>
            <p className="mt-1 max-w-[620px] text-[15px] leading-normal text-muted">{intro}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const grid = 'grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-x-6 gap-y-[22px]';

/** Makes any photo a small square, so nothing large is sent or stored. */
async function smallPicture(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 192;
  const side = Math.min(picture.width, picture.height);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, 192, 192);
  pen.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 192, 192);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function PictureField({ name, picture, error }: { name: string; picture: string | null; error?: string }) {
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const shown = typed === 'remove' ? null : typed || picture;
  return (
    <div className="col-span-full flex flex-wrap items-center gap-x-5 gap-y-4">
      <Avatar name={name || 'New seller'} picture={shown} size="size-14 text-xl" />
      <div className="min-w-0 flex-[1_1_220px]">
        <p className="text-sm font-bold">Profile picture <span className="text-[13px] font-medium text-muted">optional</span></p>
        <FieldNote error={error || problem}>Shown beside the seller’s name. Initials are used until one is added.</FieldNote>
      </div>
      <input type="hidden" name="picture" value={typed} />
      <input ref={file} type="file" accept="image/*" hidden aria-label="Profile picture file" onChange={async (event) => {
        const chosen = event.target.files?.[0];
        event.target.value = '';
        if (!chosen) return;
        try { setTyped(await smallPicture(chosen)); setProblem(''); } catch { setProblem('This picture could not be read. Use a PNG or JPEG.'); }
      }} />
      {shown && <button type="button" className={smallButton} onClick={() => setTyped(picture ? 'remove' : '')}>Remove</button>}
      <button type="button" className={smallButton} onClick={() => file.current?.click()}>Upload a picture</button>
    </div>
  );
}

function AdAccounts({ view, error }: { view: SetupView | null; error?: string }) {
  const next = useRef(0);
  const fresh = (id = '') => { next.current += 1; return { key: next.current, id }; };
  const [rows, setRows] = useState(() => (view && view.accounts.length > 0 ? view.accounts.map(({ id }, i) => ({ key: -1 - i, id })) : [{ key: 0, id: '' }]));
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-sm font-bold">Facebook ad accounts</p>
      {rows.map(({ key, id }, at) => {
        const saved = view?.accounts.find((account) => account.id === id);
        return (
          <div key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <label className={`flex min-h-[52px] max-w-[340px] min-w-0 flex-[1_1_240px] items-center gap-1.5 rounded-field border bg-white px-4 text-base font-medium focus-within:outline-2 focus-within:outline-ink ${edge(error)}`}>
              <span className="sr-only">Facebook ad account {at + 1}</span><span aria-hidden="true" className="text-muted">act_</span>
              <input name="ad_account" inputMode="numeric" value={id} onChange={(event) => setRows(rows.map((row) => (row.key === key ? { key, id: event.target.value } : row)))} className="min-w-0 flex-1 bg-transparent outline-none" />
            </label>
            <div className="flex min-w-0 flex-[1_1_240px] flex-wrap items-center gap-x-3 gap-y-1.5">
              {saved ? <><StateChip tone={saved.tone}>{saved.chip}</StateChip><span className="text-[13px] leading-[1.45] text-muted">{saved.note}</span></>
                : id && <><StateChip tone="look">Not checked yet</StateChip><span className="text-[13px] text-muted">Added just now. Press Check access.</span></>}
            </div>
            <button type="button" aria-label={`Remove ad account ${at + 1}`} onClick={() => setRows(rows.length === 1 ? [fresh()] : rows.filter((row) => row.key !== key))}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill text-muted hover:bg-paper hover:text-ink"><CrossIcon className="size-[18px]" /></button>
          </div>
        );
      })}
      <FieldNote error={error} />
      <button type="button" onClick={() => setRows([...rows, fresh()])} className="flex min-h-11 cursor-pointer items-center gap-2 self-start px-1.5 text-[15px] font-semibold hover:underline"><PlusIcon />Add an ad account</button>
    </div>
  );
}

function RateTile({ title, name, sign, tile, today, errors, button }: { title: string; name: string; sign: string; tile: Tile | null; today: string; errors: FieldErrors; button: ReactNode }) {
  const small = (error?: string) => `mt-1.5 min-h-11 w-full min-w-0 rounded-field border bg-white px-3 text-[15px] font-medium ${edge(error)}`;
  return (
    <div className="flex flex-col rounded-tile border border-line p-5">
      <p className="text-sm font-bold">{title}</p>
      {tile && <>
        <p className="mt-2.5 text-[40px] leading-none font-semibold tracking-[-0.03em]">{tile.value}</p>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-muted">{tile.note}</p>
        <p className="mt-2.5 min-h-7">{tile.next && <span className="inline-flex rounded-pill bg-gold-chip px-[11px] py-1 text-[13px] font-bold text-gold-chip-text">Next: {tile.next}</span>}</p>
      </>}
      <div className={`grid grid-cols-2 gap-2.5 ${tile ? 'mt-4 border-t border-line pt-4' : 'mt-3'}`}>
        <label className="min-w-0 text-[13px] font-bold text-muted">{tile ? 'New rate' : 'Rate'}<input name={name} inputMode="decimal" placeholder={sign} className={`${small(errors[name])} text-ink`} /></label>
        <label className="min-w-0 text-[13px] font-bold text-muted">Starts from<input name={`${name}_from`} type="date" min={tile ? today : undefined} className={`${small(errors[`${name}_from`])} text-ink`} /></label>
      </div>
      <FieldNote error={errors[name] ?? errors[`${name}_from`]}>{tile ? undefined : 'Leave the date empty to start on the went-live date.'}</FieldNote>
      {button}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className={smallButton} onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><CopyIcon />{copied ? 'Copied' : 'Copy'}</button>;
}

/** A value that is typed once and never shown again. */
function SecretField({ label, name, saved, note, error }: { label: string; name: string; saved: boolean; note: string; error?: string }) {
  const [replacing, setReplacing] = useState(!saved);
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-sm font-bold">{label}</label>
      <div className="flex flex-wrap items-center gap-2.5">
        {replacing
          ? <input id={name} name={name} type="password" autoComplete="off" autoFocus={saved} aria-invalid={error ? true : undefined} className={`${box} ${edge(error)} min-h-[52px] flex-[1_1_180px]`} />
          : <input id={name} type="text" readOnly value="••••••••••••••••" className="min-h-[52px] w-full flex-[1_1_180px] rounded-field border border-line bg-paper px-4 font-semibold" />}
        {saved && <button type="button" className={smallButton} onClick={() => setReplacing(!replacing)}>{replacing ? 'Keep the old one' : 'Replace'}</button>}
      </div>
      <FieldNote error={error}>{note}</FieldNote>
    </div>
  );
}

function SetupForm({ view, errors, busy, submit, now, act }: {
  view: SetupView | null; errors: FieldErrors; busy: string; submit: (intent: string, form: HTMLFormElement) => void; now: ReactNode; act: (what: 'refresh' | 'unlock') => void;
}) {
  const creating = !view;
  const value = (name: string) => ({ name, defaultValue: view?.values[name] ?? '', error: errors[name] });
  const [kind, setKind] = useState(view?.shopify.kind ?? 'client_credentials');
  const [newPassword, setNewPassword] = useState(creating);
  const [title, setTitle] = useState(view?.values.display_name ?? '');
  const keptSecret = Boolean(view?.shopify.has_secret && view.shopify.kind === kind);
  const rateButton = !creating && <button type="submit" value="save" disabled={busy !== ''} className={`${smallButton} mt-3.5 self-start`}>Add new rate</button>;
  return (
    <form id={FORM} noValidate className="flex min-w-0 flex-[999_1_640px] flex-col gap-6 max-lg:basis-full"
      onSubmit={(event) => {
        event.preventDefault();
        submit((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'save', event.currentTarget);
      }}>
      <Section at={1} title="Basic details" intro="Who the seller is and how to reach them.">
        <div className={grid}>
          <Field label="Display name" {...value('display_name')} onChange={(event) => setTitle(event.target.value)} note="Shown in the top bar, on All sellers and in exports." />
          <div>
            <p className="mb-2 text-sm font-bold">Seller ID</p>
            <p className="flex min-h-[52px] items-center justify-between rounded-field border border-line bg-paper px-4 font-semibold">{view?.code ?? <span className="font-medium text-muted">Made when you save</span>}<LockIcon className="size-4 text-muted" /></p>
            <FieldNote>Made by the panel. It is the login name and never changes.</FieldNote>
          </div>
          <Field label="First name" {...value('first_name')} autoComplete="off" />
          <Field label="Last name" optional {...value('last_name')} autoComplete="off" />
          <Field label="E-mail" type="email" {...value('email')} autoComplete="off" />
          <Field label="Contact number" type="tel" placeholder="+91" {...value('contact_number')} autoComplete="off" />
          <Field label="WhatsApp number" optional type="tel" placeholder="+91" {...value('whatsapp_number')} autoComplete="off" />
          <Field label="Additional login number" optional type="tel" placeholder="+91" {...value('additional_login_number')} autoComplete="off" note="Kept as a second contact. It does not sign anyone in." />
          <Field label="Custom domain" optional {...value('custom_domain')} />
          <fieldset>
            <legend className="mb-2 flex w-full items-baseline justify-between text-sm font-bold">Payment modes<span className="text-[13px] font-medium text-muted">optional</span></legend>
            <div className="flex flex-wrap gap-2">
              {[['online', 'Online'], ['cod', 'COD'], ['partial_cod', 'Partial COD']].map(([mode, text]) => (
                <label key={mode} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-pill border border-line-2 bg-white pr-4 pl-3 text-[15px] font-medium">
                  <input type="checkbox" name="payment_modes" value={mode} defaultChecked={view?.payment_modes.includes(mode)} className="size-5 accent-ink" />{text}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="col-span-full">
            <label htmlFor="description" className="mb-2 flex items-baseline justify-between text-sm font-bold">Description<span className="text-[13px] font-medium text-muted">optional</span></label>
            <textarea id="description" name="description" rows={2} defaultValue={view?.values.description} className={`${box} ${edge(errors.description)} min-h-[84px] resize-y py-3.5 leading-normal`} />
            <FieldNote error={errors.description} />
          </div>
          <PictureField name={title} picture={view?.picture ?? null} error={errors.picture} />
        </div>
      </Section>

      <Section at={2} title="Billing and GST" intro="Used on invoices from Scalerbees. Nothing else about the company is kept.">
        <div className={grid}>
          <Field label="GST number" {...value('gst_number')} note="15 characters." />
          <Field label="Company name" {...value('company_name')} />
          <Field label="Billing address" className="col-span-full" {...value('billing_address')} />
          <div className="col-span-full grid grid-cols-[repeat(auto-fit,minmax(min(190px,100%),1fr))] gap-x-6 gap-y-[22px]">
            <Field label="Pincode" inputMode="numeric" {...value('pincode')} /><Field label="Town or city" {...value('city')} /><Field label="State" {...value('state')} />
          </div>
        </div>
      </Section>

      <Section at={3} title="Marketing ad accounts" intro="The ad accounts whose spend lands in this seller’s P&L. Add as many as the seller runs."
        action={!creating && <button type="submit" value="check_access" disabled={busy !== ''} className={smallButton}><TickIcon />{busy === 'check_access' ? 'Checking…' : 'Check access'}</button>}>
        <AdAccounts view={view} error={errors.ad_accounts} />
        <div className="mt-[22px] flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-line pt-[22px]">
          <label htmlFor="google" className="text-sm font-bold">Google ad account</label>
          <input id="google" disabled placeholder="Customer ID" className="min-h-[52px] max-w-[240px] min-w-0 flex-[1_1_180px] rounded-field border border-line bg-paper px-4 font-medium" />
          <span className="rounded-pill bg-settled-chip px-3 py-[5px] text-[13px] font-bold">Later</span><span className="text-[13px] text-muted">Opens when Google Ads is connected.</span>
        </div>
        <p className="mt-5 max-w-[760px] text-sm leading-normal text-muted">Check access tests that Scalerbees can read each account’s spend. If it cannot, give access in Meta’s business settings and check again. All spend on these accounts counts as the seller’s cost, with GST added.</p>
      </Section>

      <Section at={4} title="Rates and commissions" intro="What the seller is charged. Set at onboarding, changed here when a rate changes.">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))] gap-4">
          <RateTile title="Flat shipping fee, per AWB" name="shipping_fee" sign="₹" tile={view?.shipping_fee ?? null} today={view?.today ?? ''} errors={errors} button={rateButton} />
          <RateTile title="Scalerbees commission, before GST" name="commission" sign="%" tile={view?.commission ?? null} today={view?.today ?? ''} errors={errors} button={rateButton} />
          <div className="rounded-tile border border-line bg-paper p-5">
            <p className="flex items-center gap-2 text-sm font-bold">GST rate <LockIcon className="size-4 text-muted" /></p>
            {view && <p className="mt-2.5 text-[40px] leading-none font-semibold tracking-[-0.03em]">{view.gst}</p>}
            <p className="mt-2.5 text-[13px] leading-[1.45] text-muted">The same for every seller. Added to ad spend and to the commission.</p>
          </div>
        </div>
        <p className="mt-4 max-w-[760px] text-sm leading-normal text-muted">A new rate applies to orders placed on or after its start date. Orders placed earlier keep the rate they had, so past weeks do not move.</p>
        {view && view.rates.length > 0 && <>
          <h3 className="mt-6 mb-3 text-base font-bold">Rate history</h3>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Rate history">
            <table className="w-full min-w-[720px] border-separate border-spacing-0 overflow-hidden rounded-tile border border-line text-left text-[15px]">
              <thead><tr className="text-[13px] text-muted">{['Rate', 'Value', 'From', 'To', 'Status', 'Set by'].map((name) => <th key={name} scope="col" className="border-b border-line-2 px-3 pt-3.5 pb-3 first:pl-5 last:pr-5">{name}</th>)}</tr></thead>
              <tbody>
                {view.rates.map((rate, at) => (
                  <tr key={`${rate.name}${rate.from}`} className={`[&>*]:px-3 [&>*]:py-3.5 ${at < view.rates.length - 1 ? '[&>*]:border-b [&>*]:border-line' : ''} ${rate.scheduled ? 'bg-gold-soft' : ''}`}>
                    <th scope="row" className="!pl-5 font-semibold">{rate.name}</th><td className="font-semibold">{rate.value}</td><td>{rate.from}</td><td>{rate.to}</td>
                    <td>{rate.scheduled ? <StateChip tone="look">Scheduled</StateChip> : rate.in_force ? <StateChip tone="ok">In force</StateChip> : <span className="text-muted">Ended</span>}</td>
                    <td className="!pr-5 text-muted">{rate.set_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>}
      </Section>

      <Section at={5} title="Login" intro="How the seller gets into their panel. Your team opens it from All sellers instead, under your own names.">
        <div className={grid}>
          {view && (
            <div>
              <p className="mb-2 text-sm font-bold">Signs in with</p>
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="flex min-h-[52px] flex-[1_1_180px] items-center justify-between rounded-field border border-line bg-paper px-4 font-semibold">{view.code}<LockIcon className="size-4 text-muted" /></p>
                <CopyButton text={view.code} />
              </div>
              <FieldNote>One login per seller. Capitals and dashes do not matter when signing in.</FieldNote>
            </div>
          )}
          <div>
            {newPassword
              ? <Field label={creating ? 'First password' : 'New password'} name="password" type="text" autoComplete="off" spellCheck={false} autoFocus={!creating} error={errors.password} />
              : <><p className="mb-2 text-sm font-bold">Password</p>
                <div className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2"><span className="font-medium">{view?.login.password_set}</span><button type="button" className={smallButton} onClick={() => setNewPassword(true)}>Set a new password</button></div></>}
            <FieldNote>{newPassword ? 'At least 10 characters. Note it down before you save: it is stored scrambled, so nobody can look it up. Give it to the seller directly.' : 'Stored scrambled, so nobody can look it up. Give a new one to the seller directly.'}</FieldNote>
          </div>
          {view && <>
            <div>
              <p className="mb-2 text-sm font-bold">Sign-in</p>
              <label className="flex min-h-[52px] cursor-pointer items-center gap-3 font-medium"><input type="checkbox" name="sign_in_allowed" defaultChecked={view.login.allowed} className="size-[22px] accent-ink" />{view.values.display_name} can sign in</label>
              <FieldNote>Untick to stop sign-in without deleting anything.</FieldNote>
            </div>
            <div>
              <p className="mb-2 text-sm font-bold">Status</p>
              <div className="flex min-h-[52px] flex-wrap items-center gap-x-3.5 gap-y-2">
                <StateChip tone={view.login.tone}>{view.login.chip}</StateChip><span className="text-[15px] text-muted">{view.login.last}</span>
                {view.login.locked && <button type="button" disabled={busy !== ''} className={smallButton} onClick={() => act('unlock')}>Unlock</button>}
              </div>
              <FieldNote>Five wrong passwords lock the login for 15 minutes. A locked login can be opened from here.</FieldNote>
            </div>
          </>}
        </div>
      </Section>

      <Section at={6} title="Store and shipping" intro="Where this seller’s orders and parcels come from.">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-6">
          <div className="flex flex-col gap-[22px]">
            <Field label="Shopify store" placeholder="my-store.myshopify.com" {...value('shopify_store')} spellCheck={false} autoCapitalize="none" />
            <fieldset>
              <legend className="mb-2 text-sm font-bold">Connect with</legend>
              <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-[26px] border border-line bg-paper p-1">
                {([['client_credentials', 'App client ID and secret'], ['existing_token', 'Existing app token']] as const).map(([one, text]) => (
                  <label key={one} className="flex min-h-11 cursor-pointer items-center rounded-pill px-[18px] text-sm font-semibold text-muted has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-gold-text">
                    <input type="radio" name="connect_with" value={one} checked={kind === one} onChange={() => setKind(one)} className="sr-only" />{text}
                  </label>
                ))}
              </div>
              {kind === 'existing_token' && <FieldNote>Only for a store with a custom app made in its admin before 1 January 2026.</FieldNote>}
            </fieldset>
            {kind === 'client_credentials' && <Field label="Client ID" {...value('shopify_client_id')} autoComplete="off" spellCheck={false} />}
            <SecretField key={kind} label={kind === 'client_credentials' ? 'Client secret' : 'App token'} name="shopify_secret" saved={keptSecret} error={errors.shopify_secret}
              note={`Typed once, then hidden. ${keptSecret ? view!.shopify.secret_saved : ''}`} />
          </div>
          <aside aria-label="How to connect a store" className="self-start rounded-tile bg-paper p-5">
            <h3 className="text-[15px] font-bold">Connecting a store</h3>
            <ol className="mt-3.5 flex flex-col gap-3 text-sm leading-[1.45]">
              {['Open the seller’s Shopify with a staff login that has the App developer role, or sit with the store owner.',
                `In the developer dashboard, create an app with four read permissions (${PERMISSIONS.join(', ')}), and release it. In its Settings, also ask for Protected customer data access with the address field.`,
                'Install the app on the store.', 'Paste its Client ID and Client secret here, then check the connection.'].map((step, at) => (
                <li key={step} className="flex gap-3"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-pill border border-line-2 bg-white text-[13px] font-bold">{at + 1}</span><span className="min-w-0 break-words">{step}</span></li>
              ))}
            </ol>
          </aside>
        </div>
        {view && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-tile bg-paper px-5 py-4">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><StateChip tone={view.shopify.tone}>{view.shopify.chip}</StateChip><span className="min-w-0 text-sm text-muted">{view.shopify.note}</span></div>
              {view.shopify.permissions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {PERMISSIONS.map((name) => {
                    const granted = view.shopify.permissions.includes(name) || view.shopify.permissions.includes(name.replace('read_', 'write_'));
                    return <span key={name} className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-white py-1 pr-2.5 pl-2 text-[13px] font-semibold">
                      {granted ? <TickIcon className="size-3.5 text-health-ok" /> : <CrossIcon className="size-3.5 text-health-failed" />}{name}{!granted && ' missing'}</span>;
                  })}
                </div>
              )}
            </div>
            <button type="submit" value="check_connection" disabled={busy !== ''} className={smallButton}><TickIcon />{busy === 'check_connection' ? 'Checking…' : 'Check connection'}</button>
          </div>
        )}
        <div className={`mt-6 border-t border-line pt-6 ${grid}`}>
          <Field label="AiShyp customer code" {...value('aishyp_customer_code')} autoComplete="off" note="One AiShyp account per seller. The first data pull starts once Shopify is connected and this is filled in." />
          <Field label="Went live on" type="date" {...value('went_live_on')} note="History starts on this date." />
        </div>
        {view && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="flex-[1_1_320px] text-sm text-muted">{now} Saving a connected store with an AiShyp code starts the first pull.</p>
            <button type="button" disabled={busy !== ''} className={smallButton} onClick={() => act('refresh')}><RefreshIcon />Refresh now</button>
          </div>
        )}
      </Section>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-card border border-line bg-white px-5 py-5 sm:px-7">
        <p className="flex-[1_1_280px] text-sm leading-normal text-muted">Every change is saved with your name and the time, and shows in the audit log as made for {title || 'this seller'}.</p>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/team" className={`${smallButton} min-h-[52px] px-[22px] text-[15px]`}>Cancel</Link>
          <button type="submit" value="save" disabled={busy !== ''} className={`${goldButton} disabled:opacity-60`}>{busy === 'save' ? 'Saving…' : creating ? 'Create seller' : 'Save changes'}</button>
        </div>
      </div>
    </form>
  );
}

export function SetupScreen({ view, health, refreshed }: { view: SetupView | null; health: Health | null; refreshed: string }) {
  const [state, setState] = useState<SetupState>({ errors: {} });
  const [busy, setBusy] = useState('');
  const [, start] = useTransition();
  const router = useRouter();
  const look = needsLook(view, state.errors);
  useEffect(() => {
    const first = SECTIONS.flatMap((section) => section.fields).find((field) => state.errors[field]);
    if (first) (document.querySelector<HTMLElement>(`[name="${first === 'ad_accounts' ? 'ad_account' : first}"]`))?.focus();
  }, [state]);

  const run = (what: string, work: () => Promise<SetupState>) => {
    setBusy(what);
    start(async () => {
      try {
        const next = await work();
        setState(next);
        if (next.created) router.replace(`/team/sellers/${next.created}?created=1`);
      } catch {
        setState({ errors: {}, message: 'The panel could not be reached. Check your connection and try again.', tone: 'bad' });
      }
      setBusy('');
    });
  };
  const name = view?.values.display_name;

  return (
    <>
      <section className="bg-ink bg-[radial-gradient(70%_120%_at_88%_0%,rgba(233,188,85,.15),transparent_60%)] text-white">
        <div className="mx-auto flex max-w-page flex-wrap items-end justify-between gap-x-10 gap-y-6 px-5 pt-9 pb-8 sm:px-8 sm:pt-11">
          <div className="min-w-0 flex-[1_1_520px] max-sm:basis-full">
            <p className="text-sm font-bold tracking-[0.08em] text-gold uppercase">Scalerbees team · {view ? 'Seller setup' : 'Add seller'}</p>
            <h1 className="mt-3.5 text-[clamp(36px,4.2vw,52px)] leading-[1.05] font-semibold tracking-[-0.035em]">{view ? <>One seller, <Accent>every detail.</Accent></> : <>A new seller, <Accent>set up once.</Accent></>}</h1>
            <p className="mt-3.5 max-w-[640px] text-[17px] leading-normal text-on-dark">Who to reach, what they are charged, and where their numbers come from. {view ? 'Fill it in once at onboarding; change it here when something changes.' : 'The ad account, the Shopify keys and the AiShyp code can also be added later.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {view && (
              <form action={openSellerAction}>
                <button name="code" value={view.code} type="submit" className="flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-pill border border-white/13 bg-ink-2 px-[22px] text-[15px] font-semibold hover:brightness-125">Open panel <ArrowIcon /></button>
              </form>
            )}
            <button type="submit" form={FORM} value="save" disabled={busy !== ''} className={`${goldButton} disabled:opacity-60`}>{busy === 'save' ? 'Saving…' : view ? 'Save changes' : 'Create seller'}</button>
          </div>
        </div>
        {view && (
          <div className="mx-auto max-w-page px-5 pb-10 sm:px-8">
            <div className="flex flex-wrap items-center gap-x-7 gap-y-3.5 rounded-card border border-white/13 bg-ink-2 px-[22px] py-[18px]">
              <Avatar name={name!} picture={view.picture} size="size-11 text-base" />
              <div><p className="text-lg font-semibold tracking-[-0.01em]">{name}</p><p className="mt-0.5 text-sm text-muted-on-dark">Seller ID {view.code}</p></div>
              <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm text-on-dark sm:ml-auto">
                <span><span className="text-muted-on-dark">Live since</span> {view.live_since}</span>
                {view.last_change && <span><span className="text-muted-on-dark">Last change</span> {view.last_change}</span>}
                {health && (health.level === 'ok'
                  ? <span className="inline-flex items-center gap-2"><TickIcon className="size-4 text-gold" />All sources up to date</span>
                  : <span className="inline-flex items-center gap-2 font-semibold text-gold"><span aria-hidden="true" className={`size-[9px] rounded-pill ${health.level === 'failed' ? 'bg-loss-on-dark' : 'bg-gold'}`} />{health.note}</span>)}
              </div>
            </div>
          </div>
        )}
      </section>
      <main className="mx-auto flex max-w-page flex-wrap items-start gap-x-8 gap-y-6 px-5 pt-8 pb-[72px] sm:px-8">
        <nav aria-label="Sections" className="flex min-w-0 flex-[0_1_264px] flex-col gap-1 max-lg:hidden lg:sticky lg:top-6">
          <p className="mb-2 ml-3 text-[13px] font-bold tracking-[0.08em] text-muted uppercase">Sections</p>
          {SECTIONS.map((section, at) => (
            <a key={section.id} href={`#${section.id}`} className="flex min-h-12 items-center gap-3 rounded-field px-3 text-[15px] font-medium hover:bg-white">
              <span aria-hidden="true" className="flex size-[26px] shrink-0 items-center justify-center rounded-pill border border-line-2 text-[13px] font-bold text-muted">{at + 1}</span>{section.name}
              {look[at] ? <span role="img" aria-label="Needs a look" className="mr-1 ml-auto size-[9px] rounded-pill bg-health-check" /> : <span role="img" aria-label="Complete" className="ml-auto text-health-ok"><TickIcon /></span>}
            </a>
          ))}
          <p className="mx-3 mt-4 text-[13px] leading-normal text-muted">A gold dot marks a section that needs a look. Sellers never see this page.</p>
        </nav>
        <SetupForm key={view?.version ?? 'new'} view={view} errors={state.errors} busy={busy} now={refreshed}
          submit={(intent, form) => { const data = new FormData(form); data.set('intent', intent); run(intent, () => setupAction(view?.code ?? null, state, data)); }}
          act={(what) => run(what, () => (what === 'refresh' ? refreshAction(view!.code) : unlockAction(view!.code)))} />
      </main>
      <p role="status" className={state.message ? `fixed right-4 bottom-4 left-4 z-30 mx-auto flex w-fit max-w-[640px] items-center gap-4 rounded-tile px-5 py-3.5 text-[15px] leading-normal font-semibold shadow-[0_24px_48px_-16px_rgba(14,42,32,.5)] ${state.tone === 'bad' ? 'bg-loss text-white' : 'bg-ink text-white'}` : 'sr-only'}>
        {state.message}
        {state.message && <button type="button" aria-label="Close this message" onClick={() => setState({ ...state, message: undefined })} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pill hover:bg-white/15"><CrossIcon /></button>}
      </p>
    </>
  );
}
