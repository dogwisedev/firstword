'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

function slugFor(name: string): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'workspace';
  const suffix = crypto.getRandomValues(new Uint32Array(1))[0]!.toString(36).slice(0, 5);
  return `${base}-${suffix}`;
}

export function CreateWorkspaceForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (name.length < 2) { setError('Enter your business name.'); return; }
    setBusy(true); setError(null);
    let { error } = await authClient.organization.create({ name, slug: slugFor(name) });
    if (error?.code === 'ORGANIZATION_SLUG_ALREADY_TAKEN') ({ error } = await authClient.organization.create({ name, slug: slugFor(name) }));
    if (error) { setError('Couldn’t create the workspace. Try again.'); setBusy(false); return; }
    router.push('/app');
    router.refresh();
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="field"><label htmlFor="name">Business name</label>
        <input className="input" id="name" name="name" autoComplete="organization" required maxLength={80} />
        <span className="hint">Shown to your team. You can change it later.</span></div>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating workspace…' : 'Create workspace'}</button>
    </form>
  );
}

export function OpenWorkspaceButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-secondary" disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { error } = await authClient.organization.setActive({ organizationId: id });
        if (error) { setBusy(false); return; }
        router.push('/app');
        router.refresh();
      }}>
      Open
    </button>
  );
}

export function LogOutButton() {
  const router = useRouter();
  return (
    <button type="button" className="btn btn-quiet"
      onClick={async () => { await authClient.signOut(); router.push('/login'); router.refresh(); }}>
      Log out
    </button>
  );
}
