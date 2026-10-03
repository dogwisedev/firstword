import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { SignupForm } from '@/components/auth-forms';

export const metadata = { title: 'Create your account' };

export default async function SignupPage() {
  if (await getSession()) redirect('/app');
  return (
    <div className="auth-form">
      <header>
        <h1>Create your account</h1>
        <p>Connect HubSpot and Quo, then follow up with every lead automatically.</p>
      </header>
      <SignupForm google={Boolean(process.env.GOOGLE_CLIENT_ID)} />
      <p className="auth-foot">Already have an account? <Link href="/login">Log in</Link></p>
    </div>
  );
}
