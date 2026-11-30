'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function SmtpForm({ initial }: { initial: { email: string; host: string; port: number; imapHost: string; imapPort: number } }) {
  const router = useRouter();
  const [email, setEmail] = useState(initial.email);
  const [username, setUsername] = useState(initial.email);   // browsers may auto-fill a saved login here; the notice below catches it
  const [userTouched, setUserTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  return (
    <form className="stack" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setMsg(null);
      const d = new FormData(e.currentTarget);
      const r = await fetch('/api/connections/smtp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, host: d.get('host'), port: Number(d.get('port')), password: d.get('password'), imapHost: d.get('imapHost'), imapPort: Number(d.get('imapPort')) }) });
      const data = await r.json().catch(() => ({}));
      setBusy(false);
      if (!r.ok) { setMsg({ kind: 'error', text: data.problems?.[0] ?? 'That didn’t work. Check the settings and try again.' }); return; }
      setMsg({ kind: 'info', text: data.linkedSender ? 'Connected. Send yourself a test from the Team page.' : 'Connected. Note: this address doesn’t match a sender in this workspace yet.' });
      router.push('/app/team'); router.refresh();
    }}>
      <label className="field"><span><strong>Your email address</strong></span>
        <input className="input" type="email" required value={email} onChange={e => { setEmail(e.target.value); if (!userTouched) setUsername(e.target.value); }} /></label>
      <div className="row-inline" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: 3 }}><span><strong>Outgoing (SMTP) server</strong></span>
          <input className="input" name="host" required defaultValue={initial.host} placeholder="smtp.yourprovider.com" autoCapitalize="none" spellCheck={false} /></label>
        <label className="field" style={{ flex: 1 }}><span><strong>Port</strong></span>
          <select className="input" name="port" defaultValue={String(initial.port)}>
            <option value="465">465 (SSL)</option><option value="587">587 (STARTTLS)</option><option value="2525">2525</option>
          </select></label>
      </div>
      <label className="field"><span><strong>Username</strong></span>
        <input className="input" name="mailbox-login" required value={username} onChange={e => { setUsername(e.target.value); setUserTouched(true); }} autoComplete="off" data-1p-ignore data-lpignore="true" autoCapitalize="none" spellCheck={false} /></label>
      {username.trim() && email.trim() && username.trim().toLowerCase() !== email.trim().toLowerCase() && (
        <p className="notice notice-info">The username is usually the same as your email address ({email.trim()}). If your browser filled in a different login, change it, and type this mailbox’s own password below.</p>)}
      <label className="field"><span><strong>Password</strong></span>
        <input className="input" name="password" type="password" required autoComplete="new-password" data-1p-ignore data-lpignore="true" /></label>
      <p className="hint" style={{ margin: 0 }}>The password for this mailbox at your email provider (the one you use for its webmail), not your Firstword or Google password.</p>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend><strong>Stop sequences when people reply</strong></legend>
        <p className="hint" style={{ margin: 0 }}>Add your incoming (IMAP) server and Firstword checks your inbox every few minutes for replies to its emails. It only looks at new messages’ headers, never their content. Leave it empty to skip.</p>
        <div className="row-inline" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 3 }}><span><strong>Incoming (IMAP) server</strong></span>
            <input className="input" name="imapHost" defaultValue={initial.imapHost} placeholder="imap.yourprovider.com" autoCapitalize="none" spellCheck={false} /></label>
          <label className="field" style={{ flex: 1 }}><span><strong>Port</strong></span>
            <select className="input" name="imapPort" defaultValue={String(initial.imapPort)}><option value="993">993 (SSL)</option><option value="143">143 (STARTTLS)</option></select></label>
        </div>
      </fieldset>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
      <div><button className="btn btn-primary btn-auto" disabled={busy}>{busy ? 'Checking with your provider…' : 'Connect'}</button></div>
    </form>
  );
}
