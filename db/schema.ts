// db/schema.ts — the data model.
//
// Rules:
//   1. Every customer-owned table has a NOT NULL tenant_id.
//   2. IDs are text (random UUIDs). tenants.id is the Better Auth organization id.
//   3. Sequence state lives HERE (enrollments), not in HubSpot properties. The engine finds
//      due sends with one indexed query instead of a HubSpot search per tenant per run, and
//      installing the app doesn't have to create properties in the customer's portal.
//      HubSpot is read for contact/deal data, polled for triggers, and written to for the
//      timeline.
//   4. Redis holds only short-lived things: locks, rate counters, dispatcher state.
import { sql } from 'drizzle-orm';
import {
  pgTable, pgEnum, text, integer, boolean, timestamp, jsonb, bigserial,
  uniqueIndex, index, primaryKey, smallint,
} from 'drizzle-orm/pg-core';
import { organization, user } from './auth-schema';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const tenantId = () => text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' });
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  .$onUpdate(() => new Date());
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ── Enums ───────────────────────────────────────────────────────────────────
export const tenantStatus = pgEnum('tenant_status', ['trialing', 'active', 'past_due', 'suspended', 'cancelled']);
export const provider = pgEnum('provider', ['hubspot', 'quo', 'google', 'smtp']);
export const connectionStatus = pgEnum('connection_status', ['active', 'needs_reauth', 'revoked']);
export const campaignStatus = pgEnum('campaign_status', ['draft', 'active', 'paused', 'archived']);
export const senderRule = pgEnum('sender_rule', ['deal_owner', 'contact_owner', 'fixed']);
export const channel = pgEnum('channel', ['email', 'sms']);
export const crmObject = pgEnum('crm_object', ['contact', 'deal']);
export const triggerKind = pgEnum('trigger_kind', ['start', 'stop']);
export const triggerMode = pgEnum('trigger_mode', ['new_only', 'include_existing']);
export const dealContacts = pgEnum('deal_contacts', ['primary', 'all']);
export const triggerAction = pgEnum('trigger_action', ['enrolled', 'skipped', 'stopped']);
export const enrollmentStatus = pgEnum('enrollment_status', ['active', 'paused', 'completed', 'stopped', 'failed']);
export const messageStatus = pgEnum('message_status', ['sent', 'failed', 'bounced']);
/** plain: a written email or text. design: a marketing email built in the designer. */
export const stepFormat = pgEnum('step_format', ['plain', 'design']);
export const designSource = pgEnum('design_source', ['builder', 'html']);
export const fieldScope = pgEnum('field_scope', ['sender', 'workspace', 'contact']);
/** Where a workspace's contacts live: in HubSpot, or in Firstword (from spreadsheets, Quo or by hand). */
export const contactSource = pgEnum('contact_source', ['hubspot', 'firstword']);
export const eventType = pgEnum('event_type', ['enrolled', 'skipped', 'sent', 'failed', 'opened', 'clicked', 'replied', 'unsubscribed', 'stopped', 'completed']);

