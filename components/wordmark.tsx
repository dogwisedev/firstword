import Link from 'next/link';

/** The Firstword wordmark. The hover effect lives in globals.css (.wm). */
export function Wordmark({ href = '/', large = false }: { href?: string; large?: boolean }) {
  return (
    <Link href={href} className={`wm${large ? ' wm-lg' : ''}`} aria-label="Firstword">
      <span className="wm-first" aria-hidden="true">First</span>
      <span className="wm-word" aria-hidden="true">word</span>
      <span className="wm-caret" aria-hidden="true" />
    </Link>
  );
}
