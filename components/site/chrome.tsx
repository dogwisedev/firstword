// Header and footer shared by the marketing site and the legal pages.
import Link from 'next/link';
import { Wordmark } from '@/components/wordmark';
import { ThemeSwitch } from '@/components/theme-switch';
import { COMPANY } from '@/lib/marketing/company';

const app = () => (process.env.APP_URL ?? '').replace(/\/+$/, '');

export function SiteHeader() {
  return (
    <header className="site-bar">
      <Wordmark href="/" />
      <nav aria-label="Site">
        <a href="/#how">How it works</a><a href="/#pricing">Pricing</a>
        <a href={`${app()}/login`}>Log in</a>
        <a className="btn btn-primary btn-sm btn-auto" href={`${app()}/signup`}>Start free trial</a>
        <ThemeSwitch />
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <Wordmark href="/" />
      <nav aria-label="Legal"><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of service</Link><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></nav>
      <div className="foot-theme"><ThemeSwitch /></div>
      <p className="hint">© {new Date().getFullYear()} {COMPANY.legalName || COMPANY.brand}</p>
    </footer>
  );
}
