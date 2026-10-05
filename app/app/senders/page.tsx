// Senders now live on the Team page. Keeps old links (and Gmail's return address) working.
import { redirect } from 'next/navigation';

export default async function SendersMoved({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = new URLSearchParams(Object.entries(await searchParams).filter((e): e is [string, string] => typeof e[1] === 'string'));
  redirect(`/app/team${q.size ? `?${q}` : ''}`);
}
