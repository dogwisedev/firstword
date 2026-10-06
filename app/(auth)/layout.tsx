import type { ReactNode } from 'react';
import { Wordmark } from '@/components/wordmark';
import { siteUrl } from '@/lib/core/urls';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <main className="auth-main">
        <Wordmark large href={`${siteUrl()}/`} />
        <div className="auth-body">{children}</div>
      </main>
      <aside className="auth-aside" aria-label="How a sequence works">
        <div className="thread">
          <div className="touch">
            <time>Day 1, 9:04 am</time>
            <div className="mail">
              <strong>Your quote from Harbor Plumbing</strong>
              <span>Hi Dana, thanks for reaching out yesterday. Here's what we talked about…</span>
            </div>
          </div>
          <div className="touch touch-out">
            <time>Day 2, 10:30 am</time>
            <div className="sms">Hi Dana, it&apos;s Sam from Harbor Plumbing. Did the quote come through OK?</div>
          </div>
          <div className="touch">
            <time>Day 2, 10:41 am</time>
            <div className="reply">Yes! Could you come out Thursday?</div>
            <span className="stopped">Dana replied, so the sequence stopped.</span>
          </div>
        </div>
        <p className="aside-line">Follow up with every lead by email and text, and stop the moment they reply.</p>
      </aside>
    </div>
  );
}
