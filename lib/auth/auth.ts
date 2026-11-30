// lib/auth/auth.ts — sign-up, login, sessions and workspaces (Better Auth).
//
// A "workspace" is a Better Auth organization, and every workspace is a tenant:
// tenants.id === organization.id. Creating the organization creates the tenant
// (afterCreateOrganization below), so the two can't drift apart.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization, admin } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { db } from '../core/db';
import * as authSchema from '../../db/auth-schema';
import { createTenantForWorkspace, firstWorkspaceFor } from './workspaces';
import { sendEmail } from '../email/send';
import { verifyEmail, resetPassword, invite } from '../email/templates';

const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: 'select_account' as const } }
  : undefined;

export const auth = betterAuth({
  appName: 'Firstword',
  baseURL: process.env.APP_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: (process.env.TRUSTED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  database: drizzleAdapter(db(), { provider: 'pg', schema: authSchema }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => sendEmail(resetPassword(user.email, url)),
  },
  emailVerification: {
    sendOnSignUp: true,
    // Logging in before verifying sends a fresh link, so an expired one never strands anyone.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60,          // people often sign up on a phone and open the email later
    sendVerificationEmail: async ({ user, url }) => sendEmail(verifyEmail(user.email, url)),
  },

  socialProviders: google,
  account: {
    // Google confirms the email address, so signing in with Google can attach to an
    // existing email/password account with the same address.
    accountLinking: { enabled: true, trustedProviders: ['google'] },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30,      // 30 days
    updateAge: 60 * 60 * 24,           // refresh the expiry at most once a day
  },

  rateLimit: {
    enabled: true,
    storage: 'database',               // in-memory limits don't work on serverless
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 3 },
      '/request-password-reset': { window: 60, max: 3 },
      '/send-verification-email': { window: 60, max: 3 },
    },
  },

  advanced: {
    ipAddress: { ipAddressHeaders: ['x-real-ip'] },   // set by Vercel
  },

  databaseHooks: {
    session: {
      create: {
        // Log straight into the user's workspace if they have one.
        before: async session => ({
          data: { ...session, activeOrganizationId: await firstWorkspaceFor(session.userId) },
        }),
      },
    },
  },

  plugins: [
    organization({
      invitationExpiresIn: 7 * 24 * 60 * 60,
      cancelPendingInvitationsOnReInvite: true,
      // Admins can see pending invites, so accepting also requires a verified email.
      requireEmailVerificationOnInvitation: true,
      sendInvitationEmail: async data => {
        const url = `${(process.env.APP_URL ?? '').replace(/\/+$/, '')}/invite/${data.id}`;
        sendEmail(invite(data.email, { inviter: data.inviter.user.name || data.inviter.user.email, workspace: data.organization.name, url, role: data.role }));
      },
      organizationHooks: {
        afterCreateOrganization: async ({ organization }) => {
          await createTenantForWorkspace(organization);
        },
      },
    }),
    // Platform admins (Backstage). The role is kept in sync with PLATFORM_ADMINS by
    // lib/backstage/guard.ts; "log in as" sessions last an hour.
    admin({ impersonationSessionDuration: 60 * 60 }),
    nextCookies(), // must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
