import { getMe, getActiveClient } from '@/lib/session';
import { ymd } from '@/lib/time';
import { Head } from '@/components/Head';
import { planIdea, passIdea, askForIdeas, addIdea } from '../more-actions';

const OK: Record<string, string> = { planned: "It's now a request in Content. We'll take it from there.", asked: 'Sent. The studio will reply with ideas.', added: 'Idea sent to the client.' };

export default async function Ideas({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Ideas" title="Video ideas" lede="Add a client first." />;
  const admin = me.role === 'admin';
  const [{ data: ideas }, { data: reqs }, { data: biz }] = await Promise.all([
    sb.from('ideas').select('*').eq('client_id', cid).order('created_at', { ascending: false }),
    sb.from('idea_requests').select('*').eq('client_id', cid).order('created_at', { ascending: false }),
    sb.from('clients').select('name').eq('id', cid).single(),
  ]);
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Ideas`} title="Video ideas" ok={searchParams.ok && OK[searchParams.ok]} error={searchParams.error}
        lede="Some come from the crawler spotting what works on your accounts, some from the studio. Pick one and it goes straight into production." />
      <section className="panel">
        {ideas?.length ? ideas.map((i) => (
          <div className="need" key={i.id}>
            <div><div className="mono mute">{i.source === 'crawler' ? 'From the crawler' : 'From the studio'} · {ymd(i.created_at)}</div>
              <b style={{ fontWeight: 500 }}>{i.title}</b>{i.body && <div className="mute" style={{ fontSize: 14 }}>{i.body}</div>}</div>
            <div className="actions">
              {i.status !== 'new' ? <span className={`tag ${i.status === 'planned' ? 'ok' : 'off'}`}>{i.status === 'planned' ? 'Planned' : 'Passed'}</span>
                : admin ? <span className="tag off">Client hasn&apos;t decided</span>
                : <>
                  <form action={planIdea}><input type="hidden" name="id" value={i.id} /><button className="btn small">Make this</button></form>
                  <form action={passIdea}><input type="hidden" name="id" value={i.id} /><button className="btn ghost small">Pass</button></form>
                </>}
            </div>
          </div>
        )) : <p className="mute" style={{ margin: 0 }}>No ideas yet. {admin ? 'Add one below, or let the crawler find some once accounts are connected.' : 'Ask below, or check back after your accounts are connected.'}</p>}
      </section>
      <section className="panel">
        <h2>{admin ? 'Requests from the client' : 'Ask the studio for ideas'}</h2>
        {reqs?.map((r) => (
          <div className="need" key={r.id}><div><div className="mono mute">{ymd(r.created_at)}</div>{r.body}</div>
            {r.answered_at ? <span className="tag ok">Answered</span> : <span className="tag dot">{admin ? 'Open' : 'Studio is on it'}</span>}</div>
        ))}
        {admin ? (
          <form action={addIdea} className="form" style={{ marginTop: 16 }}>
            <label>Suggest an idea<input type="text" name="title" placeholder="Title" required /></label>
            <textarea name="body" placeholder="Why it would work" aria-label="Why it would work" />
            {reqs?.some((r) => !r.answered_at) && <label>Answers a request<select name="request"><option value="">No</option>
              {reqs.filter((r) => !r.answered_at).map((r) => <option key={r.id} value={r.id}>{r.body.slice(0, 60)}</option>)}</select></label>}
            <div><button className="btn">Send idea</button></div>
          </form>
        ) : (
          <form action={askForIdeas} className="form" style={{ marginTop: 16 }}>
            <textarea name="body" placeholder="What's coming up, or what you'd like to show" aria-label="Your request" required />
            <div><button className="btn">Send request</button></div>
          </form>
        )}
      </section>
    </>
  );
}
