// lib/integrations/hubspot/config.ts — app settings for the HubSpot OAuth app.

/**
 * Must match `requiredScopes` in hubspot/src/app/app-hsmeta.json exactly: HubSpot rejects
 * an install link whose scopes differ. tests/hubspot.test.ts checks the two stay in sync.
 */
export const HUBSPOT_SCOPES = [
  'oauth',
  'crm.objects.contacts.read',
  'crm.objects.contacts.write',
  'crm.objects.deals.read',
  'crm.objects.owners.read',
  'crm.schemas.contacts.read',
  'crm.schemas.deals.read',
  'sales-email-read',
] as const;

// Overridable only so tests can point at a fake HubSpot.
export const authBase = () => process.env.HUBSPOT_AUTH_BASE || 'https://app.hubspot.com';
export const apiBase = () => process.env.HUBSPOT_API_BASE || 'https://api.hubapi.com';

export function appUrl(): string {
  const url = process.env.APP_URL;
  if (!url) throw new Error('APP_URL is not set');
  return url.replace(/\/+$/, '');
}

export const redirectUri = () => `${appUrl()}/api/connections/hubspot/callback`;

export function hubspotConfigured(): boolean {
  return Boolean(process.env.HUBSPOT_CLIENT_ID && process.env.HUBSPOT_CLIENT_SECRET);
}

export function credentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('HUBSPOT_CLIENT_ID / HUBSPOT_CLIENT_SECRET are not set');
  return { clientId, clientSecret };
}

/** Cookie holding the install nonce between /start and /callback. */
export const STATE_COOKIE = 'fw_hubspot_state';
export const STATE_COOKIE_PATH = '/api/connections/hubspot';
