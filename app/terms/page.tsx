import Link from 'next/link';
import { Wordmark } from '@/components/wordmark';

export const metadata = { title: 'Terms of service' };
const UPDATED = 'October 3, 2026';

export default function Terms() {
  return (
    <main className="legal">
      <Wordmark />
      <h1>Terms of service</h1>
      <p className="updated">Last updated {UPDATED}</p>
      <p>These terms apply when you or your business use Firstword. By creating an account you agree to them. Questions: <a href="mailto:support@firstword.io">support@firstword.io</a>.</p>

      <h2>Your account</h2>
      <p>Keep your login secure and tell us straight away if you think someone else has used it. You’re responsible for what happens in your workspace, including what your team members do.</p>

      <h2>Contacting people</h2>
      <p>You decide who Firstword contacts on your behalf, so you’re responsible for doing it lawfully. That means:</p>
      <ul>
        <li>Having permission to email and text the people in your sequences, as laws like CAN-SPAM, the TCPA and GDPR require where they apply.</li>
        <li>Honoring unsubscribes and STOP replies. Firstword stops sending to people who opt out, and you must not re-add them without new permission.</li>
        <li>Registering your texting numbers where carriers require it (for example, A2P 10DLC in the US) through your texting provider.</li>
        <li>Including accurate sender details. Firstword adds an unsubscribe link and your business address to marketing emails.</li>
      </ul>

      <h2>What you can’t do</h2>
      <ul>
        <li>Send spam, phishing, or anything deceptive, illegal or harmful.</li>
        <li>Contact purchased or scraped lists.</li>
        <li>Try to get around sending limits, or interfere with the service or other customers.</li>
      </ul>
      <p>We may pause sending or suspend a workspace that breaks these rules or puts the service, its sending reputation, or other customers at risk. We’ll tell you why unless the law prevents it.</p>

      <h2>Connected tools</h2>
      <p>HubSpot, Quo and Gmail are provided by other companies under their own terms. Firstword acts through the access you grant and can only do what that access allows.</p>

      <h2>Billing</h2>
      <p>Paid plans are billed monthly in advance through Stripe. You can cancel any time and keep access until the end of the paid month. Fees aren’t refundable except where the law requires.</p>

      <h2>Your data</h2>
      <p>You own your data. We use it only to provide Firstword, as described in our <Link href="/privacy">privacy policy</Link>.</p>

      <h2>Availability and liability</h2>
      <p>We work to keep Firstword running reliably, but it’s provided “as is”, without guarantees that it will always be available or error-free. To the extent the law allows, Firstword isn’t liable for indirect losses, and our total liability is limited to the fees you paid in the 12 months before the claim.</p>

      <h2>Changes</h2>
      <p>If we change these terms in a way that matters, we’ll email workspace owners before the changes take effect.</p>
    </main>
  );
}
