'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

async function act(base: string, body: Record<string, unknown>) {
  const r = await fetch(`${base}/act`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) alert(d.problems?.[0] ?? 'That didn’t work.');
  return r.ok ? d : null;
}

export function AccountActions({ base, tenantId, status, plan, paused }: { base: string; tenantId: string; status: string; plan: string; paused: boolean }) {
  const router = useRouter();
  const run = async (body: Record<string, unknown>) => { if (await act(base, { tenantId, ...body })) router.refresh(); };
  const ask = (q: string) => { const r = prompt(q); return r && r.trim().length >= 3 ? r.trim() : null; };
  return (
    <div className="row-inline">
      {paused
        ? <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => run({ action: 'resume_sending' })}>Resume sending</button>
        : <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => { const reason = ask('Pause all sending for this account. Why?'); if (reason) run({ action: 'pause_sending', reason }); }}>Pause sending</button>}
      {status === 'suspended'
        ? <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => run({ action: 'resume' })}>Unsuspend</button>
        : <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => { const reason = ask('Suspend this account? They lose access and nothing sends. Why?'); if (reason) run({ action: 'suspend', reason }); }}>Suspend</button>}
      <select className="input input-sm" value={plan} aria-label="Plan" onChange={e => run({ action: 'set_plan', plan: e.target.value })}>
        <option value="standard">Standard plan</option><option value="free">Free (comped)</option>
      </select>
    </div>
  );
}

export function LoginAs({ base, tenantId, userId, email }: { base: string; tenantId: string; userId: string; email: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-quiet" disabled={busy} onClick={async () => {
      const reason = prompt(`Log in as ${email} for up to an hour. This is recorded in their audit log.\n\nWhy?`);
      if (!reason || reason.trim().length < 3) return;
      setBusy(true);
      const d = await act(base, { action: 'impersonate', tenantId, userId, reason: reason.trim() });
      if (!d) { setBusy(false); return; }
      await authClient.organization.setActive({ organizationId: tenantId });
      location.href = '/app';
    }}>{busy ? 'Opening…' : 'Log in as'}</button>
  );
}

export function AddNote({ base, tenantId }: { base: string; tenantId: string }) {
  const router = useRouter();
  const [text, setText] = useState('');
  return (
    <div className="stack">
      <textarea className="input textarea" rows={3} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="E.g. Called on Oct 5, wants Outlook support" aria-label="Note" />
      <div><button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!text.trim()} onClick={async () => { if (await act(base, { action: 'note', tenantId, body: text })) { setText(''); router.refresh(); } }}>Add note</button></div>
    </div>
  );
}

/** Logs out, then sends you to log in and come back to `next`: a genuinely fresh login. */
export function FreshLogin({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-primary btn-auto" disabled={busy} onClick={async () => {
      setBusy(true);
      await authClient.signOut();
      location.href = `/login?next=${encodeURIComponent(next)}`;
    }}>{busy ? 'Logging out…' : 'Log in again'}</button>
  );
}

/** Shown across the app while a platform admin is logged in as a customer. */
export function ImpersonationBanner({ email }: { email: string }) {
  return (
    <div className="imp-banner" role="status">
      <span>You’re logged in as <strong>{email}</strong> from Backstage. Everything you do is recorded.</span>
      <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={async () => { await authClient.admin.stopImpersonating(); location.href = '/'; }}>Stop</button>
    </div>
  );
}
