import type { NextConfig } from 'next';

// Visitors on an old address are sent to APP_URL, because logins only work on APP_URL.
// Does nothing while APP_URL is still one of these addresses. Matching ignores ports.
const appHost = (() => { try { return new URL(process.env.APP_URL ?? '').host; } catch { return ''; } })();
const legacyHosts = (process.env.LEGACY_HOSTS ?? 'firstword-psi.vercel.app').split(',')
  .map(h => h.trim().split(':')[0]!).filter(h => h && h !== appHost.split(':')[0]);

const config: NextConfig = {
  async redirects() {
    if (!appHost) return [];
    return legacyHosts.map(host => ({ source: '/:path*', has: [{ type: 'host' as const, value: host }], destination: `https://${appHost}/:path*`, permanent: false }));
  },
  // Server-only packages stay out of the client bundle and aren't re-bundled.
  serverExternalPackages: ['@neondatabase/serverless', 'google-auth-library'],
  poweredByHeader: false,
};

export default config;
