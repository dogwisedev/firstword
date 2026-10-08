// The marketing site (firstword.io). app.firstword.io/ goes straight to the app (see proxy.ts).
import { headers } from 'next/headers';
import { SiteFooter, SiteHeader } from '@/components/site/chrome';
import { HeroRace } from '@/components/site/hero-race';
import { EmailDemo, Pricing, SheetDemo } from '@/components/site/demos';
import { SequenceDemo } from '@/components/site/sequence-demo';
import { currencyFor } from '@/lib/marketing/pricing';
import './site.css';

export const metadata = {
  title: 'Firstword: be the first word every lead hears',
  description: 'Firstword answers new leads within a minute from your own email and number, then follows up automatically until they reply. For one-person businesses and sales teams alike.',
};

const FAQ = [
  ['Do I need a CRM?', 'No. If you have one, Firstword reads your contacts and deals from it and logs every message on the customer’s record. If you don’t, upload the spreadsheet you already keep, or add people by hand, and Firstword keeps the list for you.'],
  ['Which email and texting services can I use?', 'Firstword connects to the email account you already use, so every message comes from you and replies land in your inbox. Texting from your business number is next, followed by WhatsApp and more email providers. If you need a particular one, tell us.'],
  ['What happens when someone replies?', 'Their follow-up stops straight away, so nobody gets an automatic message after answering you. The conversation is yours from there.'],
  ['Will my emails end up in spam?', 'Firstword sends like a person would: within the hours you choose, in each customer’s own time zone, at a steady pace, with new mailboxes starting at a low daily limit. It adds unsubscribe links for you and checks marketing emails for common spam triggers before they go out.'],
  ['Does it work for large teams?', 'Yes. Each person sends from their own inbox, with their own limits, and owners decide what gets switched on. Teams send thousands of messages a day across many senders. For more than 15 senders, talk to us about volume pricing.'],
  ['Is my data safe?', 'Your data is encrypted, kept separate from every other business, and never sold or used for advertising. Firstword can send email as you but can’t read your inbox. Our privacy policy has the details.'],
  ['Is there a contract?', 'No. Pay monthly or yearly and cancel any time. Your data is yours to export or delete whenever you like.'],
];

export default async function Site() {
  const h = await headers();
  const signup = `${(process.env.APP_URL ?? '').replace(/\/+$/, '')}/signup`;
  return (
    <div className="site">
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>Be the first word every lead hears.</h1>
            <p className="lede">Firstword answers new enquiries within a minute, from your own email and number, then follows up automatically until they reply. Then it steps aside and lets you close.</p>
            <div className="hero-cta">
              <a className="btn btn-primary btn-auto" href={signup}>Start your 14-day trial</a>
              <a className="btn btn-secondary btn-auto" href="#how">See how it works</a>
            </div>
            <figure className="hero-stat">
              <blockquote>Companies that reply to a lead within an hour are nearly <strong>7 times</strong> as likely to have a real conversation with them as companies that wait longer.</blockquote>
              <figcaption>Harvard Business Review, “The Short Life of Online Sales Leads”</figcaption>
            </figure>
          </div>
          <HeroRace />
        </section>

        <section id="how" className="how">
          <h2>Set it up once. It follows up every time.</h2>
          <ol className="how-steps">
            <li><h3>Bring your customers</h3><p>Connect your CRM, or upload the spreadsheet you already keep. Firstword tidies it as it comes in.</p></li>
            <li><h3>Connect how you reach them</h3><p>Your email account, and your texting number if you have one, so every message comes from you.</p></li>
            <li><h3>Write the follow-up</h3><p>A few emails or texts, spaced out, with each customer’s name and your booking link filled in.</p></li>
            <li><h3>Let it run</h3><p>New leads hear from you in a minute. Follow-ups go out in business hours, in their time zone. When they reply, it stops.</p></li>
          </ol>
        </section>

        <section className="seq">
          <div className="seq-copy">
            <h2>Follow-up that knows when to stop</h2>
            <p>Mix emails, texts and designed marketing emails, spaced however you like. Each one goes out in the customer’s own business hours. The moment they reply, the rest are cancelled, so the conversation is yours.</p>
            <p className="hint">Click a step to see the message, then see what happens when Dana replies.</p>
          </div>
          <SequenceDemo />
        </section>

        <section className="jewel">
          <div className="jewel-copy">
            <h2>From a prompt to a polished email in a minute</h2>
            <p>Ask your AI assistant for a marketing email, paste the HTML into Firstword, and send it to the right people. Firstword cleans the code, keeps your personal touches, checks it for spam triggers, and adds the legal footer for you.</p>
            <p className="hint">Or build one yourself in the drag-and-drop designer.</p>
          </div>
          <EmailDemo />
        </section>

        <section className="jewel jewel-flip">
          <div className="jewel-copy">
            <h2>Bring the spreadsheet you already have</h2>
            <p>Excel, CSV, a Google Sheet, or cells pasted straight in. Firstword finds the right columns, fixes the mess, merges duplicates, and shows you every change before saving anything.</p>
            <p>Add a <strong>Status</strong> column, and changing someone to “Quoted” starts their follow-up.</p>
          </div>
          <SheetDemo />
        </section>

        <section className="details">
          <h2>The details that make it work</h2>
          <dl>
            <div><dt>Built for volume</dt><dd>Thousands of messages a day across your whole team, each person sending from their own inbox at a pace that protects your reputation.</dd></div>
            <div><dt>Two versions, one winner</dt><dd>Test two subject lines or messages. Firstword splits leads evenly, shows which gets more replies, and keeps the winner with one click.</dd></div>
            <div><dt>Sent like a person would</dt><dd>Within your business hours, in each customer’s own time zone, with new mailboxes starting at a low daily limit.</dd></div>
            <div><dt>Every message on the record</dt><dd>With your CRM connected, each message is logged on the customer and the deal, so the whole team sees what went out.</dd></div>
            <div><dt>Unsubscribes handled</dt><dd>One-click unsubscribe in every email, honoured across every sequence, and your business address in marketing emails as the law requires.</dd></div>
            <div><dt>Reports you can trust</dt><dd>Sent, opened, clicked and replied, per sequence, step and version, with a live feed of everything that happened.</dd></div>
          </dl>
        </section>

        <section id="pricing" className="pricing">
          <h2>Simple pricing, from one person to a full sales floor</h2>
          <p className="lede">Every plan gets every feature. You choose by how many people send. Start free for 14 days.</p>
          <Pricing initial={currencyFor(h.get('x-vercel-ip-country'))} signupUrl={signup} />
        </section>

        <section className="faq">
          <h2>Questions people ask</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>

        <section className="closing">
          <h2>Your next customer is waiting to hear from someone. Make it you.</h2>
          <a className="btn btn-primary btn-auto" href={signup}>Start your 14-day trial</a>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
