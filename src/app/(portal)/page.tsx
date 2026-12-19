import Link from 'next/link';
import { getMe, getActiveClient } from '@/lib/session';
import { addDays, hm, ymd } from '@/lib/time';
import { stageLabel } from '@/lib/stages';
import { Head } from '@/components/Head';
import { Timeline, type TimelinePost } from '@/components/Timeline';

export default async function Overview() {
  const { sb, me } = await getMe();
  const now = new Date();
  const windowStart = addDays(now, -2).toISOString(), windowEnd = addDays(now, 7).toISOString();

  if (me.role === 'admin') {
    const [{ data: clients }, { data: posts }, { data: msgs }, { data: alerts }, { data: unpaid }] = await Promise.all([
      sb.from('clients').select('id, name, plan').is('archived_at', null).order('name'),
      sb.from('posts').select('id, client_id, scheduled_for, caption, platform, stage'),
      sb.from('messages').select('client_id, created_at, author:profiles(role)').order('created_at', { ascending: false }).limit(500),
      sb.from('crawler_alerts').select('client_id').is('handled_at', null),
      sb.from('invoices').select('client_id, due_on').neq('status', 'paid'),
    ]);
    const today = ymd(now);
    const names = Object.fromEntries((clients ?? []).map((c) => [c.id, c.name]));
    const lastMsg = new Map<string, string>();
    (msgs ?? []).forEach((m: any) => { if (!lastMsg.has(m.client_id)) lastMsg.set(m.client_id, m.author?.role); });
    const week = (posts ?? []).filter((p) => p.scheduled_for && p.scheduled_for >= windowStart && p.scheduled_for <= windowEnd) as TimelinePost[];
    const count = (cid: string, stage: string) => (posts ?? []).filter((p) => p.client_id === cid && p.stage === stage).length;

    return (
      <>
        <Head crumb="FBN / All clients" title={`Good to see you, ${me.name}.`} lede="Everything across your clients this week. Red means someone is waiting on us." />
        <section><Timeline posts={week} names={names} /></section>
        <section className="panel">
          <h2>Clients</h2>
          {clients?.length ? (
            <table>
              <thead><tr><th>Client</th><th>With client</th><th>Changes asked</th><th>Scheduled</th><th>Crawler flags</th><th>Messages</th><th>Billing</th></tr></thead>
              <tbody>{clients.map((c) => (
                <tr key={c.id}>
                  <td><Link className="btn ghost small" href={`/go?c=${c.id}&to=/content`}>{c.name}</Link></td>
                  <td className="num">{count(c.id, 'awaiting_approval')}</td>
                  <td className="num">{count(c.id, 'changes_requested') ? <span className="tag dot">{count(c.id, 'changes_requested')}</span> : 0}</td>
                  <td className="num">{count(c.id, 'scheduled')}</td>
                  <td className="num">{(alerts ?? []).filter((a) => a.client_id === c.id).length}</td>
                  <td>{lastMsg.get(c.id) === 'client' ? <span className="tag dot">Waiting on you</span> : <span className="tag off">Up to date</span>}</td>
                  <td>{(() => { const u = (unpaid ?? []).filter((i) => i.client_id === c.id); return !u.length ? <span className="tag ok">Paid up</span>
                    : u.some((i) => i.due_on < today) ? <span className="tag dot">Overdue</span> : <span className="tag off">{u.length} due</span>; })()}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p className="mute" style={{ margin: 0 }}>No clients yet. <Link href="/clients">Add your first one.</Link></p>}
        </section>
      </>
    );
  }

  const cid = (await getActiveClient())!;
  const [{ data: posts }, { data: biz }, { data: quiz }, { data: inv }, { data: stats }] = await Promise.all([
    sb.from('posts').select('id, client_id, scheduled_for, caption, platform, stage').eq('client_id', cid).order('scheduled_for'),
    sb.from('clients').select('name').eq('id', cid).single(),
    sb.from('questionnaires').select('id').eq('client_id', cid).eq('from_party', 'admin').is('answers', null),
    sb.from('invoices').select('number, amount_cents, due_on').eq('client_id', cid).neq('status', 'paid').order('due_on'),
    sb.from('account_stats').select('platform, followers, engagement_rate, captured_on').eq('client_id', cid).order('captured_on', { ascending: false }).limit(2),
  ]);
  const week = (posts ?? []).filter((p) => p.scheduled_for && p.scheduled_for >= windowStart && p.scheduled_for <= windowEnd) as TimelinePost[];
  const waiting = (posts ?? []).filter((p) => p.stage === 'awaiting_approval');
  const upcoming = (posts ?? []).filter((p) => p.stage === 'scheduled' && p.scheduled_for && p.scheduled_for >= now.toISOString()).slice(0, 4);

  return (
    <>
      <Head crumb={`FBN / ${biz?.name ?? ''}`} title={`Hi ${me.name.split(' ')[0]}.`} lede="Here's what's going out this week and what we need from you." />
      <section><Timeline posts={week} /></section>
      <div className="row r2">
        <div className="panel">
          <h2>Needs you</h2>
          {waiting.length > 0 && <div className="need"><span>{waiting.length} post{waiting.length > 1 ? 's' : ''} waiting for your approval</span><Link className="btn small" href="/content?stage=awaiting_approval">Review</Link></div>}
          {(quiz?.length ?? 0) > 0 && <div className="need"><span>{quiz!.length} questionnaire{quiz!.length > 1 ? 's' : ''} to fill out</span><Link className="btn small" href="/questionnaires">Answer</Link></div>}
          {(inv?.length ?? 0) > 0 && <div className="need"><span>Invoice {inv![0].number}: ${(inv![0].amount_cents / 100).toFixed(2)} due {inv![0].due_on}</span><Link className="btn small" href="/billing">View</Link></div>}
          {!waiting.length && !quiz?.length && !inv?.length && <p className="mute" style={{ margin: 0 }}>Nothing right now. We&apos;ll let you know.</p>}
          {stats?.[0] && <p className="mute" style={{ margin: '14px 0 0', fontSize: 14 }}>{stats[0].followers?.toLocaleString()} followers on {stats[0].platform === 'instagram' ? 'Instagram' : 'Facebook'}{stats[0].engagement_rate != null ? ` · ${stats[0].engagement_rate}% engagement` : ''} · <Link href="/performance">Performance</Link></p>}
        </div>
        <div className="panel">
          <h2>Going out next</h2>
          {upcoming.length ? upcoming.map((p) => (
            <div className="need" key={p.id}><span>{p.caption.slice(0, 60)}{p.caption.length > 60 ? '…' : ''}</span><span className="mono mute">{ymd(p.scheduled_for!)} {hm(p.scheduled_for!)}</span></div>
          )) : <p className="mute" style={{ margin: 0 }}>Nothing scheduled yet. {stageLabel('in_production')} posts show up here once you approve them.</p>}
        </div>
      </div>
    </>
  );
}