// ── Tenants ─────────────────────────────────────────────────────────────────
export const tenants = pgTable('tenants', {
  /** Same id as the Better Auth organization (the workspace). Deleting it deletes everything. */
  id: text('id').primaryKey().references(() => organization.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  status: tenantStatus('status').notNull().default('trialing'),
  hubspotPortalId: text('hubspot_portal_id'),
  /** Beta and v1.1 features switched on per tenant; also sendingPaused (set in Backstage). */
  features: jsonb('features').$type<Record<string, boolean>>().notNull().default({}),
  /** standard, or free (comped in Backstage). Stripe adds the rest. */
  plan: text('plan').notNull().default('standard'),
  /** Null until chosen at setup. One source per workspace: no two-way syncing. */
  contactSource: contactSource('contact_source'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('tenants_slug_uq').on(t.slug),
  uniqueIndex('tenants_hubspot_portal_uq').on(t.hubspotPortalId),   // one tenant per portal
]);

/** Everything a customer edits on the Settings pages. One row per tenant. */
export const tenantSettings = pgTable('tenant_settings', {
  tenantId: text('tenant_id').primaryKey().references(() => tenants.id, { onDelete: 'cascade' }),
  // Brand & compliance
  brandName: text('brand_name'),
  senderName: text('sender_name'),
  postalAddress: text('postal_address'),          // CAN-SPAM footer
  // Sending rules (the recipient's timezone is used when known; this is the fallback)
  defaultTimezone: text('default_timezone').notNull().default('America/New_York'),
  sendStartMins: smallint('send_start_mins').notNull().default(8 * 60),
  sendEndMins: smallint('send_end_mins').notNull().default(18 * 60),
  sendDays: text('send_days').array().notNull().default(sql`ARRAY['Mon','Tue','Wed','Thu','Fri']::text[]`),
  // Sending limits, per day; clamped to platform ceilings when read
  emailsPerSenderPerDay: integer('emails_per_sender_per_day').notNull().default(300),
  textsPerNumberPerDay: integer('texts_per_number_per_day').notNull().default(200),
  warmupEnabled: boolean('warmup_enabled').notNull().default(true),
  // Notifications and fallbacks
  notificationEmail: text('notification_email'),
  bookingLinkFallback: text('booking_link_fallback'),
  /** Values for the workspace's custom workspace fields, by key. */
  fields: jsonb('fields').$type<Record<string, string>>().notNull().default({}),
  updatedAt: updatedAt(),
});

// ── Connections (OAuth tokens, encrypted) ───────────────────────────────────
export const connections = pgTable('connections', {
  id: id(),
  tenantId: tenantId(),
  provider: provider('provider').notNull(),
  /** Set for per-user connections (a rep's Gmail). Null for workspace-wide ones (HubSpot, Quo). */
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  /** HubSpot portal id, Google email address, or Quo workspace id. */
  externalAccountId: text('external_account_id').notNull(),
  scopes: text('scopes').array().notNull().default(sql`ARRAY[]::text[]`),
  accessTokenEnc: text('access_token_enc'),        // lib/core/crypto.ts encrypt()
  refreshTokenEnc: text('refresh_token_enc'),
  expiresAt: ts('expires_at'),
  status: connectionStatus('status').notNull().default('active'),
  lastError: text('last_error'),
  lastErrorAt: ts('last_error_at'),
  meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('connections_account_uq').on(t.tenantId, t.provider, t.externalAccountId),
  index('connections_tenant_idx').on(t.tenantId),
]);

/** A HubSpot owner who sends: their mailbox, their Quo number, their booking link. */
export const senders = pgTable('senders', {
  id: id(),
  tenantId: tenantId(),
  /** Set in HubSpot mode. In Firstword mode senders are team members (userId). */
  hubspotOwnerId: text('hubspot_owner_id'),
  userId: text('user_id'),
  email: text('email').notNull(),
  name: text('name'),
  mailboxConnectionId: text('mailbox_connection_id').references(() => connections.id, { onDelete: 'set null' }),
  quoNumberId: text('quo_number_id'),
  bookingLink: text('booking_link'),
  /** Values for the workspace's custom sender fields, by key. */
  fields: jsonb('fields').$type<Record<string, string>>().notNull().default({}),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('senders_owner_uq').on(t.tenantId, t.hubspotOwnerId),
  index('senders_email_idx').on(t.tenantId, t.email),
]);

/**
 * Custom fields people can put in messages: {{sender.<key>}} (each sender fills in their
 * own value) and {{workspace.<key>}} (one value for the workspace).
 */
export const fieldDefinitions = pgTable('field_definitions', {
  id: id(),
  tenantId: tenantId(),
  scope: fieldScope('scope').notNull(),
  key: text('key').notNull(),
  label: text('label').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
}, t => [uniqueIndex('field_definitions_key_uq').on(t.tenantId, t.scope, t.key)]);

/**
 * Firstword mode: the workspace's own contact list, filled from spreadsheets, Quo or by
 * hand. (In HubSpot mode contacts stay in HubSpot and this table is unused.)
 * Keys in `fields` match {{contact.<key>}}; built-in ones are email, firstname, lastname, phone.
 */
export const contacts = pgTable('contacts', {
  id: id(),
  tenantId: tenantId(),
  email: text('email'),                      // lowercased
  phone: text('phone'),                      // E.164
  firstName: text('first_name'),
  lastName: text('last_name'),
  ownerSenderId: text('owner_sender_id').references(() => senders.id, { onDelete: 'set null' }),
  timezone: text('timezone'),
  fields: jsonb('fields').$type<Record<string, string>>().notNull().default({}),
  /** manual, import or quo. */
  source: text('source').notNull().default('manual'),
  sourceRef: text('source_ref'),
  consentNote: text('consent_note'),
  /** Quo contacts: when a sync last saw this contact in Quo (to remove ones deleted there). */
  syncedAt: ts('synced_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('contacts_source_ref_idx').on(t.tenantId, t.source, t.sourceRef),
  uniqueIndex('contacts_email_uq').on(t.tenantId, t.email).where(sql`email is not null`),
  uniqueIndex('contacts_phone_uq').on(t.tenantId, t.phone).where(sql`phone is not null`),
  index('contacts_updated_idx').on(t.tenantId, t.updatedAt),
]);

// ── Sequences ───────────────────────────────────────────────────────────────
export const folders = pgTable('folders', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
}, t => [index('folders_tenant_idx').on(t.tenantId)]);

export const campaigns = pgTable('campaigns', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  status: campaignStatus('status').notNull().default('draft'),
  folderId: text('folder_id').references(() => folders.id, { onDelete: 'set null' }),
  senderRule: senderRule('sender_rule').notNull().default('deal_owner'),
  fixedSenderId: text('fixed_sender_id').references(() => senders.id, { onDelete: 'set null' }),
  // Overrides of the workspace send window (null = use workspace settings)
  sendStartMins: smallint('send_start_mins'),
  sendEndMins: smallint('send_end_mins'),
  sendDays: text('send_days').array(),
  // Per-sequence limits (null = no limit beyond the workspace ones)
  maxEnrollPerDay: integer('max_enroll_per_day'),
  maxSendsPerDay: integer('max_sends_per_day'),
  stopOnReply: boolean('stop_on_reply').notNull().default(true),
  /** Optimistic lock: UPDATE ... WHERE version = $seen, set version + 1. */
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('campaigns_tenant_idx').on(t.tenantId, t.status)]);

/** Marketing email designs. `project` reopens it in the builder; `html` is what gets sent. */
export const designs = pgTable('designs', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  project: jsonb('project').$type<Record<string, unknown>>(),
  html: text('html').notNull().default(''),
  text: text('text').notNull().default(''),
  /** builder: made or last saved in the builder. html: imported and never opened in it. */
  source: designSource('source').notNull().default('builder'),
  score: integer('score'),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('designs_tenant_idx').on(t.tenantId, t.updatedAt)]);

