'use client';
import { useActionState } from 'react';
import { signInAction, type SignInState } from './actions.ts';

const field = 'mt-2 min-h-[54px] w-full rounded-field border border-line-2 bg-white px-4 text-[17px] font-medium placeholder:text-muted';

export function SignInForm({ team }: { team: boolean }) {
  const [state, action, waiting] = useActionState<SignInState, FormData>(signInAction, {});
  return (
    <form action={action} className="flex flex-col gap-[22px]">
      <label className="block text-sm font-bold">
        {team ? 'E-mail' : 'Seller ID'}
        <input name="login" type={team ? 'email' : 'text'} autoComplete="username" required defaultValue={state.login} autoCapitalize="none" spellCheck={false}
          placeholder={team ? 'you@example.com' : 'For example SB-7K4M-2QXP'} className={field} />
      </label>
      <label className="block text-sm font-bold">
        Password
        <input name="password" type="password" autoComplete="current-password" required placeholder="Your password" className={field} />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[15px]">
        {!team && (
          <label className="flex min-h-11 items-center gap-2.5">
            <input name="keep" type="checkbox" className="size-5 accent-ink" />Keep me signed in
          </label>
        )}
        <a href="#help" className="py-3 leading-5 font-semibold underline hover:text-gold-text">Forgot password?</a>
      </div>
      {state.error && <p role="alert" className="rounded-field bg-loss/8 px-4 py-3 text-[15px] leading-normal text-loss">{state.error}</p>}
      <button type="submit" disabled={waiting}
        className="min-h-14 cursor-pointer rounded-pill bg-gold text-[17px] font-[650] hover:brightness-105 disabled:cursor-wait disabled:opacity-70">
        {waiting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
