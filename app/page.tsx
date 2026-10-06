// The marketing site (firstword.io). app.firstword.io/ goes straight to the app (see proxy.ts).
import Link from 'next/link';
import { headers } from 'next/headers';
import { Wordmark } from '@/components/wordmark';
import { HeroThread } from '@/components/site/hero-thread';
import { EmailDemo, Pricing, SheetDemo } from '@/components/site/demos';
import { currencyFor } from '@/lib/marketing/pricing';
import './site.css';

export const metadata = {
  title: 'Firstword: follow up with every lead, by email and text',
  description: 'Firstword sends your follow-up emails and texts from your own Gmail and phone number, on your schedule, and stops the moment a customer replies. Works with HubSpot or a spreadsheet.',
};

const FAQ = [
  ['Do I need HubSpot?', 'No. If you use HubSpot, Firstword reads your contacts and deals from it and logs every email on the timeline. If you don’t, upload a spreadsheet or add people by hand, and Firstword keeps the list for you.'],
  ['Will emails come from my own address?', 'Yes. Each person connects their own Gmail, so emails come from them and replies land in their inbox. Firstword can only send; it can’t read your email.'],
  ['What happens when someone replies?', 'Their sequence stops, so they never get an automatic message after answering you. Text replies always stop a sequence; email replies do when your inbox is connected to HubSpot.'],
  ['Can I send texts?', 'Text messages from your Quo numbers are coming soon. Until then, sequences can mix email steps and marketing emails.'],
  ['Will this get my email flagged as spam?', 'Firstword sends at a human pace within the hours you choose, in each contact’s own time zone, warms up new mailboxes gradually, adds unsubscribe links for you, and checks marketing emails for spam triggers before they go out.'],
  ['Is there a contract?', 'No. Pay monthly or yearly and cancel any time. Your data is yours: export it or delete it whenever you like.'],
];

export default async function Site() {
  const h = await headers();
  const app = (process.env.APP_URL ?? '').replace(/\/+$/, '');
  const signup = `${app}/signup`;
  return (
    <div className="site">
      <header className="site-bar">
        <Wordmark href="/" />
        <nav aria-label="Site">
          <a href="#how">How it works</a><a href="#pricing">Pricing</a>
          <a href={`${app}/login`}>Log in</a>
          <a className="btn btn-primary btn-sm btn-auto" href={signup}>Start free trial</a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>Follow up with every lead. Stop the moment they reply.</h1>
            <p className="lede">Firstword sends your follow-up emails and texts from your own inbox and number, on the schedule you set, and steps aside as soon as a customer answers. You get the job; nobody gets pestered.</p>
            <div className="hero-cta">
              <a className="btn btn-primary btn-auto" href={signup}>Start your 14-day trial</a>
              <a className="btn btn-secondary btn-auto" href="#how">See how it works</a>
            </div>
            <p className="hint">Works with HubSpot, Gmail and a plain spreadsheet. Texts from Quo coming soon.</p>
          </div>
          <HeroThread />
        </section>

        <section id="how" className="how">
          <h2>Set it up once. It follows up every time.</h2>
          <ol className="how-steps">
            <li><h3>Bring your customers</h3><p>Connect HubSpot, or upload the spreadsheet you already keep. Firstword tidies it as it comes in.</p></li>
            <li><h3>Write the follow-up</h3><p>A few emails or texts, a day or two apart, with each customer’s name and your booking link filled in.</p></li>
            <li><h3>Choose who gets it</h3><p>Everyone new, or anyone you mark as “Quoted”. They join on their own, within five minutes.</p></li>
            <li><h3>Let it run</h3><p>Messages go out during business hours, in the customer’s time zone, from you. When they reply, it stops.</p></li>
          </ol>
        </section>

        <section className="jewel">
          <div className="jewel-copy">
            <h2>From an AI draft to a polished email in a minute</h2>
            <p>Ask ChatGPT or Claude for a marketing email, paste the HTML into Firstword, and send it to the right people. Firstword cleans the code, keeps your personal touches, checks it for spam triggers, and adds the legal footer for you.</p>
            <p className="hint">Or build one yourself in the drag-and-drop designer.</p>
          </div>
          <EmailDemo />
        </section>

        <section className="jewel jewel-flip">
          <div className="jewel-copy">
            <h2>Bring the spreadsheet you already have</h2>
            <p>Excel, CSV, a Google Sheet, or cells pasted straight from Excel. Firstword finds the right columns, fixes the mess, merges duplicates, and shows you every change before saving anything.</p>
            <p>Add a <strong>Status</strong> column, and changing someone to “Quoted” starts their follow-up.</p>
          </div>
          <SheetDemo />
        </section>

        <section className="details">
          <h2>The details that make it work</h2>
          <dl>
            <div><dt>Two versions, one winner</dt><dd>Test two subject lines or messages. Firstword splits contacts evenly, shows which gets more replies, and lets you keep the winner with one click.</dd></div>
            <div><dt>Sent like a person would</dt><dd>Within your business hours, in each contact’s own time zone, at a steady pace, with new mailboxes warmed up gradually.</dd></div>
            <div><dt>Every email on the record</dt><dd>With HubSpot, each email is logged on the contact and the deal, so your whole team sees what went out.</dd></div>
            <div><dt>Unsubscribes handled</dt><dd>One-click unsubscribe in every email, honoured across every sequence, and your address in every marketing email as the law requires.</dd></div>
            <div><dt>Reports you can trust</dt><dd>Sent, opened, clicked and replied, per sequence, per step and per version, with a live feed of everything that happened.</dd></div>
            <div><dt>Your team, your rules</dt><dd>Everyone sends from their own inbox. Owners and admins decide what gets switched on.</dd></div>
          </dl>
        </section>

        <section id="pricing" className="pricing">
          <h2>Simple pricing for real businesses</h2>
          <p className="lede">From one person following up on quotes to a team covering several locations. Start free for 14 days.</p>
          <Pricing initial={currencyFor(h.get('x-vercel-ip-country'))} signupUrl={signup} />
        </section>

        <section className="faq">
          <h2>Questions people ask</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>

        <section className="closing">
          <h2>Your next customer is waiting on a reply</h2>
          <a className="btn btn-primary btn-auto" href={signup}>Start your 14-day trial</a>
        </section>
      </main>

      <footer className="site-foot">
        <Wordmark href="/" />
        <nav aria-label="Legal"><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of service</Link><a href="mailto:hello@firstword.io">hello@firstword.io</a></nav>
        <p className="hint">© {new Date().getFullYear()} Firstword</p>
      </footer>
    </div>
  );
}
