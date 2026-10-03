'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function NewSequenceButton({ label = 'New sequence' }: { label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-primary btn-auto" disabled={busy} onClick={async () => {
      setBusy(true);
      const res = await fetch('/api/sequences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Untitled sequence' }) });
      const data = await res.json().catch(() => ({}));
      setBusy(false);
      if (res.ok) { router.push(`/app/sequences/${data.id}`); router.refresh(); }
    }}>{busy ? 'Creating…' : label}</button>
  );
}
