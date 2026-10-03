import { requireWorkspace } from '@/lib/auth/session';
import { ceilings } from '@/lib/core/limits';
import { SettingsForm } from '@/components/settings-form';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { role, ctx } = await requireWorkspace();
  const s = ctx.settings;
  return <SettingsForm canEdit={role !== 'member'} ceilings={ceilings()} initial={{
    brandName: s.brandName, postalAddress: s.postalAddress, defaultTimezone: s.defaultTimezone,
    sendStartMins: s.sendStartMins, sendEndMins: s.sendEndMins, sendDays: s.sendDays,
    emailsPerSenderPerDay: s.emailsPerSenderPerDay, textsPerNumberPerDay: s.textsPerNumberPerDay,
    warmupEnabled: s.warmupEnabled, notificationEmail: s.notificationEmail,
  }} />;
}
