// The hero: a new enquiry arrives, and you reach the lead first. One orchestrated
// sequence on load (CSS timing in site.css, .race-*); reduced motion shows it finished.
export function HeroRace() {
  return (
    <div className="race" aria-label="Example: a new enquiry at 9:02 am gets an email and a text within a minute, and the customer books at 9:11, while other companies reply hours later">
      <div className="race-lead">
        <span className="race-time">9:02 am</span>
        <div><strong>New enquiry from Dana Ortiz</strong><p>“Planning a kitchen remodel. Could someone give us a quote?”</p></div>
      </div>
      <ol className="race-steps">
        <li className="race-you r1"><span className="race-time">9:02 am</span>
          <div><span className="race-what">Email sent, from you</span><p>Thanks, Dana. Here’s how a quote works, and a link to book a visit.</p></div></li>
        <li className="race-you r2"><span className="race-time">9:03 am</span>
          <div><span className="race-what">Text sent, from your number</span><p>Hi Dana, it’s Sam at Atlas. Got your note. Want to pick a time?</p></div></li>
        <li className="race-reply r3"><span className="race-time">9:11 am</span>
          <div><span className="race-what">Dana replied</span><p>Thursday at 10 works for us.</p></div></li>
        <li className="race-done r4"><span className="race-time" />
          <div><strong>Follow-up stopped. Sam takes it from here.</strong></div></li>
      </ol>
      <div className="race-others r5">
        <span>The other companies Dana asked:</span>
        <ul><li>replied at 2:47 pm</li><li>replied the next day</li><li>never replied</li></ul>
      </div>
    </div>
  );
}
