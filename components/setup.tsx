'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function UseSpreadsheetButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={busy} onClick={async () => {
      setBusy(true);
      const r = await fetch('/api/workspace/source', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: 'firstword' }) });
      if (r.ok) { router.push('/app/contacts'); router.refresh(); } else { setBusy(false); alert((await r.json().catch(() => ({}))).problems?.[0] ?? 'That didn’t work.'); }
    }}>{busy ? 'Setting up…' : 'Use a spreadsheet'}</button>
  );
}
