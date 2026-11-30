'use client';
// The sign-up, log-in and password forms. Each one calls Better Auth from the browser
// and turns its error codes into instructions the person can act on.
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { authClient } from '@/lib/auth/client';
import { GoogleButton } from './google-button';

const MIN_PASSWORD = 10;

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: (data: FormData) => Promise<void>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await fn(new FormData(e.currentTarget)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}

const val = (d: FormData, k: string) => String(d.get(k) ?? '').trim();

function ErrorNotice({ error }: { error: string | null }) {
  return error ? <p className="notice notice-error" role="alert">{error}</p> : null;
}

export function SignupForm({ google, invite, email: presetEmail }: { google: boolean; invite?: string; email?: string }) {
  const after = invite ? `/invite/${invite}` : '/onboarding';
  const router = useRouter();
  const { busy, error, run } = useSubmit();
  const submit = run(async d => {
    const email = val(d, 'email');
    const password = String(d.get('password') ?? '');
    if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters for your password.`);
    const { error } = await authClient.signUp.email({ name: val(d, 'name'), email, password, callbackURL: after });
    if (error?.code?.startsWith('USER_ALREADY_EXISTS')) throw new Error('You already have an account with this email. Log in, or reset your password if you’ve forgotten it.');
    if (error?.status === 429) throw new Error('Too many attempts. Wait a minute, then try again.');
    if (error) throw new Error(error.message || 'Could not create the account. Try again.');
    router.push(`/check-email?email=${encodeURIComponent(email)}${invite ? `&invite=${invite}` : ''}`);
  });

  return (
    <div className="stack">
      {google && <><GoogleButton label="Sign up with Google" callbackURL={invite ? after : undefined} /><div className="or">or</div></>}
      <form className="stack" onSubmit={submit} noValidate={false}>
        <div className="field"><label htmlFor="name">Your name</label>
          <input className="input" id="name" name="name" autoComplete="name" required maxLength={100} /></div>
        <div className="field"><label htmlFor="email">Work email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required defaultValue={presetEmail} /></div>
        <div className="field"><label htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} />
          <span className="hint">At least {MIN_PASSWORD} characters.</span></div>
        <ErrorNotice error={error} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="hint">By creating an account you agree to the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.</p>
      </form>
    </div>
  );
}

export function LoginForm({ google, notice, invite, email: presetEmail, next }: { google: boolean; notice?: string; invite?: string; email?: string; next?: string }) {
  const after = invite ? `/invite/${invite}` : next ?? '/app';
  const router = useRouter();
  const { busy, error, run } = useSubmit();
  const submit = run(async d => {
    const email = val(d, 'email');
    const { error } = await authClient.signIn.email({ email, password: String(d.get('password') ?? '') });
    if (error?.code === 'EMAIL_NOT_VERIFIED') {
      router.push(`/check-email?email=${encodeURIComponent(email)}&resent=1`);
      return;
    }
    if (error?.status === 429) throw new Error('Too many attempts. Wait a minute, then try again.');
    if (error) throw new Error('That email and password don’t match. Check them, or reset your password.');
    router.push(after);
    router.refresh();
  });

  return (
    <div className="stack">
      {notice && <p className="notice notice-info" role="status">{notice}</p>}
      {google && <><GoogleButton callbackURL={invite || next ? after : undefined} /><div className="or">or</div></>}
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required defaultValue={presetEmail} /></div>
        <div className="field"><label htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required /></div>
        <ErrorNotice error={error} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <Link href="/forgot-password" className="auth-foot">Forgot your password?</Link>
    </div>
  );
}

export function ResendVerification({ email, callbackURL = '/onboarding' }: { email: string; callbackURL?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  if (!email) return null;
  return (
    <div className="stack">
      {state === 'sent' && <p className="notice notice-info" role="status">Sent. Check your inbox again.</p>}
      {state === 'error' && <p className="notice notice-error" role="alert">Couldn&apos;t send it. Wait a minute, then try again.</p>}
      <button type="button" className="btn btn-secondary" disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          const { error } = await authClient.sendVerificationEmail({ email, callbackURL });
          setState(error ? 'error' : 'sent');
        }}>
        Send the link again
      </button>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useSubmit();
  const submit = run(async d => {
    const { error } = await authClient.requestPasswordReset({ email: val(d, 'email'), redirectTo: '/reset-password' });
    if (error?.status === 429) throw new Error('Too many requests. Wait a minute, then try again.');
    setSent(true);   // same message whether or not the account exists
  });
  if (sent) return <p className="notice notice-info" role="status">If there&apos;s an account for that email, a reset link is on its way. It expires in 1 hour.</p>;
  return (
    <form className="stack" onSubmit={submit}>
      <div className="field"><label htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required /></div>
      <ErrorNotice error={error} />
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { busy, error, run } = useSubmit();
  const submit = run(async d => {
    const password = String(d.get('password') ?? '');
    if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters for your password.`);
    if (password !== String(d.get('confirm') ?? '')) throw new Error('The two passwords don’t match.');
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (error) throw new Error('This reset link has expired or was already used. Request a new one.');
    router.push('/login?reset=1');
  });
  return (
    <form className="stack" onSubmit={submit}>
      <div className="field"><label htmlFor="password">New password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} />
        <span className="hint">At least {MIN_PASSWORD} characters.</span></div>
      <div className="field"><label htmlFor="confirm">Confirm new password</label>
        <input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" required /></div>
      <ErrorNotice error={error} />
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Set new password'}</button>
    </form>
  );
}
