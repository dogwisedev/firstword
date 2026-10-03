// lib/email/send.ts — the product's own emails (verification, password reset, invites).
// These go through Resend, never through a customer's mailbox.
//
// Without RESEND_API_KEY the email is written to the function log instead of sent, so
// sign-up can be tested before Resend is set up. /api/health shows email as "missing"
// until the key exists. Set the key before anyone other than you signs up.
import { waitUntil } from '@vercel/functions';

export type Email = { to: string; subject: string; text: string; html: string };

const FROM = () => process.env.EMAIL_FROM || 'Firstword <onboarding@resend.dev>';

async function deliver(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn(`[email] RESEND_API_KEY not set; not sent.\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM(), to: [email.to], subject: email.subject, text: email.text, html: email.html }),
  });
  if (!res.ok) console.error(`[email] Resend rejected the email to ${email.to}: ${res.status} ${await res.text()}`);
}

/**
 * Sends in the background. Callers don't await delivery: response time then doesn't
 * reveal whether an account exists, and waitUntil keeps the function alive until it's sent.
 */
export function sendEmail(email: Email): void {
  waitUntil(deliver(email).catch(err => console.error('[email] send failed', err)));
}
