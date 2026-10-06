// lib/core/urls.ts — the two public addresses: the app (app.firstword.io) and the
// marketing site (firstword.io). SITE_URL can be set; otherwise it's APP_URL without "app.".
export const appUrl = () => (process.env.APP_URL ?? '').replace(/\/+$/, '');
export const siteUrl = () => (process.env.SITE_URL ?? appUrl().replace('://app.', '://')).replace(/\/+$/, '');
