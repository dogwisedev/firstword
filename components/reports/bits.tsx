// Shared pieces for the Reports pages. Server components: no client JavaScript needed.
import Link from 'next/link';
import { RANGES, type Range } from '@/lib/reports/queries';

export const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}%` : '—');
export const num = (n: number) => n.toLocaleString('en-US');

export function RangeTabs({ days, base }: { days: Range; base: string }) {
  return (
    <nav className="tabs" aria-label="Date range">
      {RANGES.map(r => <Link key={r} href={`${base}?days=${r}`} className={r === days ? 'on' : ''} aria-current={r === days ? 'page' : undefined}>Last {r} days</Link>)}
    </nav>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="stat"><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong>{sub && <span className="hint">{sub}</span>}</div>;
}

/** Bars: messages sent per day. The darker part of each bar is replies. */
export function DailyChart({ data, tz }: { data: { day: string; sent: number; replied: number }[]; tz: string }) {
  const max = Math.max(1, ...data.map(d => d.sent));
  const W = 720, H = 180, pad = 24, bw = (W - pad) / data.length;
  const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const total = data.reduce((n, d) => n + d.sent, 0);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label={`${num(total)} messages sent over ${data.length} days, highest ${num(max)} in a day`}>
        <text x="0" y="12" className="chart-axis">{num(max)}</text>
        <line x1={pad} x2={W} y1={H} y2={H} className="chart-base" />
        {data.map((d, i) => {
          const h = (d.sent / max) * (H - 20), r = (d.replied / max) * (H - 20), x = pad + i * bw + bw * 0.15, w = bw * 0.7;
          return (
            <g key={d.day}>
              <title>{`${label(d.day)}: ${d.sent} sent, ${d.replied} replied`}</title>
              <rect x={x} y={H - h} width={w} height={h} className="bar-sent" rx="2" />
              {r > 0 && <rect x={x} y={H - r} width={w} height={r} className="bar-replied" rx="2" />}
            </g>
          );
        })}
        {[0, Math.floor(data.length / 2), data.length - 1].map(i => (
          <text key={i} x={pad + i * bw + bw / 2} y={H + 18} textAnchor="middle" className="chart-axis">{label(data[i]!.day)}</text>
        ))}
      </svg>
      <figcaption className="hint"><span className="key key-sent" /> Sent <span className="key key-replied" /> Replied · Days in {tz.replace(/_/g, ' ')}</figcaption>
    </figure>
  );
}
