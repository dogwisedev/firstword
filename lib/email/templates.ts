// lib/email/templates.ts — plain, short emails. Text first; HTML mirrors it.
import type { Email } from './send';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function layout(paragraphs: string[], button: { label: string; url: string }): string {
  const ps = paragraphs.map(p => `<p style="margin:0 0 16px">${esc(p)}</p>`).join('');
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#F7F8F6;font-family:Arial,Helvetica,sans-serif;color:#18212B;font-size:16px;line-height:1.5">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #D9DEDA;border-radius:12px;padding:32px">
<p style="margin:0 0 24px;font-weight:bold;font-size:18px">Firstword</p>${ps}
<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#1F7A5C;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${esc(button.label)}</a></p>
<p style="margin:0;color:#5C6773;font-size:14px">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${esc(button.url)}</span></p>
</div></body></html>`;
}

export function verifyEmail(to: string, url: string): Email {
  const lines = ['Confirm your email address to finish creating your Firstword account.', 'The link expires in 1 hour.'];
  return {
    to, subject: 'Confirm your email for Firstword',
    text: `${lines.join('\n\n')}\n\n${url}\n\nIf you didn't create an account, ignore this email.`,
    html: layout([...lines, "If you didn't create an account, ignore this email."], { label: 'Confirm email', url }),
  };
}

export function invite(to: string, o: { inviter: string; workspace: string; url: string; role: string }): Email {
  const lines = [`${o.inviter} invited you to join ${o.workspace} on Firstword as ${o.role === 'admin' ? 'an admin' : 'a team member'}.`, 'The invitation expires in 7 days.'];
  return {
    to, subject: `${o.inviter} invited you to ${o.workspace} on Firstword`,
    text: `${lines.join('\n\n')}\n\n${o.url}\n\nIf you weren't expecting this, ignore this email.`,
    html: layout([...lines, "If you weren't expecting this, ignore this email."], { label: 'Accept invitation', url: o.url }),
  };
}

export function resetPassword(to: string, url: string): Email {
  const lines = ['Someone asked to reset the password for your Firstword account.', 'The link expires in 1 hour.'];
  return {
    to, subject: 'Reset your Firstword password',
    text: `${lines.join('\n\n')}\n\n${url}\n\nIf it wasn't you, ignore this email. Your password stays the same.`,
    html: layout([...lines, "If it wasn't you, ignore this email. Your password stays the same."], { label: 'Set a new password', url }),
  };
}
