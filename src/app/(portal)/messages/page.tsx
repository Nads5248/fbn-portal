import { getMe, getActiveClient } from '@/lib/session';
import { stamp } from '@/lib/time';
import { Head } from '@/components/Head';
import { sendMessage } from '../actions';

export default async function Messages({ searchParams }: { searchParams: { error?: string } }) {
  const { sb, me } = await getMe();
  const admin = me.role === 'admin';
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Messages" title="Messages" lede="Add a client first." />;
  const [{ data: msgs }, { data: biz }] = await Promise.all([
    sb.from('messages').select('id, body, created_at, author_id, author:profiles(name, role)').eq('client_id', cid).order('created_at').limit(300),
    sb.from('clients').select('name').eq('id', cid).single(),
  ]);
  const mySide = admin ? 'admin' : 'client';
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Messages`} title="Messages" error={searchParams.error}
        lede={admin ? 'Replies come from the studio. Nadeem and Andrew both see this thread.' : 'Ask anything. Nadeem or Andrew will reply, usually the same day.'} />
      <div className="panel">
        <div className="thread">
          {msgs?.length ? msgs.map((m: any) => (
            <div key={m.id} className={`msg ${m.author?.role === mySide ? 'me' : ''}`}>
              <div className="who2">{m.author?.name ?? 'Former contact'}{m.author?.role === 'admin' ? ' (studio)' : ''} · <span className="mono">{stamp(m.created_at)}</span></div>
              <div className="body">{m.body}</div>
            </div>
          )) : <p className="empty">No messages yet.</p>}
        </div>
        <form action={sendMessage} className="compose">
          <textarea name="body" placeholder="Write a message" required maxLength={5000} aria-label="Message" />
          <button className="btn">Send</button>
        </form>
      </div>
    </>
  );
}
