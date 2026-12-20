import { getMe, getActiveClient } from '@/lib/session';
import { addDays, ymd } from '@/lib/time';
import { Head } from '@/components/Head';

type Row = { account_id: string | null; platform: string; captured_on: string; followers: number | null; reach: number | null; engagement_rate: number | null };

function Chart({ rows, name }: { rows: Row[]; name: string }) {
  const pts = rows.filter((r) => r.followers != null);
  if (pts.length < 2) return <p className="mute">The chart appears after two days of data.</p>;
  const W = 640, H = 180, f = pts.map((r) => r.followers!), max = Math.max(...f), min = Math.min(...f);
  const x = (i: number) => 30 + (i * (W - 50)) / (pts.length - 1), y = (v: number) => H - 24 - ((v - min) / (max - min || 1)) * (H - 50);
  const every = Math.ceil(pts.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${name} followers from ${f[0]} to ${f.at(-1)} over ${pts.length} days`}>
      <line x1="30" x2={W - 20} y1={H - 24} y2={H - 24} stroke="#242424" />
      <path d={pts.map((r, i) => `${i ? 'L' : 'M'}${x(i)} ${y(r.followers!)}`).join(' ')} fill="none" stroke="#efede8" strokeWidth="2" />
      <circle cx={x(pts.length - 1)} cy={y(f.at(-1)!)} r="4" fill="#e2372f" />
      <text x={x(pts.length - 1)} y={y(f.at(-1)!) - 10} textAnchor="end" style={{ fill: '#efede8' }}>{f.at(-1)}</text>
      {pts.map((r, i) => i % every === 0 && <text key={r.captured_on} x={x(i)} y={H - 8} textAnchor="middle">{r.captured_on.slice(5)}</text>)}
    </svg>
  );
}

export default async function Performance() {
  const { sb } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Performance" title="Performance" lede="Add a client first." />;
  const since = ymd(addDays(new Date(), -90));
  const [{ data: stats }, { data: biz }, { count: live }, { data: accts }] = await Promise.all([
    sb.from('account_stats').select('account_id, platform, captured_on, followers, reach, engagement_rate').eq('client_id', cid).gte('captured_on', since).order('captured_on'),
    sb.from('clients').select('name').eq('id', cid).single(),
    sb.from('posts').select('id', { count: 'exact', head: true }).eq('client_id', cid).eq('stage', 'live').gte('updated_at', addDays(new Date(), -30).toISOString()),
    sb.from('social_accounts').select('id, platform, handle').eq('client_id', cid).order('platform').order('connected_at'),
  ]);
  const withData = (accts ?? []).filter((a) => (stats ?? []).some((s) => s.account_id === a.id));
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Performance`} title="Performance" lede="Read from your connected accounts every morning. Engagement is the average likes and comments on your last 10 posts, divided by followers." />
      {!withData.length && <div className="panel"><p className="mute" style={{ margin: 0 }}>Numbers start the morning after an account is connected. {live ? `${live} posts went live in the last 30 days.` : ''}</p></div>}
      {withData.map((a) => {
        const p = a.platform;
        const rows = (stats ?? []).filter((s) => s.account_id === a.id) as Row[];
        const last = rows.at(-1)!, first = rows.find((r) => r.followers != null);
        const name = `${p === 'instagram' ? 'Instagram' : p === 'facebook' ? 'Facebook' : p} ${a.handle ?? ''}`.trim();
        const gain = last.followers != null && first?.followers != null ? last.followers - first.followers : null;
        return (
          <section key={a.id}>
            <h2>{name}</h2>
            <div className="row r3" style={{ marginBottom: 16 }}>
              <div className="panel"><div className="mute">Followers</div><div className="figure">{last.followers?.toLocaleString() ?? '—'}{gain != null && <small>{gain >= 0 ? '+' : ''}{gain} since {first!.captured_on}</small>}</div></div>
              <div className="panel"><div className="mute">Engagement rate</div><div className="figure">{last.engagement_rate != null ? `${last.engagement_rate}%` : '—'}</div></div>
              <div className="panel"><div className="mute">Reach yesterday</div><div className="figure">{last.reach?.toLocaleString() ?? '—'}{p === 'instagram' && live ? <small>{live} posts live this month</small> : null}</div></div>
            </div>
            <div className="panel"><h2>Followers, daily</h2><Chart rows={rows} name={name} /></div>
          </section>
        );
      })}
    </>
  );
}
