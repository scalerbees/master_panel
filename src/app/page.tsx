import { redirect } from 'next/navigation';
import { currentUser, homeOf } from '../auth/current.ts';

export default async function StartPage() {
  const user = await currentUser();
  redirect(user ? homeOf(user) : '/login');
}
