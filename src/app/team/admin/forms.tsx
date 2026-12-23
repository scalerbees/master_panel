'use client';
import { type ReactNode, useActionState, useRef, useState } from 'react';
import { box, Field, smallButton } from '../../../components/fields.tsx';
import { goldButton } from '../../../components/parts.tsx';
import { addTeamAction, type AdminState, changeTeamAction, saveStatusAction } from './actions.ts';

function Answer({ state }: { state: AdminState }) {
  return <p role="status" className={`text-sm font-semibold ${state.error ? 'text-loss' : 'text-health-ok'}`}>{state.error ?? state.done}</p>;
}

/** Keeps what was typed when something is wrong, and empties the form when it is saved. */
function SmallForm({ action, className, children }: { action: (before: AdminState, form: FormData) => Promise<AdminState>; className: string; children: (waiting: boolean, answer: ReactNode) => ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, run, waiting] = useActionState(async (before: AdminState, data: FormData) => {
    const next = await action(before, data);
    if (!next.error) form.current?.reset();
    return next;
  }, {});
  return (
    <form ref={form} className={className} action={run} onReset={(event) => { if (state.error) event.preventDefault(); }}>{children(waiting, <Answer state={state} />)}</form>
  );
}

const roles = [['team', 'Team member: sees every seller'], ['admin', 'Team admin: also changes setup and logins']];

export function AddTeamForm() {
  return (
    <SmallForm action={addTeamAction} className="flex flex-col gap-5">
      {(waiting, answer) => (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))] gap-x-6 gap-y-5">
            <Field label="Name" name="name" required autoComplete="off" />
            <Field label="E-mail" name="email" type="email" required autoComplete="off" />
            <Field label="First password" name="password" required minLength={10} autoComplete="off" spellCheck={false} note="At least 10 characters. Nobody can look it up later." />
            <div>
              <label htmlFor="role" className="mb-2 block text-sm font-bold">Can do</label>
              <select id="role" name="role" className={`${box} min-h-[52px] border-line-2`}>{roles.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4"><button type="submit" disabled={waiting} className={goldButton}>Add team member</button>{answer}</div>
        </>
      )}
    </SmallForm>
  );
}

export function TeamButtons({ id, name, role, status, locked, self }: { id: number; name: string; role: string; status: string; locked: boolean; self: boolean }) {
  const [password, setPassword] = useState(false);
  return (
    <SmallForm action={changeTeamAction.bind(null, id)} className="flex flex-wrap items-center gap-2">
      {(waiting, answer) => (
        <>
          {password ? (
            <>
              <input name="password" aria-label={`New password for ${name}`} placeholder="New password" minLength={10} autoFocus autoComplete="off" spellCheck={false} className="min-h-11 w-44 rounded-field border border-line-2 px-3 text-[15px] font-medium" />
              <button type="submit" name="what" value="password" disabled={waiting} className={smallButton}>Save</button>
              <button type="button" className={smallButton} onClick={() => setPassword(false)}>Cancel</button>
            </>
          ) : (
            <>
              {locked && <button type="submit" name="what" value="unlock" disabled={waiting} className={smallButton}>Unlock</button>}
              <button type="button" className={smallButton} onClick={() => setPassword(true)}>New password</button>
              {!self && <button type="submit" name="what" value={role === 'admin' ? 'make_team' : 'make_admin'} disabled={waiting} className={smallButton}>{role === 'admin' ? 'Make team member' : 'Make admin'}</button>}
              {!self && <button type="submit" name="what" value={status === 'active' ? 'switch_off' : 'switch_on'} disabled={waiting} className={smallButton}>{status === 'active' ? 'Switch off' : 'Switch on'}</button>}
            </>
          )}
          {answer}
        </>
      )}
    </SmallForm>
  );
}

const STATES = [['in_transit', 'In transit'], ['delivered', 'Delivered'], ['rto', 'RTO'], ['lost', 'Lost'], ['awb_cancelled', 'AWB cancelled']];

export function StatusForm({ unknown }: { unknown: string[] }) {
  return (
    <SmallForm action={saveStatusAction} className="flex flex-col gap-4">
      {(waiting, answer) => (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))] items-end gap-x-6 gap-y-5">
            <Field label="Status, as AiShyp writes it" name="source_status" required autoComplete="off" list="unknown-statuses" />
            <datalist id="unknown-statuses">{unknown.map((status) => <option key={status} value={status} />)}</datalist>
            <div>
              <label htmlFor="state" className="mb-2 block text-sm font-bold">Counts as</label>
              <select id="state" name="state" className={`${box} min-h-[52px] border-line-2`}>{STATES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
            </div>
            <label className="flex min-h-[52px] cursor-pointer items-center gap-3 font-medium"><input type="checkbox" name="is_final" className="size-5 accent-ink" />Final, stop checking the parcel</label>
          </div>
          <div className="flex flex-wrap items-center gap-4"><button type="submit" disabled={waiting} className={smallButton}>Save status</button>{answer}</div>
        </>
      )}
    </SmallForm>
  );
}
