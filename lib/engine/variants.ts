// lib/engine/variants.ts — which A/B version a contact gets for a step.
//
// A hash of the step and contact picks the version, so the split is even, needs no
// storage, and is stable: if a send is retried, the contact gets the same version again.
export type Version = { key: string; subject: string | null; body: string; designId: string | null };

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function versionsOf(step: { subject: string | null; body: string; designId: string | null; variants?: Version[] | null }): Version[] {
  return [{ key: 'A', subject: step.subject, body: step.body, designId: step.designId }, ...(step.variants ?? [])];
}

export function pickVersion(stepId: string, contactId: string, versions: Version[]): Version {
  return versions[fnv1a(`${stepId}:${contactId}`) % versions.length]!;
}
