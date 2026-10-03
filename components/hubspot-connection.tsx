'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function DisconnectHubSpotButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-secondary" disabled={busy}
      onClick={async () => {
        if (!confirm('Disconnect HubSpot? Sequences stop sending until you connect it again.')) return;
        setBusy(true);
        await fetch('/api/connections/hubspot/disconnect', { method: 'POST' });
        router.refresh();
        setBusy(false);
      }}>
      {busy ? 'Disconnecting…' : 'Disconnect'}
    </button>
  );
}
