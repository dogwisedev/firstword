// Shared editor types. `k` is a local key so React can track unsaved steps and triggers.
import type { SequenceInput, StepInput, TriggerInput } from '@/lib/sequences/rules';

export type Property = { name: string; label: string; type: string; fieldType: string; group: string; options?: { label: string; value: string }[] };
export type Props = { contact: Property[]; deal: Property[]; loaded: boolean; error: string | null; senderFields?: { key: string; label: string }[]; workspaceFields?: { key: string; label: string }[] };
export type EStep = StepInput & { k: string };
export type ETrigger = TriggerInput & { k: string };
export type EState = Omit<SequenceInput, 'steps' | 'triggers'> & { steps: EStep[]; triggers: ETrigger[] };
export type Sender = { id: string; name: string | null; email: string; active: boolean };

export const newKey = () => crypto.randomUUID();
export const strip = (s: EState): SequenceInput => ({
  ...s,
  steps: s.steps.map(({ k: _k, ...st }) => st),
  triggers: s.triggers.map(({ k: _k, ...t }) => t),
});
