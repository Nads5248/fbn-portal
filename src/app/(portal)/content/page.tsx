import Link from 'next/link';
import { getMe, getActiveClient } from '@/lib/session';
import { STAGES, NEXT_STAGE, stageLabel, tabOf, type Stage } from '@/lib/stages';
import { addDays, hm, ymd } from '@/lib/time';
import { Head } from '@/components/Head';
import { approvePost, requestChanges, createPost, movePost, editCaption, markLive, retryPost, attachAsset, setTargets, setFeatured } from '../actions';

const SHADES = ['#3a2f26', '#26303a', '#2f3a26', '#3a2630', '#30303a', '#3a3626'];
const DONE: Record<string, string> = { approved: 'Approved. It will go out as scheduled.', changes: "Sent. We'll revise it and send it back for approval.", accounts: 'Saved. The post will go to the accounts you picked.' };
const PLAT: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };
const STATUS: Record<string, string> = { pending: '', processing: ' · processing', live: ' · live', failed: ' · failed' };
const isImage = (n?: string) => !!n && /\.(jpe?g|png|webp|gif)$/i.test(n);

export default async function Content({ searchParams }: { searchParams: { stage?: string; error?: string; done?: string } }) {
  const { sb, me } = await getMe();
  const admin = me.role === 'admin';
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Content" title="Content" lede="Add a client first, then their posts show up here." />;

  const tabs = STAGES.filter(([k]) => admin || k !== 'failed');
  const stage = (tabs.some(([k]) => k === searchParams.stage) ? searchParams.stage : 'awaiting_approval') as Stage;
  const [{ data: posts }, { data: biz }, { data: assets }, { data: accts }, { data: people }] = await Promise.all([
    sb.from('posts').select('*, asset:assets(name, storage_path), post_targets(account_id, status, error)').eq('client_id', cid).order('scheduled_for', { nullsFirst: false }),
    sb.from('clients').select('name').eq('id', cid).single(),
    admin ? sb.from('assets').select('id, name').eq('client_id', cid).order('created_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    sb.from('social_accounts').select('id, platform, handle').eq('client_id', cid).order('platform').order('connected_at'),
    sb.from('profiles').select('id, name, client_role').eq('client_id', cid).eq('role', 'client').order('name'),
  ]);
  const accounts = (accts ?? []) as { id: string; platform: string; handle: string | null }[];
  const acctName = (id: string) => { const a = accounts.find((x) => x.id === id); return a ? `${PLAT[a.platform] ?? a.platform} ${a.handle ?? ''}`.trim() : 'Disconnected account'; };
  const personName = (id?: string | null) => people?.find((x) => x.id === id)?.name;
  const owner = me.role === 'client' && me.client_role === 'owner';
  const hasOwner = (people ?? []).some((x) => x.client_role === 'owner');
  const canPick = (p: any) => admin || owner || p.featured_user === me.id;
  const canApprove = (p: any) => !admin && (owner || p.featured_user === me.id || !hasOwner);

  const AccountBoxes = ({ picked }: { picked: string[] }) => accounts.length ? (
    <div className="actions" style={{ flexWrap: 'wrap' }}>
      {accounts.map((a) => (
        <label key={a.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <input type="checkbox" name="accounts" value={a.id} defaultChecked={picked.includes(a.id)} />{PLAT[a.platform] ?? a.platform} {a.handle}
        </label>
      ))}
    </div>
  ) : <p className="mute" style={{ margin: 0, fontSize: 13 }}>No accounts connected yet. Connect them on the Accounts page, or post by hand.</p>;
  const PersonSelect = ({ value }: { value?: string | null }) => (
    <select name="featured" defaultValue={value ?? ''}>
      <option value="">Nobody in particular</option>
      {people?.map((x) => <option key={x.id} value={x.id}>{x.name}{x.client_role === 'owner' ? ' (super admin)' : ''}</option>)}
    </select>
  );
  const all = (posts ?? []) as any[];
  const list = all.filter((p) => tabOf(p.stage) === stage);
  const paths = list.filter((p) => isImage(p.asset?.name)).map((p) => p.asset.storage_path);
  const { data: signed } = paths.length ? await sb.storage.from('assets').createSignedUrls(paths, 3600) : { data: [] };
  const thumb = (p: any) => signed?.find((s) => s.path === p.asset?.storage_path)?.signedUrl;

  const AssetSelect = ({ value }: { value?: string }) => (
    <select name="asset" defaultValue={value ?? ''}>
      <option value="">No file (Facebook text post)</option>
      {assets?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );

  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Content`} title="Content"
        lede={admin ? 'Each post moves left to right. The client approves before anything is scheduled; scheduled posts publish on their own at their time.' : "Nothing is posted until it's approved by your super admin or the person filmed. Ask for changes and we'll revise."}
        error={searchParams.error} ok={searchParams.done ? DONE[searchParams.done] : undefined} />

      {admin && (
        <details className="panel" style={{ marginBottom: 20 }}>
          <summary style={{ fontSize: 15, color: 'var(--text)', margin: 0 }}>New post for {biz?.name}</summary>
          <form action={createPost} className="form" style={{ marginTop: 14 }}>
            <label>Caption<textarea name="caption" required /></label>
            <div className="row r3">
              <label>Date<input type="date" name="date" defaultValue={ymd(addDays(new Date(), 3))} /></label>
              <label>Time (Montréal)<input type="time" name="time" defaultValue="10:00" /></label>
              <label>Person filmed<PersonSelect /></label>
            </div>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="mute" style={{ fontSize: 13, marginBottom: 6 }}>Post to</legend>
              <AccountBoxes picked={accounts.map((a) => a.id)} />
            </fieldset>
            <div className="row r2">
              <label>Format<select name="format"><option>Post</option><option>Reel</option><option>Carousel</option></select></label>
              <label>Photo or video from the library<AssetSelect /></label>
            </div>
            <label style={{ maxWidth: 320 }}>If no account is picked, post by hand on<select name="platform">{['TikTok', 'Instagram', 'Facebook'].map((p) => <option key={p}>{p}</option>)}</select></label>
            <div><button className="btn">Send to client for approval</button></div>
          </form>
        </details>
      )}

      <nav className="stages" aria-label="Stages" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map(([k, label], i) => (
          <Link key={k} href={`/content?stage=${k}`} className={`stage ${stage === k ? 'on' : ''}`} aria-current={stage === k ? 'page' : undefined}>
            <span className="mono">{i < 5 ? `0${i + 1}` : '↺'} {all.filter((p) => tabOf(p.stage) === k).length}</span><strong>{label}</strong>
          </Link>
        ))}
      </nav>

      <div className="panel" style={{ padding: '2px 18px' }}>
        {list.length === 0 && <p className="empty">No posts in {stageLabel(stage).toLowerCase()}.</p>}
        {list.map((p) => {
          const next = NEXT_STAGE[p.stage as Stage];
          const img = thumb(p);
          const targets = (p.post_targets ?? []) as { account_id: string; status: string; error: string | null }[];
          const auto = targets.length > 0;
          const open = p.stage !== 'live' && p.stage !== 'publishing';
          return (
            <div className="post" key={p.id}>
              <div className="thumb" style={{ background: SHADES[p.id.charCodeAt(0) % SHADES.length], backgroundImage: img ? `url("${img}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }}>
                <span>{p.format.toUpperCase()}</span></div>
              <div>
                <div className="meta">{p.scheduled_for ? `${ymd(p.scheduled_for)} ${hm(p.scheduled_for)}` : 'Date to be set'}
                  {auto ? '' : ` · ${p.platform} (by hand)`}{personName(p.featured_user) ? ` · filmed: ${personName(p.featured_user)}` : ''}
                  {p.asset ? ` · ${p.asset.name}` : ''}{p.stage === 'publishing' ? ' · publishing now' : ''}
                  {admin && p.stage === 'scheduled' ? (auto ? ' · publishes automatically' : ' · post by hand') : ''}</div>
                {auto && <div className="actions" style={{ flexWrap: 'wrap', margin: '6px 0' }}>{targets.map((t) => (
                  <span key={t.account_id} className={`tag ${t.status === 'live' ? 'ok' : t.status === 'failed' ? 'off' : 'dot'}`} title={t.error ?? undefined}>{acctName(t.account_id)}{STATUS[t.status]}</span>
                ))}</div>}
                <p>{p.caption}</p>
                {p.change_note && <div className="note">{p.change_note}</div>}
                {open && canPick(p) && (
                  <details>
                    <summary>Pick accounts</summary>
                    <form action={setTargets} className="form">
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="stage" value={stage} />
                      <AccountBoxes picked={targets.map((t) => t.account_id)} />
                      <div><button className="btn small">Save accounts</button></div>
                    </form>
                  </details>
                )}
                {admin && open && (
                  <details>
                    <summary>Edit caption, file or person filmed</summary>
                    <form action={setFeatured} className="actions" style={{ marginBottom: 10 }}>
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="stage" value={stage} />
                      <PersonSelect value={p.featured_user} /><button className="btn ghost small">Save person</button>
                    </form>
                    <form action={editCaption} className="form">
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="stage" value={stage} />
                      <textarea name="caption" defaultValue={p.caption} required aria-label="Caption" />
                      <div><button className="btn small">Save caption</button></div>
                    </form>
                    <form action={attachAsset} className="actions" style={{ marginTop: 10 }}>
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="stage" value={stage} />
                      <AssetSelect value={p.asset_id ?? undefined} /><button className="btn ghost small">Attach</button>
                    </form>
                  </details>
                )}
                {canApprove(p) && p.stage === 'awaiting_approval' && (
                  <details>
                    <summary>Ask for changes</summary>
                    <form action={requestChanges} className="form">
                      <input type="hidden" name="id" value={p.id} />
                      <textarea name="note" placeholder="What should we change?" required aria-label="What should change" />
                      <div><button className="btn small ghost">Send to studio</button></div>
                    </form>
                  </details>
                )}
              </div>
              <div className="side">
                {canApprove(p) && p.stage === 'awaiting_approval' && (
                  <form action={approvePost}><input type="hidden" name="id" value={p.id} /><button className="btn small">Approve</button></form>
                )}
                {admin && next && (
                  <form action={movePost}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="from" value={p.stage} />
                    <button className="btn small">Move to {stageLabel(next).toLowerCase()}</button></form>
                )}
                {admin && p.stage === 'failed' && (
                  <form action={retryPost}><input type="hidden" name="id" value={p.id} /><button className="btn small">Try again</button></form>
                )}
                {admin && (p.stage === 'failed' || (p.stage === 'scheduled' && !auto)) && (
                  <form action={markLive}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="from" value={stage} />
                    <button className="btn ghost small">Mark live (posted by hand)</button></form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
