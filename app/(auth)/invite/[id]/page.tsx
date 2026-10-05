import Link from 'next/link';
import { getSession } from '@/lib/auth/session';
import { invitationForPage } from '@/lib/team/store';
import { AcceptInvite } from '@/components/accept-invite';
import { LogOutButton } from '@/components/workspace-forms';

export const metadata = { title: 'Join workspace' };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [inv, session] = await Promise.all([invitationForPage(id), getSession()]);
  const usable = inv && inv.status === 'pending' && inv.expiresAt > new Date();
  if (!usable) return (
    <div className="auth-form"><header><h1>This invitation can’t be used</h1>
      <p>It has expired, was cancelled, or has already been accepted. Ask the person who invited you to send a new one.</p></header>
      <Link className="btn btn-secondary" href="/login">Go to log in</Link></div>
  );
  const role = inv.role === 'admin' ? 'an admin' : 'a team member';
  const intro = <header><h1>Join {inv.workspace}</h1><p>{inv.inviter} invited <strong>{inv.email}</strong> to join as {role}.</p></header>;
  if (!session) return (
    <div className="auth-form">{intro}
      <Link className="btn btn-primary" href={`/signup?invite=${id}&email=${encodeURIComponent(inv.email)}`}>Create an account</Link>
      <Link className="btn btn-secondary" href={`/login?invite=${id}&email=${encodeURIComponent(inv.email)}`}>I already have an account</Link>
      <p className="hint">Use {inv.email}. The invitation only works for that address.</p>
    </div>
  );
  if (session.user.email.toLowerCase() !== inv.email.toLowerCase()) return (
    <div className="auth-form">{intro}
      <p className="notice notice-error">You’re logged in as {session.user.email}. Log out, then open the invitation link again and log in as {inv.email}.</p>
      <LogOutButton />
    </div>
  );
  return <div className="auth-form">{intro}<AcceptInvite id={id} organizationId={inv.organizationId} /></div>;
}
