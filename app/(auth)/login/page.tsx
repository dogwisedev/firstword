import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { LoginForm } from '@/components/auth-forms';

export const metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // Only same-site paths, so the link can't send people to another website after login.
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : undefined;
  if (await getSession()) redirect(sp.invite ? `/invite/${sp.invite}` : next ?? '/app');
  const notice = sp.reset ? 'Password updated. Log in with your new password.'
    : sp.expired ? 'That link has expired or was already used. Log in and we’ll send you a new one if your email still needs confirming.' : undefined;
  return (
    <div className="auth-form">
      <header><h1>Log in to Firstword</h1></header>
      <LoginForm google={Boolean(process.env.GOOGLE_CLIENT_ID)} notice={notice} invite={sp.invite} email={sp.email} next={next} />
      <p className="auth-foot">New to Firstword? <Link href="/signup">Create an account</Link></p>
    </div>
  );
}
