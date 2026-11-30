// lib/integrations/mailbox.ts — a person's sending mailbox: Gmail (Google) or any mailbox by SMTP.
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { disconnectGmail, sendViaGmail } from './google/connection';
import { sendViaSmtp } from './smtp/connection';
import type { Mail } from './google/mime';

const C = schema.connections;
export const MAILBOX_PROVIDERS = ['google', 'smtp'] as const;
export type Mailbox = typeof C.$inferSelect;

export const listMailboxes = (tenantId: string) =>
  db().select().from(C).where(and(eq(C.tenantId, tenantId), inArray(C.provider, [...MAILBOX_PROVIDERS])));
export async function getMailbox(tenantId: string, id: string): Promise<Mailbox | null> {
  return (await db().select().from(C).where(and(eq(C.tenantId, tenantId), eq(C.id, id), inArray(C.provider, [...MAILBOX_PROVIDERS]))).limit(1))[0] ?? null;
}
export async function disconnectMailbox(tenantId: string, id: string): Promise<boolean> {
  const box = await getMailbox(tenantId, id);
  if (!box) return false;
  if (box.provider === 'google') return disconnectGmail(tenantId, id);
  await db().delete(C).where(eq(C.id, box.id));   // senders' link is cleared by the foreign key
  return true;
}
export const sendFromMailbox = (box: Mailbox, mail: Omit<Mail, 'from'> & { fromName?: string | null }) =>
  box.provider === 'smtp' ? sendViaSmtp(box, mail) : sendViaGmail(box.tenantId, box.id, mail);
export const mailboxLabel = (box: Pick<Mailbox, 'provider'>) => box.provider === 'smtp' ? 'your email provider' : 'Gmail';
