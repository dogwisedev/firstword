// lib/auth/client.ts — browser-side auth calls (sign up, log in, workspaces).
import { createAuthClient } from 'better-auth/react';
import { organizationClient, adminClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({ plugins: [organizationClient(), adminClient()] });
