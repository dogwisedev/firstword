import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { listSequences } from '@/lib/sequences/store';
import { NewSequenceButton } from '@/components/new-sequence-button';
import { SectionTabs, SEQUENCE_TABS } from '@/components/section-tabs';

export const metadata = { title: 'Sequences' };
const STATUS = { draft: 'Draft', active: 'On', paused: 'Paused', archived: 'Archived' } as const;

export default async function SequencesPage() {
  const { ctx } = await requireWorkspace();
  const { sequences, folders } = await listSequences(ctx.tenantId);
  const live = sequences.filter(s => s.status !== 'archived');
  const folderName = new Map(folders.map(f => [f.id, f.name]));

  return (
    <main className="page page-wide">
      <SectionTabs items={SEQUENCE_TABS} />
      <header className="page-head">
        <div><h1>Sequences</h1><p>Each sequence sends a series of emails and texts, and stops when the contact replies.</p></div>
        <NewSequenceButton />
      </header>
      {live.length === 0 ? (
        <div className="empty">
          <h2>Create your first sequence</h2>
          <p>Start with a welcome email for new leads, then add a text a day later.</p>
          <NewSequenceButton label="Create a sequence" />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Status</th><th>Steps</th><th>In sequence now</th><th>Folder</th></tr></thead>
            <tbody>
              {live.map(s => (
                <tr key={s.id}>
                  <td><Link href={`/app/sequences/${s.id}`}>{s.name}</Link></td>
                  <td><span className={`badge badge-${s.status}`}>{STATUS[s.status]}</span></td>
                  <td>{s.steps}</td>
                  <td>{s.activeContacts}</td>
                  <td>{s.folderId ? folderName.get(s.folderId) ?? '' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