export const campaignSteps = pgTable('campaign_steps', {
  id: id(),
  tenantId: tenantId(),
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),          // 1-based
  channel: channel('channel').notNull().default('email'),
  /** Wait before this step: after enrollment for step 1, after the previous step otherwise. */
  delayMinutes: integer('delay_minutes').notNull().default(0),
  subject: text('subject'),                         // email only
  body: text('body').notNull(),                     // plain text with {{tokens}}
  format: stepFormat('format').notNull().default('plain'),
  /** Set when format is 'design'. A design in use can't be deleted. */
  designId: text('design_id').references(() => designs.id, { onDelete: 'no action' }),
  /** A/B test: other versions of this step. The step's own content is version A. */
  variants: jsonb('variants').$type<{ key: 'B' | 'C' | 'D'; subject: string | null; body: string; designId: string | null }[]>().notNull().default([]),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('campaign_steps_position_uq').on(t.campaignId, t.position)]);

// ── Triggers ────────────────────────────────────────────────────────────────
export type Condition = {
  property: string;
  operator: 'eq' | 'neq' | 'contains' | 'known' | 'unknown' | 'gt' | 'lt' | 'before' | 'after';
  value?: string | number;
};
/** OR of groups; each group is an AND of conditions. Maps directly onto HubSpot search filterGroups. */
export type ConditionGroups = Condition[][];

