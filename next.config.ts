import type { NextConfig } from 'next';

const config: NextConfig = {
  // Server-only packages stay out of the client bundle and aren't re-bundled.
  serverExternalPackages: ['@neondatabase/serverless', 'google-auth-library'],
  poweredByHeader: false,
};

export default config;
