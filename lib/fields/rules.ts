// lib/fields/rules.ts — custom sender and workspace fields.
export const BUILT_IN_SENDER = ['first_name', 'name', 'email', 'booking_link'] as const;
export type FieldDef = { id?: string; scope: 'sender' | 'workspace' | 'contact'; key: string; label: string };
export type KnownFields = { sender: string[]; workspace: string[] };

/** "Review link" -> "review_link". Keys are what people type inside {{ }}. */
export function fieldKey(label: string): string {
  return label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
}

export function knownFields(defs: FieldDef[]): KnownFields {
  return {
    sender: [...BUILT_IN_SENDER, ...defs.filter(d => d.scope === 'sender').map(d => d.key)],
    workspace: defs.filter(d => d.scope === 'workspace').map(d => d.key),
  };
}

export const MAX_FIELD_VALUE = 500;
export const MAX_FIELDS_PER_SCOPE = 25;
