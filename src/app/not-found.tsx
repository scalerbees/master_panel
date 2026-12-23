import Link from 'next/link';
import { goldButton } from '../components/parts.tsx';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-page px-5 py-24 sm:px-8">
      <h1 className="text-4xl font-semibold tracking-[-0.035em]">This page does not exist.</h1>
      <p className="mt-4 mb-8 text-[17px] text-muted">The address may be mistyped, or the page was moved.</p>
      <Link href="/" className={goldButton}>Go to your panel</Link>
    </main>
  );
}
