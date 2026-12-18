import { requireAdmin } from '@/lib/session';
import { stamp } from '@/lib/time';
import { Head } from '@/components/Head';

export default async function Activity() {
  const { sb } = await requireAdmin();
  const { data: rows } = await sb.from('activity_log').select('id, body, created_at, clients(name), actor:profiles(name)').order('created_at', { ascending: false }).limit(200);
  return (
    <>
      <Head crumb="FBN / Activity" title="Activity" lede="Who did what, and when. Entries by “System” come from publishing and the crawler." />
      <div className="panel">
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Client</th><th>What</th></tr></thead>
          <tbody>{(rows ?? []).map((r: any) => (
            <tr key={r.id}><td className="num">{stamp(r.created_at)}</td><td>{r.actor?.name ?? 'System'}</td><td>{r.clients?.name ?? '—'}</td><td>{r.body}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
