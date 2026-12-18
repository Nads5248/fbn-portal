import { requireAdmin } from '@/lib/session';
import { stamp } from '@/lib/time';
import { Head } from '@/components/Head';
import { runCrawler, handleAlert } from '../more-actions';

const KIND: Record<string, string> = { comment: 'Comment', dm: 'Message', post_check: 'Post check', account: 'Account', trend: 'Trend' };

export default async function Crawler({ searchParams }: { searchParams: { ok?: string } }) {
  const { sb } = await requireAdmin();
  const [{ data: alerts }, { data: lastRun }] = await Promise.all([
    sb.from('crawler_alerts').select('*, clients(name)').order('created_at', { ascending: false }).limit(200),
    sb.from('activity_log').select('created_at').is('client_id', null).like('body', 'Crawler ran%').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const open = (alerts ?? []).filter((a) => !a.handled_at), done = (alerts ?? []).filter((a) => a.handled_at).slice(0, 40);
  const Row = ({ a }: { a: any }) => (
    <div className="need">
      <div><div className="mono mute">{stamp(a.created_at)} · {a.clients?.name} · {KIND[a.kind] ?? a.kind}</div>{a.body}</div>
      {a.handled_at ? <span className="tag ok">Handled</span>
        : <form action={handleAlert}><input type="hidden" name="id" value={a.id} /><button className="btn ghost small">Mark handled</button></form>}
    </div>
  );
  return (
    <>
      <Head crumb="FBN / Crawler" title="Crawler" ok={searchParams.ok}
        lede="Runs every morning on each connected account: pulls stats, flags unanswered questions and unread messages, checks posts went out, and turns standout posts into ideas." />
      <form action={runCrawler} className="actions" style={{ marginBottom: 16, alignItems: 'center' }}>
        <button className="btn">Run now</button><span className="mono mute">{lastRun ? `Last run ${stamp(lastRun.created_at)}` : 'Not run yet'}</span>
      </form>
      <section className="panel"><h2>Open ({open.length})</h2>{open.length ? open.map((a) => <Row key={a.id} a={a} />) : <p className="mute" style={{ margin: 0 }}>All clear.</p>}</section>
      <section className="panel"><h2>Handled</h2>{done.length ? done.map((a) => <Row key={a.id} a={a} />) : <p className="mute" style={{ margin: 0 }}>None yet.</p>}</section>
    </>
  );
}
