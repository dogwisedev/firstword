// lib/settings/rules.ts — workspace settings people can edit.
import { z } from 'zod';
import { DAYS } from '../sequences/rules';
import { isValidTimezone } from '../core/time';

export const settingsInput = z.object({
  brandName: z.string().trim().max(120).nullable(),
  postalAddress: z.string().trim().max(300).nullable(),
  defaultTimezone: z.string().refine(isValidTimezone, 'Choose a valid timezone.'),
  sendStartMins: z.number().int().min(0).max(1440),
  sendEndMins: z.number().int().min(0).max(1440),
  sendDays: z.array(z.enum(DAYS)).min(1, 'Pick at least one sending day.'),
  emailsPerSenderPerDay: z.number().int().min(1, 'Emails per sender must be at least 1.').max(100000),
  textsPerNumberPerDay: z.number().int().min(1, 'Texts per number must be at least 1.').max(100000),
  warmupEnabled: z.boolean(),
  notificationEmail: z.string().trim().email('Enter a valid notification email.').max(200).nullable().or(z.literal('').transform(() => null)),
}).refine(s => s.sendStartMins < s.sendEndMins, { message: 'The sending window must end after it starts.', path: ['sendEndMins'] });

export type SettingsInput = z.infer<typeof settingsInput>;
