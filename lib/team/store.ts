// lib/team/store.ts — a workspace's people and pending invitations.
import { and, asc, desc, eq, gt, inArray } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { member, user, invitation } from '../../db/auth-schema';
import { disconnectMailbox } from '../integrations/mailbox';

export async function listTeam(tenantId: string) {
  const [members, invites] = await Promise.all([
    db().select({ id: member.id, userId: member.userId, role: member.role, joinedAt: member.createdAt, name: user.name, email: user.email })
      .from(member).innerJoin(user, eq(user.id, member.userId)).where(eq(member.organizationId, tenantId)).orderBy(asc(member.createdAt)),
    db().select({ id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt, createdAt: invitation.createdAt })
      .from(invitation).where(and(eq(invitation.organizationId, tenantId), eq(invitation.status, 'pending'), gt(invitation.expiresAt, new Date())))
      .orderBy(desc(invitation.createdAt)),
  ]);
  return { members, invites };
}

export async function getMember(tenantId: string, memberId: string) {
  return (await db().select().from(member).where(and(eq(member.organizationId, tenantId), eq(member.id, memberId))).limit(1))[0] ?? null;
}

/** After removal: their mailboxes in this workspace are disconnected (and revoked at Google). */
export async function cleanUpRemovedMember(tenantId: string, userId: string): Promise<number> {
  const boxes = await db().select({ id: schema.connections.id }).from(schema.connections)
    .where(and(eq(schema.connections.tenantId, tenantId), inArray(schema.connections.provider, ['google', 'smtp']), eq(schema.connections.userId, userId)));
  for (const b of boxes) await disconnectMailbox(tenantId, b.id);
  return boxes.length;
}

/** Invitation details for the accept page, without needing to be logged in. */
export async function invitationForPage(id: string) {
  return (await db().select({ id: invitation.id, email: invitation.email, role: invitation.role, status: invitation.status, expiresAt: invitation.expiresAt,
    workspace: schema.tenants.name, inviter: user.name, organizationId: invitation.organizationId })
    .from(invitation).innerJoin(schema.tenants, eq(schema.tenants.id, invitation.organizationId)).innerJoin(user, eq(user.id, invitation.inviterId))
    .where(eq(invitation.id, id)).limit(1))[0] ?? null;
}
