'use client';
import { goldButton } from '../components/parts.tsx';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-page px-5 py-24 sm:px-8">
      <h1 className="text-4xl font-semibold tracking-[-0.035em]">This page did not load.</h1>
      <p className="mt-4 mb-8 max-w-[560px] text-[17px] leading-normal text-muted">Your numbers are safe. Try again in a minute, and tell your Scalerbees account manager if it keeps happening.</p>
      <button type="button" onClick={reset} className={goldButton}>Try again</button>
    </main>
  );
}
