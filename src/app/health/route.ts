/** For the host's own check that the app is up. It does not touch the database, so the database can sleep. */
export const dynamic = 'force-dynamic';
export const GET = () => new Response('ok', { headers: { 'cache-control': 'no-store' } });
