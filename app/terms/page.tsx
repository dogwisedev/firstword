import { SiteFooter, SiteHeader } from '@/components/site/chrome';
import { COMPANY, operator } from '@/lib/marketing/company';
import '../site.css';

export const metadata = { title: 'Terms of service', description: 'The terms for using Firstword.' };
const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;
const SECTIONS = ['Using Firstword', 'Accounts and your team', 'Trials, plans and billing', 'Who you contact, and consent', 'Acceptable use', 'Services you connect', 'Your data', 'Our service', 'Suspension and cancellation', 'Our intellectual property', 'Disclaimers', 'Limits on liability', 'Your responsibility to us', 'Law and disputes', 'Changes to these terms', 'Contact'];

export default function Terms() {
  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <h1>Terms of service</h1>
        <p className="updated">Last updated {COMPANY.updated}</p>
        <p>These terms are an agreement between the business that uses Firstword (“you”) and {COMPANY.legalName ? <>{operator()} (“Firstword”, “we”, “us”)</> : <>Firstword (“we”, “us”)</>}. They cover the Firstword app, website and related services. Our <a href="/privacy">privacy policy</a> explains how we handle personal data.</p>

        <nav className="legal-toc" aria-label="On this page"><ol>{SECTIONS.map((t, i) => <li key={t}><a href={`#t${i + 1}`}>{t}</a></li>)}</ol></nav>

        <h2 id="t1">1. Using Firstword</h2>
        <p>Firstword is for businesses. By creating an account or using Firstword, you agree to these terms on behalf of your business, and you confirm you’re allowed to make that commitment for it.</p>

        <h2 id="t2">2. Accounts and your team</h2>
        <ul>
          <li>Keep your account details accurate and your login secure. Tell us straight away at {mail} if you think someone has used your account without permission.</li>
          <li>The workspace owner controls the workspace and can invite people as admins or members. You’re responsible for what everyone in your workspace does with Firstword.</li>
        </ul>

        <h2 id="t3">3. Trials, plans and billing</h2>
        <ul>
          <li><strong>Trial.</strong> New workspaces get a 14-day free trial. We ask for a card when you start; we won’t charge it until the trial ends, and you can cancel before then at no cost. During the trial, sending limits are lower.</li>
          <li><strong>Plans.</strong> Prices depend on your plan and the number of senders, as shown on our <a href="/#pricing">pricing page</a> when you subscribe. A sender is one person sending from their own mailbox or number.</li>
          <li><strong>Renewal.</strong> Subscriptions renew automatically each month or year until cancelled, and we charge your card at the start of each period. We’ll remind you before a yearly renewal.</li>
          <li><strong>Taxes.</strong> Prices don’t include taxes such as VAT or sales tax, which we add where the law requires.</li>
          <li><strong>Price changes.</strong> We’ll give you at least 30 days’ notice of a price change, which takes effect from your next renewal.</li>
          <li><strong>Missed payments.</strong> If a payment fails, we’ll try again and let you know. If it still isn’t paid after 14 days, we may pause sending until it is.</li>
          <li><strong>Cancelling.</strong> You can cancel any time in the app. You keep access until the end of the period you’ve paid for. Except where the law says otherwise, payments aren’t refundable for part-used periods.</li>
        </ul>

        <h2 id="t4">4. Who you contact, and consent</h2>
        <p>You decide who receives messages and what they say, so you’re responsible for following the laws that apply to them. In particular:</p>
        <ul>
          <li>Only contact people who have agreed to hear from you, or whom the law otherwise allows you to contact, and keep a record of that permission. This includes laws such as the US CAN-SPAM Act and Telephone Consumer Protection Act, Canada’s anti-spam law (CASL), the EU and UK GDPR, and the UK’s Privacy and Electronic Communications Regulations.</li>
          <li>Don’t remove or hide the unsubscribe link and business address Firstword adds to marketing emails, and honour opt-outs. Firstword stops messages to anyone who unsubscribes from your workspace.</li>
          <li>For texts, complete any carrier registration your texting provider requires (in the US, 10DLC registration), send only at reasonable hours, and honour STOP replies.</li>
          <li>Be honest about who you are. Messages must identify your business and must not have misleading subject lines or content.</li>
        </ul>

        <h2 id="t5">5. Acceptable use</h2>
        <p>Don’t use Firstword to:</p>
        <ul>
          <li>send messages to bought, rented or scraped lists, or to people who haven’t agreed to hear from you;</li>
          <li>send anything illegal, deceptive, fraudulent, harassing, hateful or sexually explicit, or anything that phishes or spreads malware;</li>
          <li>get around sending limits, warm-up, unsubscribes or other safeguards, or hide where messages come from;</li>
          <li>break the rules of the email, CRM or texting services you connect;</li>
          <li>probe, overload, copy or reverse-engineer Firstword, or access other customers’ data.</li>
        </ul>
        <p>If your messages draw unusually high complaint, bounce or unsubscribe rates, we may slow or pause sending while we work it out with you.</p>

        <h2 id="t6">6. Services you connect</h2>
        <p>Firstword works with services such as your email provider, CRM and texting provider. Your use of them is governed by their terms, and you’re responsible for having the right to connect them. We’re not responsible for their availability or for changes they make that affect Firstword. You can disconnect them at any time.</p>

        <h2 id="t7">7. Your data</h2>
        <ul>
          <li><strong>It’s yours.</strong> You own the data you bring into Firstword, including your contacts and messages. You give us permission to use it only to provide Firstword to you, as our privacy policy describes.</li>
          <li><strong>We process it for you.</strong> For personal data about your contacts, you’re the controller and we’re your processor. Our data processing agreement, which includes the Standard Contractual Clauses where needed, is available at {mail} and forms part of these terms.</li>
          <li><strong>Export and deletion.</strong> You can export your data while your workspace is open. When it’s closed, we delete your data within 30 days, as our privacy policy explains.</li>
        </ul>

        <h2 id="t8">8. Our service</h2>
        <p>We work hard to keep Firstword running and your data safe, and we improve it continually, which means features may change. If we remove something important you rely on, we’ll tell you in advance. We may carry out maintenance, usually outside business hours in the US and Europe.</p>

        <h2 id="t9">9. Suspension and cancellation</h2>
        <p>You can stop using Firstword and close your workspace at any time. We may suspend or close a workspace if you seriously or repeatedly break these terms, if your use puts other customers, recipients or Firstword at risk, if payment is overdue, or if the law requires it. Where we reasonably can, we’ll warn you first and give you a chance to fix the problem and export your data.</p>

        <h2 id="t10">10. Our intellectual property</h2>
        <p>Firstword, including its software, design and name, belongs to us. These terms give you the right to use it for your business while your subscription is active. If you send us ideas or feedback, we may use them without any obligation to you.</p>

        <h2 id="t11">11. Disclaimers</h2>
        <p>We provide Firstword “as is”. We don’t promise that it will be uninterrupted or error-free, that every message will be delivered, or that it will produce particular business results. Delivery depends on services outside our control, such as email and mobile networks. Nothing in these terms limits rights you have that the law says can’t be limited.</p>

        <h2 id="t12">12. Limits on liability</h2>
        <p>To the extent the law allows, neither of us is liable to the other for indirect or consequential losses, or for lost profits, revenue, data or goodwill. Each party’s total liability under these terms is limited to the amount you paid Firstword in the 12 months before the claim. These limits don’t apply to your payment obligations, your responsibility under section 13, or liability the law doesn’t allow to be limited, such as for fraud or death or personal injury caused by negligence.</p>

        <h2 id="t13">13. Your responsibility to us</h2>
        <p>If someone brings a claim against Firstword because of messages you sent, the contacts you uploaded, or your breach of the law or of sections 4 or 5, you’ll cover our reasonable costs and losses from that claim. We’ll tell you about the claim promptly and let you control the response.</p>

        <h2 id="t14">14. Law and disputes</h2>
        <p>{COMPANY.governingLaw
          ? `These terms are governed by the laws of ${COMPANY.governingLaw}, and the courts there have jurisdiction, unless the law where your business is based gives you the right to bring a claim elsewhere.`
          : 'These terms are governed by the laws of the place where Firstword’s operating company is registered, and its courts have jurisdiction, unless the law where your business is based gives you the right to bring a claim elsewhere.'} Before going to court, we’ll both try to settle any dispute by talking it through; email {mail} to start.</p>

        <h2 id="t15">15. Changes to these terms</h2>
        <p>We may update these terms as Firstword and the law change. For significant changes, we’ll email the workspace owner at least 30 days before they take effect. If you don’t agree, you can cancel before then. Continuing to use Firstword afterwards means you accept the new terms.</p>

        <h2 id="t16">16. Contact</h2>
        <p>{operator()}. Email {mail}.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
