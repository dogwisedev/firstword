import { SiteFooter, SiteHeader } from '@/components/site/chrome';
import { COMPANY, operator } from '@/lib/marketing/company';
import '../site.css';

export const metadata = { title: 'Privacy policy', description: 'How Firstword collects, uses and protects personal data.' };
const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;

export default function Privacy() {
  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <h1>Privacy policy</h1>
        <p className="updated">Last updated {COMPANY.updated}</p>
        <p>Firstword helps businesses reply to new leads quickly and follow up by email and text. This policy explains what personal data we handle, why, who we share it with, how long we keep it, and the rights you have. If anything here is unclear, write to {mail}.</p>

        <nav className="legal-toc" aria-label="On this page"><ol>
          {['Who we are', 'The short version', 'What we collect', 'How we use it', 'Data from Google', 'If a business contacted you through Firstword', 'Who we share it with', 'International transfers', 'How long we keep it', 'How we protect it', 'Your rights', 'Cookies', 'Children', 'Changes', 'Contact'].map((t, i) => <li key={t}><a href={`#p${i + 1}`}>{t}</a></li>)}
        </ol></nav>

        <h2 id="p1">1. Who we are</h2>
        <p>{COMPANY.legalName
          ? <>Firstword is operated by {operator()}{COMPANY.registeredIn ? `, registered in ${COMPANY.registeredIn}` : ''} (“Firstword”, “we”, “us”).</>
          : <>Firstword (“we”, “us”) runs the Firstword app and website.</>} We play two roles:</p>
        <ul>
          <li><strong>Controller</strong> for data about our own customers and visitors: account details, billing, support and this website.</li>
          <li><strong>Processor</strong> (or “service provider”) for the contact data our customers bring into Firstword, such as their leads and customers. The business that uses Firstword is the controller of that data and decides who it contacts and why. We only process it on their instructions, under our <a href="/terms#t7">terms</a> and a data processing agreement available on request.</li>
        </ul>

        <h2 id="p2">2. The short version</h2>
        <ul>
          <li>We use data to run Firstword for the business that signed up, and for nothing else. We don’t sell personal data, show ads, or use customer data to train AI models.</li>
          <li>When you connect an email account, Firstword can only <em>send</em> email as you. It can’t read your inbox.</li>
          <li>Passwords are stored as one-way hashes, and access tokens for connected accounts are encrypted.</li>
          <li>If you connect a mailbox by its SMTP settings, its password is encrypted the same way, used only to send the emails your sequences and tests send, and deleted when you disconnect it. If you also add its incoming (IMAP) server, Firstword reads only the headers of new messages (who sent it and which email it replies to) to stop sequences when people reply; it never downloads or stores message content.</li>
          <li>You can see, export, correct or delete your data. Ask us at {mail}.</li>
        </ul>

        <h2 id="p3">3. What we collect</h2>
        <h3>From you, as a Firstword user</h3>
        <ul>
          <li><strong>Account details:</strong> name, email address, and a password stored as a secure hash, or your name and email from Google if you sign in with Google.</li>
          <li><strong>Workspace details:</strong> business name, postal address (required in marketing emails by law), time zone, sending settings, team members and their roles, and fields you set such as booking links.</li>
          <li><strong>Billing details:</strong> plan, billing address and invoices. Card details are handled by our payment provider, Stripe; we never see or store full card numbers.</li>
          <li><strong>Support:</strong> what you tell us when you contact us.</li>
        </ul>
        <h3>From the services you connect</h3>
        <ul>
          <li><strong>Email accounts:</strong> your email address and an access token that lets Firstword send email as you (see section 5 for Google).</li>
          <li><strong>CRMs such as HubSpot:</strong> the contacts, deals, owners and fields needed to decide who gets a sequence and to personalise messages, and records of replies logged in the CRM. We write a record of each email sent back to the contact’s timeline.</li>
          <li><strong>Texting services:</strong> the numbers you send from and the texts sent and received through Firstword.</li>
          <li><strong>Spreadsheets you upload:</strong> the columns you choose to import. Original values are kept with each import so you can see what changed.</li>
        </ul>
        <h3>About the people our customers contact</h3>
        <p>Names, email addresses, phone numbers and any other fields the business imports or syncs; the messages sent; and what happened to them: delivered, opened (via a small image in the email), clicked (via a tracked link), replied or unsubscribed.</p>
        <h3>Automatically</h3>
        <p>Technical data needed to run and secure the service: IP address, browser and device type, pages and actions in the app, and error logs. The marketing site doesn’t use analytics or advertising trackers.</p>

        <h2 id="p4">4. How we use it, and our legal basis</h2>
        <ul>
          <li><strong>To provide Firstword</strong>: sending the messages you set up, at the times you choose, and stopping when someone replies (performance of our contract with you; for contact data, on the customer’s instructions).</li>
          <li><strong>To keep it secure and working</strong>: preventing spam and abuse, enforcing sending limits, fixing problems (our legitimate interest in a safe, reliable service).</li>
          <li><strong>To bill you</strong> and keep records the law requires (contract and legal obligation).</li>
          <li><strong>To talk to you</strong> about your account, changes to Firstword and, if you agree, product news you can opt out of at any time (contract, legitimate interest, or consent).</li>
        </ul>

        <h2 id="p5">5. Data from Google</h2>
        <p>This section covers data Firstword receives from Google when you sign in with Google or connect a Gmail or Google Workspace account. Firstword’s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
        <h3>What we access</h3>
        <ul>
          <li><strong>Signing in with Google:</strong> your name, email address, whether it’s verified, your profile picture, and your Google account ID.</li>
          <li><strong>Connecting Gmail:</strong> the email address of the account you connect, and an access token with one permission, <code>gmail.send</code>, which lets Firstword send email as you. Firstword cannot read, search, modify or delete any email in your mailbox, and does not receive your messages, contacts or calendar.</li>
        </ul>
        <h3>How we use it</h3>
        <ul>
          <li>Your sign-in details identify you and log you in.</li>
          <li>The access token is used only to send the emails you or your team set up in Firstword, such as a sequence’s follow-up emails and test emails, from your own address. Each email is composed in Firstword from your workspace’s content and sent to the recipients your workspace chose.</li>
          <li>We don’t use Google data for advertising, sell it, use it to decide on credit or lending, or use it for anything other than providing and improving the Firstword features you use.</li>
        </ul>
        <h3>Who we share it with</h3>
        <p>We don’t transfer Google user data to anyone, except as needed to provide Firstword’s features (it’s stored by our hosting and database providers, Vercel and Neon, on our behalf), to comply with the law, or as part of a merger or acquisition with this policy continuing to apply. It is never sold or shared with advertisers or data brokers.</p>
        <h3>Artificial intelligence</h3>
        <p>Firstword does not use any artificial intelligence or machine-learning service, whether third-party or self-hosted, to process data received from Google, and never sends Google user data to one. Google user data is never used to develop, improve or train AI or machine-learning models. Where our website mentions AI, it means you can use your own AI assistant, outside Firstword, to draft an email design that you then paste in; no Google data is involved.</p>
        <h3>How we protect it</h3>
        <p>Access tokens are encrypted with AES-256-GCM using keys kept separate from the database, and are only ever decrypted at the moment an email is sent. All data travels over encrypted connections (TLS). Each business’s data is isolated from every other’s, and staff access is limited, needs a stated reason, and is recorded in the customer’s audit log.</p>
        <h3>How long we keep it, and deleting it</h3>
        <ul>
          <li>When you disconnect Gmail in Firstword (on the Team page), we delete the access token immediately and ask Google to revoke it. If you remove Firstword’s access in your Google Account (Security, Third-party apps), the token stops working at once and we delete it.</li>
          <li>Your sign-in details are kept while your account is open and deleted within 30 days of you closing it or asking us to.</li>
          <li>Records of emails sent (who they went to, when, and from which address) are kept for the workspace’s reports until the workspace is closed, then deleted within 30 days.</li>
          <li>To have your Google data deleted at any time, write to {mail}.</li>
        </ul>
        <p>Firstword is used to follow up with people who have contacted a business or agreed to hear from it. Sending unsolicited bulk email (cold email) is not allowed, as our <a href="/terms#t4">terms</a> explain.</p>

        <h2 id="p6">6. If a business contacted you through Firstword</h2>
        <p>That business is responsible for your data and for having permission to contact you. To stop their emails, use the unsubscribe link in any of them; for texts, reply STOP. Firstword honours these for that business straight away. For anything else, such as getting a copy of your data, contact the business directly. If you can’t reach them, write to us and we’ll pass your request on and help where we can.</p>

        <h2 id="p7">7. Who we share it with</h2>
        <p>We don’t sell personal data or share it for advertising. We use these providers to run Firstword, each bound by contract to protect it and use it only for us:</p>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Provider</th><th>What for</th><th>Where</th></tr></thead>
          <tbody>
            <tr><td>Vercel</td><td>Hosting the app and website</td><td>United States</td></tr>
            <tr><td>Neon</td><td>Database</td><td>United States</td></tr>
            <tr><td>Upstash</td><td>Scheduling and short-lived counters</td><td>United States</td></tr>
            <tr><td>Resend</td><td>Account emails (verification, password resets, invitations)</td><td>United States</td></tr>
            <tr><td>Stripe</td><td>Payments and invoices</td><td>United States and Ireland</td></tr>
            <tr><td>Google</td><td>Sign-in, and sending email from connected Gmail accounts</td><td>Global</td></tr>
          </tbody>
        </table></div>
        <p>When you connect a service such as HubSpot or a texting provider, data flows between it and Firstword because you asked for that; their own privacy policies apply to what they hold. We may also disclose data if the law requires it, to protect people’s safety or our rights, or to a buyer if Firstword is sold, in which case this policy continues to apply.</p>

        <h2 id="p8">8. International transfers</h2>
        <p>Our providers mainly store data in the United States. When we transfer personal data from the EU, the UK or Switzerland, we rely on the European Commission’s Standard Contractual Clauses (with the UK addendum where needed) or an adequacy decision such as the EU–US Data Privacy Framework, plus the security measures in section 10.</p>

        <h2 id="p9">9. How long we keep it</h2>
        <ul>
          <li><strong>Account and workspace data:</strong> for as long as the workspace is open. When a workspace is closed, we delete its data within 30 days, and it leaves our backups within a further 30 days.</li>
          <li><strong>Unsubscribes:</strong> kept for as long as the workspace exists, so the person is never contacted again by that business.</li>
          <li><strong>Security logs:</strong> up to 12 months.</li>
          <li><strong>Billing records:</strong> as long as tax and accounting law requires, typically up to 7 years.</li>
        </ul>

        <h2 id="p10">10. How we protect it</h2>
        <p>Data is encrypted in transit (TLS) and at rest. Access tokens and mailbox passwords for connected accounts are additionally encrypted with keys kept separate from the database. Each business’s data is kept separate from every other’s. Staff access to customer accounts is limited, needs a stated reason, expires after an hour, and is recorded in the customer’s audit log. If a breach affects your data, we’ll tell you without undue delay, and within 72 hours where the law requires.</p>

        <h2 id="p11">11. Your rights</h2>
        <p>Depending on where you live, you can ask us to: tell you what data we hold and give you a copy; correct it; delete it; send it to you or another service in a usable format; restrict or object to how we use it; and withdraw consent you gave. In the EU and UK you can also complain to your data protection authority (in the UK, the Information Commissioner’s Office). California and other US state residents have similar rights; we don’t sell or “share” personal information as those laws define it, and we won’t treat you differently for using your rights.</p>
        <p>To use any of these rights, write to {mail}. We’ll reply within 30 days. If the data is a business’s contact list, we’ll direct your request to that business, as section 6 explains.</p>

        <h2 id="p12">12. Cookies</h2>
        <p>We use only the cookies needed to keep you logged in and protect your account. Your browser also remembers small preferences, such as light or dark mode and the currency on our pricing page. There are no advertising or analytics cookies, so there’s nothing to consent to.</p>

        <h2 id="p13">13. Children</h2>
        <p>Firstword is a business tool and isn’t for anyone under 16. We don’t knowingly collect data from children.</p>

        <h2 id="p14">14. Changes to this policy</h2>
        <p>If we make significant changes, we’ll email account owners before they take effect. The date at the top shows when this policy last changed.</p>

        <h2 id="p15">15. Contact</h2>
        <p>{operator()}. Email {mail}.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
