export default function Loading() {
  return (
    <div role="status" className="min-h-screen">
      <div className="h-[74px] bg-ink" />
      <div className="flex h-56 items-center border-t border-white/13 bg-ink px-5 text-on-dark sm:px-8">
        <p className="mx-auto w-full max-w-page">Loading your numbers…</p>
      </div>
    </div>
  );
}
