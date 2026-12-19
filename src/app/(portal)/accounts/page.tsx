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
  const metaReady = !!process.env.META_APP_ID;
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
                : key === 'tiktok' ? null
                : metaReady ? <a className="btn small" href={`/api/meta/connect?c=${cid}`}>Connect {key === 'instagram' ? 'Instagram' : 'Facebook'}</a>
                : <span className="tag off">Opening soon</span>}
            </div>
          );
        })}
      </div>
      {!metaReady && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <p style={{ margin: 0 }}>Connecting Facebook and Instagram opens soon. Until then, the studio publishes your approved posts by hand, so nothing is held up.</p>
        </div>
      )}
      <div className="panel" style={{ marginBottom: 20 }}>
        <h2>Your data</h2>
        <div className="need">
          <span>Download a copy of everything the portal holds for {biz?.name}: posts, messages, questionnaires, ideas, stats and invoices.</span>
          <a className="btn ghost small" href="/api/export">Download</a>
        </div>
        <div className="need">
          <span>To have your data deleted, follow the steps in the privacy policy.</span>
          <a className="btn ghost small" href="/privacy#delete">How to delete</a>
        </div>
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
