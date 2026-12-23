import Link from 'next/link';
import { leaveSellerAction, openSellerAction } from '../app/team/actions.ts';
import type { SellerCard } from '../data/seller-pages.ts';
import { listSellers } from '../data/team-pages.ts';
import { PencilIcon } from './icons.tsx';
import { SellerSwitcher } from './seller-switcher.tsx';

/** The gold strip that shows a team member has a seller's panel open (A3). */
export async function ViewAsStrip({ seller, admin }: { seller: SellerCard; admin: boolean }) {
  const sellers = await listSellers();
  return (
    <aside aria-label="Team view" className="bg-gold text-ink">
      <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2 text-sm sm:px-8">
        <span className="font-bold">Team view</span>
        <span className="text-[#3d3415]">You are seeing this panel exactly as the seller sees it.</span>
        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2 sm:ml-auto">
          {admin && (
            <Link href={`/team/sellers/${seller.code}`} className="flex min-h-11 items-center gap-2 rounded-pill border border-ink/30 px-[18px] font-semibold hover:bg-white/30">
              <PencilIcon />Edit seller setup
            </Link>
          )}
          <SellerSwitcher current={{ code: seller.code, display_name: seller.display_name }} open={openSellerAction}
            sellers={sellers.map(({ code, display_name }) => ({ code, display_name }))} />
          <form action={leaveSellerAction}><button type="submit" className="min-h-11 cursor-pointer font-bold hover:underline">All sellers</button></form>
        </div>
      </div>
    </aside>
  );
}
