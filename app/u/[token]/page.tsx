import { readToken, isUnsubscribed } from '@/lib/engine/tracking';

export const metadata = { title: 'Unsubscribe', robots: { index: false } };

export default async function UnsubscribePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await params;
  const p = readToken(token, 'u');
  const done = p ? (await searchParams).done === '1' || await isUnsubscribed(p[0]!, p[2]!) : false;
  return (
    <main className="legal">
      {!p ? (
        <><h1>This link doesn’t work</h1><p>It may have been copied incompletely. Use the unsubscribe link in the email again, or reply to the email and ask to be removed.</p></>
      ) : done ? (
        <><h1>You’re unsubscribed</h1><p><strong>{p[2]}</strong> won’t get any more of these emails.</p></>
      ) : (
        <>
          <h1>Unsubscribe</h1>
          <p>Stop these emails to <strong>{p[2]}</strong>?</p>
          <form method="post" action={`/api/unsubscribe/${token}`}>
            <input type="hidden" name="confirm" value="1" />
            <button className="btn btn-primary btn-auto">Unsubscribe</button>
          </form>
        </>
      )}
    </main>
  );
}
