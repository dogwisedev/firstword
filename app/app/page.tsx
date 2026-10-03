import { requireWorkspace } from '@/lib/auth/session';

export const metadata = { title: 'Home' };

export default async function AppHome() {
  const { user } = await requireWorkspace();
  const first = user.name?.split(' ')[0];
  return (
    <main className="page">
      <header>
        <h1>{first ? `Welcome, ${first}` : 'Welcome'}</h1>
        <p>Connect your tools to start your first sequence. HubSpot comes first: it&apos;s where your leads and deals live.</p>
      </header>
      <ol className="setup">
        <li>
          <h3>Connect HubSpot</h3>
          <p>Lets Firstword read contacts and deals, and log every message on the contact&apos;s timeline.</p>
          <button className="btn btn-secondary" disabled>Coming soon</button>
        </li>
        <li>
          <h3>Connect Quo</h3>
          <p>Sends texts from your team&apos;s Quo numbers.</p>
          <button className="btn btn-secondary" disabled>Coming soon</button>
        </li>
        <li>
          <h3>Connect your Gmail</h3>
          <p>Sends emails from your own address, so replies come straight to you.</p>
          <button className="btn btn-secondary" disabled>Coming soon</button>
        </li>
      </ol>
    </main>
  );
}
