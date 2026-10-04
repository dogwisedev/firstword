// lib/fields/store.ts — field definitions and values for one workspace.
import { and, asc, eq } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { BUILT_IN_SENDER, fieldKey, knownFields, MAX_FIELDS_PER_SCOPE, type FieldDef } from './rules';

const F = schema.fieldDefinitions;
export class FieldError extends Error {}

export async function listFieldDefs(tenantId: string): Promise<(FieldDef & { id: string })[]> {
  return db().select({ id: F.id, scope: F.scope, key: F.key, label: F.label }).from(F).where(eq(F.tenantId, tenantId)).orderBy(asc(F.position), asc(F.createdAt));
}

export async function knownFieldsFor(tenantId: string) { return knownFields(await listFieldDefs(tenantId)); }

export async function createFieldDef(tenantId: string, scope: 'sender' | 'workspace', label: string): Promise<FieldDef & { id: string }> {
  const key = fieldKey(label);
  if (!key) throw new FieldError('Use letters or numbers in the name.');
  if (scope === 'sender' && (BUILT_IN_SENDER as readonly string[]).includes(key)) throw new FieldError(`{{sender.${key}}} already exists.`);
  const defs = await listFieldDefs(tenantId);
  if (defs.some(d => d.scope === scope && d.key === key)) throw new FieldError(`{{${scope}.${key}}} already exists.`);
  if (defs.filter(d => d.scope === scope).length >= MAX_FIELDS_PER_SCOPE) throw new FieldError(`You can have up to ${MAX_FIELDS_PER_SCOPE} ${scope} fields.`);
  const id = crypto.randomUUID();
  await db().insert(F).values({ id, tenantId, scope, key, label: label.trim(), position: defs.length });
  return { id, scope, key, label: label.trim() };
}

export async function deleteFieldDef(tenantId: string, id: string): Promise<boolean> {
  return (await db().delete(F).where(and(eq(F.tenantId, tenantId), eq(F.id, id))).returning({ id: F.id })).length > 0;
}

/** Keeps only values for fields that exist, trimmed; empty values are dropped. */
export function cleanValues(values: Record<string, string>, keys: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => keys.includes(k) && v.trim()).map(([k, v]) => [k, v.trim()]));
}
