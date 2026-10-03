import Link from 'next/link';
import { ResetPasswordForm } from '@/components/auth-forms';

export const metadata = { title: 'Set a new password' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const valid = sp.token && !sp.error;
  return (
    <div className="auth-form">
      <header>
        <h1>{valid ? 'Set a new password' : 'This link has expired'}</h1>
        {!valid && <p>Reset links work once and last 1 hour. Request a new one.</p>}
      </header>
      {valid ? <ResetPasswordForm token={sp.token!} /> : <Link className="btn btn-primary" href="/forgot-password">Request a new link</Link>}
    </div>
  );
}
