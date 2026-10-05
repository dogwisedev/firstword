'use client';
// The sidebar: Home, then sequences grouped by folder, with "+ Sequence" and "+ Folder".
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

type Folder = { id: string; name: string };
type Seq = { id: string; name: string; status: 'draft' | 'active' | 'paused' | 'archived'; folderId: string | null };

const STATUS_LABEL = { draft: 'Draft', active: 'On', paused: 'Paused', archived: 'Archived' } as const;

async function api(path: string, method: string, body?: unknown) {
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function SideNav({ folders, sequences }: { folders: Folder[]; sequences: Seq[] }) {
  const path = usePathname();
  const router = useRouter();
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [newFolder, setNewFolder] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const live = sequences.filter(s => s.status !== 'archived');
  const archived = sequences.filter(s => s.status === 'archived');
  const groups: { folder: Folder | null; items: Seq[] }[] = [
    ...folders.map(f => ({ folder: f, items: live.filter(s => s.folderId === f.id) })),
    { folder: null, items: live.filter(s => !s.folderId || !folders.some(f => f.id === s.folderId)) },
  ];

  async function newSequence(folderId: string | null = null) {
    setBusy(true);
    const { ok, data } = await api('/api/sequences', 'POST', { name: 'Untitled sequence', folderId });
    setBusy(false);
    if (ok) { router.push(`/app/sequences/${data.id}`); router.refresh(); }
  }

  async function saveFolder(e: FormEvent<HTMLFormElement>, id?: string) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (!name) { setNewFolder(false); setRenaming(null); return; }
    await (id ? api(`/api/folders/${id}`, 'PATCH', { name }) : api('/api/folders', 'POST', { name }));
    setNewFolder(false); setRenaming(null); router.refresh();
  }

  async function removeFolder(f: Folder) {
    if (!confirm(`Delete the folder "${f.name}"? Its sequences move to "No folder".`)) return;
    await api(`/api/folders/${f.id}`, 'DELETE');
    router.refresh();
  }

  const toggle = (id: string) => setClosed(c => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const item = (s: Seq) => (
    <li key={s.id}>
      <Link href={`/app/sequences/${s.id}`} className="side-seq" aria-current={path === `/app/sequences/${s.id}` ? 'page' : undefined}>
        <span className={`dot dot-${s.status}`} aria-label={STATUS_LABEL[s.status]} title={STATUS_LABEL[s.status]} />
        <span className="side-seq-name">{s.name}</span>
      </Link>
    </li>
  );

  return (
    <nav className="side-nav" aria-label="Main">
      <Link href="/app" className="side-link" aria-current={path === '/app' ? 'page' : undefined}>Home</Link>
      <Link href="/app/sequences" className="side-link" aria-current={path === '/app/sequences' ? 'page' : undefined}>Sequences</Link>
      <Link href="/app/designs" className="side-link" aria-current={path === '/app/designs' ? 'page' : undefined}>Designs</Link>
      <Link href="/app/reports" className="side-link" aria-current={path.startsWith('/app/reports') ? 'page' : undefined}>Reports</Link>
      <Link href="/app/activity" className="side-link" aria-current={path === '/app/activity' ? 'page' : undefined}>Activity</Link>
      <Link href="/app/senders" className="side-link" aria-current={path === '/app/senders' ? 'page' : undefined}>Senders</Link>
      <Link href="/app/team" className="side-link" aria-current={path === '/app/team' ? 'page' : undefined}>Team</Link>
      <Link href="/app/settings" className="side-link" aria-current={path === '/app/settings' ? 'page' : undefined}>Settings</Link>

      <div className="side-actions">
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => newSequence()}>+ Sequence</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNewFolder(true)}>+ Folder</button>
      </div>

      {newFolder && (
        <form className="side-folder-form" onSubmit={e => saveFolder(e)}>
          <input className="input input-sm" name="name" placeholder="Folder name" autoFocus maxLength={60} onBlur={e => e.currentTarget.form?.requestSubmit()} />
        </form>
      )}

      <div className="side-tree">
        {groups.map(({ folder, items }) => {
          if (!folder && items.length === 0) return null;
          const key = folder?.id ?? 'none';
          const open = !closed.has(key);
          return (
            <section key={key} className="side-group">
              {folder ? (
                renaming === folder.id ? (
                  <form className="side-folder-form" onSubmit={e => saveFolder(e, folder.id)}>
                    <input className="input input-sm" name="name" defaultValue={folder.name} autoFocus maxLength={60} onBlur={e => e.currentTarget.form?.requestSubmit()} />
                  </form>
                ) : (
                  <div className="side-folder">
                    <button type="button" className="side-folder-toggle" aria-expanded={open} onClick={() => toggle(key)}>
                      <span className="caret" aria-hidden="true">{open ? '▾' : '▸'}</span>{folder.name}
                      <span className="side-count">{items.length}</span>
                    </button>
                    <details className="side-menu">
                      <summary aria-label={`Folder options for ${folder.name}`}>⋯</summary>
                      <div className="side-menu-list">
                        <button type="button" onClick={() => newSequence(folder.id)}>New sequence here</button>
                        <button type="button" onClick={() => setRenaming(folder.id)}>Rename</button>
                        <button type="button" onClick={() => removeFolder(folder)}>Delete folder</button>
                      </div>
                    </details>
                  </div>
                )
              ) : folders.length > 0 && <div className="side-folder side-folder-plain">No folder</div>}
              {open && items.length > 0 && <ul className="side-list">{items.map(item)}</ul>}
              {open && folder && items.length === 0 && <p className="side-empty">Empty</p>}
            </section>
          );
        })}
        {live.length === 0 && <p className="side-empty">No sequences yet.</p>}
        {archived.length > 0 && (
          <section className="side-group">
            <button type="button" className="side-folder-toggle" aria-expanded={showArchived} onClick={() => setShowArchived(v => !v)}>
              <span className="caret" aria-hidden="true">{showArchived ? '▾' : '▸'}</span>Archived<span className="side-count">{archived.length}</span>
            </button>
            {showArchived && <ul className="side-list">{archived.map(item)}</ul>}
          </section>
        )}
      </div>
    </nav>
  );
}
