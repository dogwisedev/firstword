// Placeholder until the marketing site is built.
import Link from 'next/link';

export default function Home() {
  return (
    <main className="page">
      <header>
        <h1>Firstword</h1>
        <p>Follow up with every lead by email and text, from HubSpot and Quo, and stop the moment they reply.</p>
      </header>
      <p style={{ display: 'flex', gap: '1rem' }}>
        <Link className="btn btn-primary" href="/signup" style={{ width: 'auto' }}>Create an account</Link>
        <Link className="btn btn-secondary" href="/login" style={{ width: 'auto' }}>Log in</Link>
      </p>
      <p className="hint"><Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of service</Link></p>
    </main>
  );
}
