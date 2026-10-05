import { requireWorkspace } from '@/lib/auth/session';
import { ceilings } from '@/lib/core/limits';
import { SettingsForm } from '@/components/settings-form';
import { FieldsSettings } from '@/components/fields-settings';
import { listFieldDefs } from '@/lib/fields/store';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { role, ctx } = await requireWorkspace();
  const s = ctx.settings;
  const defs = await listFieldDefs(ctx.tenantId);
  return <><SettingsForm canEdit={role !== 'member'} ceilings={ceilings()} initial={{
    brandName: s.brandName, postalAddress: s.postalAddress, defaultTimezone: s.defaultTimezone,
    sendStartMins: s.sendStartMins, sendEndMins: s.sendEndMins, sendDays: s.sendDays,
    emailsPerSenderPerDay: s.emailsPerSenderPerDay, textsPerNumberPerDay: s.textsPerNumberPerDay,
    warmupEnabled: s.warmupEnabled, notificationEmail: s.notificationEmail,
  }} />
  <div className="page" style={{ paddingTop: 0 }}><FieldsSettings defs={defs.filter(d => d.scope !== 'contact') as never} values={s.fields ?? {}} bookingLinkFallback={s.bookingLinkFallback} canEdit={role !== 'member'} /></div></>;
}
