import Link from 'next/link';
import { ResendVerification } from '@/components/auth-forms';

export const metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const email = sp.email ?? '';
  return (
    <div className="auth-form">
      <header>
        <h1>Check your email</h1>
        <p>
          {sp.resent ? 'Confirm your email before logging in. ' : ''}
          We sent a link to {email ? <strong>{email}</strong> : 'your inbox'}. Open it to finish setting up your account.
        </p>
      </header>
      <ResendVerification email={email} callbackURL={sp.invite ? `/invite/${sp.invite}` : undefined} />
      <p className="auth-foot">Wrong address? <Link href="/signup">Sign up again</Link></p>
    </div>
  );
}