export const triggers = pgTable('triggers', {
  id: id(),
  tenantId: tenantId(),
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  kind: triggerKind('kind').notNull().default('start'),
  object: crmObject('object').notNull(),
  conditions: jsonb('conditions').$type<ConditionGroups>().notNull(),
  mode: triggerMode('mode').notNull().default('new_only'),
  allowReenroll: boolean('allow_reenroll').notNull().default(false),
  dealContacts: dealContacts('deal_contacts').notNull().default('primary'),
  active: boolean('active').notNull().default(true),
  /** Polling cursor: each check searches "modified since lastCheckedAt minus overlap". */
  lastCheckedAt: ts('last_checked_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('triggers_tenant_idx').on(t.tenantId, t.active),
  index('triggers_campaign_idx').on(t.campaignId),
]);

// ── Enrollments: the sequence state ─────────────────────────────────────────
export const enrollments = pgTable('enrollments', {
  id: id(),
  tenantId: tenantId(),
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  contactId: text('contact_id').notNull(),          // HubSpot contact id
  dealId: text('deal_id'),
  triggerId: text('trigger_id').references(() => triggers.id, { onDelete: 'set null' }),
  status: enrollmentStatus('status').notNull().default('active'),
  /** Next step to send (1-based). */
  currentStep: integer('current_step').notNull().default(1),
  nextSendAt: ts('next_send_at'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  timesEnrolled: integer('times_enrolled').notNull().default(1),
  enrolledAt: ts('enrolled_at').notNull().defaultNow(),
  endedAt: ts('ended_at'),
  endReason: text('end_reason'),
}, t => [
  // A contact has at most one record per sequence (re-enrolling reuses it).
  uniqueIndex('enrollments_campaign_contact_uq').on(t.tenantId, t.campaignId, t.contactId),
  // A contact is active in at most one sequence at a time. Enforced by the database.
  uniqueIndex('enrollments_one_active_uq').on(t.tenantId, t.contactId).where(sql`status = 'active'`),
  // The engine's "what's due" query.
  index('enrollments_due_idx').on(t.tenantId, t.nextSendAt).where(sql`status = 'active'`),
]);

/** Every message sent. Feeds analytics, reply detection and the activity feed. */
export const messages = pgTable('messages', {
  id: id(),
  tenantId: tenantId(),
  enrollmentId: text('enrollment_id').references(() => enrollments.id, { onDelete: 'set null' }),
  campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  stepId: text('step_id').references(() => campaignSteps.id, { onDelete: 'set null' }),
  senderId: text('sender_id').references(() => senders.id, { onDelete: 'set null' }),
  channel: channel('channel').notNull(),
  contactId: text('contact_id').notNull(),
  toAddress: text('to_address').notNull(),
  providerMessageId: text('provider_message_id'),
  /** Which A/B version was sent ('A' when the step has no test). */
  variant: text('variant').notNull().default('A'),
  status: messageStatus('status').notNull(),
  error: text('error'),
  sentAt: ts('sent_at').notNull().defaultNow(),
  openCount: integer('open_count').notNull().default(0),
  firstOpenedAt: ts('first_opened_at'),
  clickCount: integer('click_count').notNull().default(0),
  firstClickedAt: ts('first_clicked_at'),
  repliedAt: ts('replied_at'),
}, t => [
  index('messages_campaign_idx').on(t.tenantId, t.campaignId, t.sentAt),
  index('messages_contact_idx').on(t.tenantId, t.contactId),
]);

/**
 * Everything that happens to contacts in sequences, in order. Feeds the activity feed and
 * reports. Opens and clicks get one row each, so repeat opens are visible too.
 */
export const events = pgTable('events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  tenantId: tenantId(),
  type: eventType('type').notNull(),
  campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'cascade' }),
  enrollmentId: text('enrollment_id').references(() => enrollments.id, { onDelete: 'set null' }),
  messageId: text('message_id').references(() => messages.id, { onDelete: 'set null' }),
  contactId: text('contact_id'),
  /** Email address, link clicked, reason stopped, error. Shown in the activity feed. */
  detail: text('detail'),
  createdAt: createdAt(),
}, t => [
  index('events_feed_idx').on(t.tenantId, t.id),
  index('events_campaign_idx').on(t.tenantId, t.campaignId, t.createdAt),
]);

export const triggerLog = pgTable('trigger_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  tenantId: tenantId(),
  triggerId: text('trigger_id').references(() => triggers.id, { onDelete: 'set null' }),
  campaignId: text('campaign_id').references(() => campaigns.id, { onDelete: 'cascade' }),
  contactId: text('contact_id').notNull(),
  dealId: text('deal_id'),
  action: triggerAction('action').notNull(),
  reason: text('reason'),
  createdAt: createdAt(),
}, t => [index('trigger_log_campaign_idx').on(t.tenantId, t.campaignId, t.createdAt)]);

// ── Compliance ──────────────────────────────────────────────────────────────
/** Bounces, unsubscribes, STOPs. Address = lowercased email or E.164 phone. */
export const suppressions = pgTable('suppressions', {
  tenantId: tenantId(),
  channel: channel('channel').notNull(),
  address: text('address').notNull(),
  reason: text('reason').notNull(),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.tenantId, t.channel, t.address] })]);

// ── Access, audit, billing ──────────────────────────────────────────────────
/** For the enrollment API. Only a SHA-256 hash is stored; `prefix` is shown in the UI. */
export const apiKeys = pgTable('api_keys', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  prefix: text('prefix').notNull(),
  keyHash: text('key_hash').notNull(),
  lastUsedAt: ts('last_used_at'),
  revokedAt: ts('revoked_at'),
  createdAt: createdAt(),
}, t => [uniqueIndex('api_keys_hash_uq').on(t.keyHash)]);

export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  tenantId: tenantId(),
  actor: text('actor').notNull(),                   // user id, 'system', or 'admin:<id>'
  action: text('action').notNull(),
  target: text('target'),
  meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, t => [index('audit_log_tenant_idx').on(t.tenantId, t.createdAt)]);

/** Internal notes on a workspace, written in Backstage. Never shown to customers. */
export const adminNotes = pgTable('admin_notes', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  tenantId: tenantId(),
  author: text('author').notNull(),
  body: text('body').notNull(),
  createdAt: createdAt(),
}, t => [index('admin_notes_tenant_idx').on(t.tenantId, t.createdAt)]);

export const subscriptions = pgTable('subscriptions', {
  tenantId: text('tenant_id').primaryKey().references(() => tenants.id, { onDelete: 'cascade' }),
  stripeCustomerId: text('stripe_customer_id').notNull(),
  stripeSubscriptionId: text('stripe_subscription_id'),
  status: text('status').notNull(),
  trialEndsAt: ts('trial_ends_at'),
  currentPeriodEnd: ts('current_period_end'),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('subscriptions_customer_uq').on(t.stripeCustomerId)]);
