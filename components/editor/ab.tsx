'use client';
// The A/B part of a step: version tabs, and how each version is doing.
import type { EStep } from './types';

export type VersionStats = { variant: string; sent: number; emailSent: number; opened: number; clicked: number; replied: number };
type Variant = EStep['variants'][number];
export const NEXT_KEYS = ['B', 'C', 'D'] as const;
const MIN_PER_VERSION = 10;
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}%` : '—');

export function VersionTabs({ step, active, onPick, onAdd, onRemove }: {
  step: EStep; active: string; onPick: (k: string) => void; onAdd: () => void; onRemove: (k: string) => void;
}) {
  const keys = ['A', ...step.variants.map(v => v.key)];
  return (
    <div className="ab-tabs" role="tablist" aria-label="Versions">
      {keys.map(k => (
        <span key={k} className={`ab-tab${k === active ? ' on' : ''}`}>
          <button type="button" role="tab" aria-selected={k === active} onClick={() => onPick(k)}>Version {k}</button>
          {k !== 'A' && k === active && <button type="button" className="ab-x" aria-label={`Remove version ${k}`} onClick={() => onRemove(k)}>✕</button>}
        </span>
      ))}
      {keys.length < 4 && <button type="button" className="ab-add" onClick={onAdd}>+ Version</button>}
    </div>
  );
}

/** Results per version, the leader (by replies, or opens before any replies), and "Keep". */
export function VersionResults({ step, stats, onKeep }: { step: EStep; stats: VersionStats[]; onKeep: (k: string) => void }) {
  const keys = ['A', ...step.variants.map(v => v.key)];
  const rows = keys.map(k => stats.find(s => s.variant === k) ?? { variant: k, sent: 0, emailSent: 0, opened: 0, clicked: 0, replied: 0 });
  const isEmail = step.channel === 'email';
  const anyReplies = rows.some(r => r.replied > 0);
  const score = (r: VersionStats) => (anyReplies || !isEmail ? (r.sent ? r.replied / r.sent : 0) : (r.emailSent ? r.opened / r.emailSent : 0));
  const enough = rows.every(r => r.sent >= MIN_PER_VERSION);
  const best = enough ? rows.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
  const leader = best && rows.filter(r => score(r) === score(best)).length === 1 ? best.variant : null;
  return (
    <div className="ab-results">
      <div className="ab-head">
        <strong>A/B test</strong>
        <span className="hint">Contacts are split evenly between {keys.length} versions.
          {!enough && ` Results firm up after ${MIN_PER_VERSION} sends per version.`}
          {leader && ` Leading by ${anyReplies || !isEmail ? 'reply' : 'open'} rate.`}</span>
      </div>
      <table className="ab-table">
        <thead><tr><th>Version</th><th>Sent</th>{isEmail && <th>Opened</th>}{isEmail && <th>Clicked</th>}<th>Replied</th><th /></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.variant} className={r.variant === leader ? 'lead' : ''}>
            <td><span className="ab-v"><span className="ab-key">{r.variant}</span>{r.variant === leader && <span className="badge badge-active">Leading</span>}</span></td>
            <td>{r.sent}</td>
            {isEmail && <td>{pct(r.opened, r.emailSent)}</td>}{isEmail && <td>{pct(r.clicked, r.emailSent)}</td>}
            <td>{pct(r.replied, r.sent)}</td>
            <td><button type="button" className="btn btn-quiet" onClick={() => onKeep(r.variant)}>Keep this version</button></td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}

/** Copy of version A's content to start a new version from. */
export function newVersion(step: EStep, key: Variant['key']): Variant {
  return { key, subject: step.channel === 'email' ? step.subject ?? '' : null, body: step.body, designId: step.designId };
}
