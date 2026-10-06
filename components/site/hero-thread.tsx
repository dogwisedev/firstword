// The hero: one sequence playing out once on load. CSS-only timing (see .ht-*), and
// people who prefer reduced motion see the finished conversation straight away.
export function HeroThread() {
  return (
    <div className="ht" aria-label="Example: Firstword follows up by email, then text, and stops when the customer replies">
      <div className="ht-row ht-1">
        <span className="ht-meta">Email on day 1, 9:04 am, from sam@harborplumbing.com</span>
        <div className="ht-card"><strong>Your quote from Harbor Plumbing</strong><p>Hi Dana, thanks for calling yesterday. Here’s the quote for the water heater, and a link to pick a time that suits you.</p></div>
      </div>
      <div className="ht-row ht-2 ht-out">
        <span className="ht-meta">Text on day 3, 10:30 am, from (512) 555-0140</span>
        <div className="ht-bubble ht-mine">Hi Dana, it’s Sam from Harbor Plumbing. Did the quote come through OK?</div>
      </div>
      <div className="ht-row ht-3">
        <span className="ht-meta">Dana, 11 minutes later</span>
        <div className="ht-bubble">Yes! Could you come out Thursday?</div>
      </div>
      <div className="ht-row ht-4"><span className="ht-stop">Dana replied, so the sequence stopped. Sam takes it from here.</span></div>
    </div>
  );
}
