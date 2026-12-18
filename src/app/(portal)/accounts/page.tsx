import { getMe, getActiveClient } from '@/lib/session';
import { stamp } from '@/lib/time';
import { Head } from '@/components/Head';
import { disconnect } from './actions';

const PLATFORMS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']] as const;

export default async function Accounts({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Accounts" title="Connected accounts" lede="Add a client first." />;
  const [{ data: accts }, { data: biz }] = await Promise.all([
    sb.from('social_accounts').select('id, platform, handle, connected_at').eq('client_id', cid),
    sb.from('clients').select('name').eq('id', cid).single(),
  ]);
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Accounts`} title="Connected accounts" ok={searchParams.ok} error={searchParams.error}
        lede="Connecting lets the studio publish approved posts and read your stats and comments. You can disconnect at any time." />
      <div className="panel" style={{ marginBottom: 20 }}>
        {PLATFORMS.map(([key, label]) => {
          const a = accts?.find((x) => x.platform === key);
          return (
            <div className="need" key={key}>
              <div><b style={{ fontWeight: 500 }}>{label}</b>
                <div className="mono mute">{a ? `${a.handle} · connected ${stamp(a.connected_at)}` : key === 'tiktok' ? 'Coming later. The studio posts TikToks by hand for now.' : 'Not connected'}</div></div>
              {a ? <form action={disconnect}><input type="hidden" name="id" value={a.id} /><button className="btn ghost small">Disconnect</button></form>
                : key !== 'tiktok' && <a className="btn small" href={`/api/meta/connect?c=${cid}`}>Connect {key === 'instagram' ? 'Instagram' : 'Facebook'}</a>}
            </div>
          );
        })}
      </div>
      <div className="panel">
        <h2>Before you connect</h2>
        <ol className="mute" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Instagram has to be a professional account (Business or Creator), linked to {me.role === 'admin' ? 'the client’s' : 'your'} Facebook Page.</li>
          <li>Facebook and Instagram connect together: you sign in with Facebook once and pick the Page.</li>
          <li>Whoever connects must be an admin of that Page.</li>
        </ol>
      </div>
    </>
  );
}
