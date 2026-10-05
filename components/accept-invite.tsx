'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

export function AcceptInvite({ id, organizationId }: { id: string; organizationId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="stack">
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        const { error } = await authClient.organization.acceptInvitation({ invitationId: id });
        if (error) { setBusy(false); setError(error.message || 'Couldn’t accept the invitation.'); return; }
        await authClient.organization.setActive({ organizationId });
        router.push('/app'); router.refresh();
      }}>{busy ? 'Joining…' : 'Accept and join'}</button>
    </div>
  );
}
