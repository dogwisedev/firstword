import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/auth';
import { getSession } from '@/lib/auth/session';
import { CreateWorkspaceForm, OpenWorkspaceButton, LogOutButton } from '@/components/workspace-forms';

export const metadata = { title: 'Set up your workspace' };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await getSession();
  // A verification link that expired or was already used lands here with ?error=…
  if (!session) redirect((await searchParams).error ? '/login?expired=1' : '/login');
  const workspaces = await auth.api.listOrganizations({ headers: await headers() });

  return (
    <div className="auth-form">
      <header>
        <h1>{workspaces.length ? 'Choose a workspace' : 'Set up your workspace'}</h1>
        <p>
          {workspaces.length
            ? 'Open one of your workspaces, or create a new one for another business.'
            : 'A workspace holds your sequences, connections and team. Create one for your business.'}
        </p>
      </header>
      {workspaces.length > 0 && (
        <div className="choices">
          {workspaces.map(w => (
            <div className="choice" key={w.id}><strong>{w.name}</strong><OpenWorkspaceButton id={w.id} /></div>
          ))}
        </div>
      )}
      {workspaces.length > 0 && <h2>New workspace</h2>}
      <CreateWorkspaceForm />
      <p className="auth-foot">Signed in as {session.user.email}. <LogOutButton /></p>
    </div>
  );
}
