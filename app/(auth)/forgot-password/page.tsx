import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/auth-forms';

export const metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <div className="auth-form">
      <header>
        <h1>Reset your password</h1>
        <p>Enter the email you log in with and we&apos;ll send you a link to set a new password.</p>
      </header>
      <ForgotPasswordForm />
      <p className="auth-foot"><Link href="/login">Back to log in</Link></p>
    </div>
  );
}
