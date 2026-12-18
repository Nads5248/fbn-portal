import { getMe, getActiveClient } from '@/lib/session';
import { ymd } from '@/lib/time';
import { Head } from '@/components/Head';
import { Uploader } from '@/components/Uploader';

const isImage = (n: string) => /\.(jpe?g|png|webp|gif|heic)$/i.test(n);

export default async function Library() {
  const { sb } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Library" title="Library" lede="Add a client first." />;
  const [{ data: assets }, { data: biz }] = await Promise.all([
    sb.from('assets').select('id, name, storage_path, created_at').eq('client_id', cid).order('created_at', { ascending: false }).limit(200),
    sb.from('clients').select('name').eq('id', cid).single(),
  ]);
  const { data: signed } = assets?.length ? await sb.storage.from('assets').createSignedUrls(assets.map((a) => a.storage_path), 3600) : { data: [] };
  const url = (path: string) => signed?.find((s) => s.path === path)?.signedUrl ?? undefined;
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Library`} title="Library" lede="Every photo and clip from your shoots in one place, so nothing gets re-shot or lost. The studio attaches these to posts." />
      <Uploader clientId={cid} />
      <div className="lib">
        {assets?.length ? assets.map((a, i) => (
          <a className="asset" key={a.id} href={url(a.storage_path)} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="thumb" style={{ background: ['#3a2f26', '#26303a', '#2f3a26', '#3a2630'][i % 4],
              backgroundImage: isImage(a.name) && url(a.storage_path) ? `url("${url(a.storage_path)}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }}>
              <span>{a.name.split('.').pop()?.toUpperCase()}</span></div>
            <span className="mono">{a.name}</span><span className="mono mute">{ymd(a.created_at)}</span>
          </a>
        )) : <p className="empty">No files yet.</p>}
      </div>
    </>
  );
}
