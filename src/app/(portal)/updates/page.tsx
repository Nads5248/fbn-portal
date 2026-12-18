import Link from 'next/link';
import { getMe } from '@/lib/session';
import { stamp } from '@/lib/time';
import { Head } from '@/components/Head';

export default async function Updates() {
  const { sb, me } = await getMe();
  const { data: notes } = await sb.from('notifications').select('id, body, link, client_id, read_at, created_at').order('created_at', { ascending: false }).limit(50);
  const unread = (notes ?? []).filter((n) => !n.read_at).map((n) => n.id);
  if (unread.length) await sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unread);
  const href = (n: any) => !n.link ? null : me.role === 'admin' && n.client_id ? `/go?c=${n.client_id}&to=${encodeURIComponent(n.link)}` : n.link;
  return (
    <>
      <Head crumb="FBN / Updates" title="Updates" lede="Approvals, messages and anything else that needs you." />
      <div className="panel">
        {notes?.length ? notes.map((n) => (
          <div className="need" key={n.id}>
            <div>{!n.read_at && <span className="tag dot" style={{ marginRight: 8 }}>New</span>}{n.body}<div className="mono mute">{stamp(n.created_at)}</div></div>
            {href(n) && <Link className="btn ghost small" href={href(n)!}>Open</Link>}
          </div>
        )) : <p className="mute" style={{ margin: 0 }}>Nothing yet.</p>}
      </div>
    </>
  );
}
