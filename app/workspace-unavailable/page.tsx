import { LogOutButton } from '@/components/workspace-forms';

export const metadata = { title: 'Workspace unavailable' };

export default function WorkspaceUnavailable() {
  return (
    <main className="page">
      <header>
        <h1>This workspace is paused</h1>
        <p>Sending and editing are switched off for this workspace. Contact support to turn it back on.</p>
      </header>
      <p><LogOutButton /></p>
    </main>
  );
}
