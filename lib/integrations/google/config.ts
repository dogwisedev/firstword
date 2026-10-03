// lib/integrations/google/config.ts — the Google OAuth app (the same client as "Sign in with Google").
import { appUrl } from '../hubspot/config';

export const GMAIL_SEND = 'https://www.googleapis.com/auth/gmail.send';
/** Only what sending needs. Reading mail is a "restricted" scope we deliberately don't ask for. */
export const GMAIL_SCOPES = ['openid', 'email', GMAIL_SEND] as const;

// Overridable only so tests can point at a fake Google.
export const authUrl = () => process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth';
export const tokenUrl = () => process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
export const revokeUrl = () => process.env.GOOGLE_REVOKE_URL || 'https://oauth2.googleapis.com/revoke';
export const userinfoUrl = () => process.env.GOOGLE_USERINFO_URL || 'https://openidconnect.googleapis.com/v1/userinfo';
export const gmailBase = () => process.env.GMAIL_API_BASE || 'https://gmail.googleapis.com';

export const gmailRedirectUri = () => `${appUrl()}/api/connections/google/callback`;
export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export function googleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID, clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set');
  return { clientId, clientSecret };
}

export const GOOGLE_STATE_COOKIE = 'fw_google_state';
export const GOOGLE_STATE_COOKIE_PATH = '/api/connections/google';
