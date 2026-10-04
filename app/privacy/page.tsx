import Link from 'next/link';
import { Wordmark } from '@/components/wordmark';

export const metadata = { title: 'Privacy policy' };
const UPDATED = 'October 3, 2026';

export default function Privacy() {
  return (
    <main className="legal">
      <Wordmark />
      <h1>Privacy policy</h1>
      <p className="updated">Last updated {UPDATED}</p>
      <p>Firstword helps businesses follow up with their leads by email and text. This policy explains what data Firstword handles, why, and the choices you have. Questions: <a href="mailto:privacy@firstword.io">privacy@firstword.io</a>.</p>

      <h2>Who this covers</h2>
      <p>Our customers are businesses. When a business connects its tools to Firstword, we process its account data and the contact data in those tools on the business’s behalf. The business decides who it contacts and is responsible for having permission to contact them.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email address and password (stored as a secure hash), or your Google name and email if you sign in with Google.</li>
        <li><strong>Connected tools:</strong> access tokens for HubSpot, Quo and Gmail. These are encrypted before they’re stored.</li>
        <li><strong>CRM data:</strong> contact and deal details read from your HubSpot account, used to decide who enters a sequence and to fill in fields in messages.</li>
        <li><strong>Messages:</strong> the sequences, designs and messages you create, and a record of what was sent, opened, clicked or replied to.</li>
        <li><strong>Usage data:</strong> basic logs (such as IP address and browser) kept to run and secure the service.</li>
      </ul>

      <h2>Google user data</h2>
      <p>If you connect Gmail, Firstword asks for permission to <strong>send email on your behalf</strong>. We use it only to send the sequence emails you set up, from your own address. We do not read, store or analyze the contents of your mailbox.</p>
      <p>Firstword’s use and transfer of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements.
        We do not use Google user data for advertising, we do not sell it, we do not use it to train AI models, and people at Firstword do not read it unless you ask us to for support, it’s needed for security, or the law requires it.</p>
      <p>If you sign in with Google, we receive only your name, email address and profile picture.</p>

      <h2>How we use data</h2>
      <ul>
        <li>To run the sequences you set up: enrolling contacts, sending emails and texts, and stopping when someone replies or unsubscribes.</li>
        <li>To log sent messages on the contact’s HubSpot timeline.</li>
        <li>To keep the service secure, fix problems, and contact you about your account.</li>
      </ul>
      <p>We never sell personal data.</p>

      <h2>Who we share it with</h2>
      <p>Only the providers that run Firstword, under contracts that limit their use of the data: Vercel (hosting), Neon (database), Upstash (caching), Resend (account emails), Google (Gmail sending and sign-in), HubSpot and Quo (the tools you connect), and Stripe (billing). We may disclose data if the law requires it.</p>

      <h2>How long we keep it</h2>
      <p>We keep data while your workspace is active. Disconnecting a tool deletes its stored access tokens straight away. Deleting your workspace deletes its data within 30 days, except where we must keep records by law.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Disconnect HubSpot, Quo or Gmail at any time in Firstword. You can also remove Firstword’s Gmail access at <a href="https://myaccount.google.com/permissions" rel="noopener">myaccount.google.com/permissions</a>.</li>
        <li>Ask us to access, correct, export or delete your data: <a href="mailto:privacy@firstword.io">privacy@firstword.io</a>.</li>
        <li>People who receive emails or texts sent with Firstword can unsubscribe through the link in any marketing email or by replying STOP to a text. They can also contact the business that sent it.</li>
      </ul>

      <h2>Security</h2>
      <p>Data is encrypted in transit, and connection tokens are encrypted at rest. Access to production systems is limited to the people who need it.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we’ll email workspace owners before it takes effect.</p>
    </main>
  );
}
