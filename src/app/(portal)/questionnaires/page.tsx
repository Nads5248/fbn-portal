import { getMe, getActiveClient } from '@/lib/session';
import { ymd } from '@/lib/time';
import { Head } from '@/components/Head';
import { sendQuestionnaire, answerQuestionnaire } from '../more-actions';

const OK: Record<string, string> = { sent: 'Sent.', answered: 'Answers sent.' };

export default async function Questionnaires({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Questionnaires" title="Questionnaires" lede="Add a client first." />;
  const admin = me.role === 'admin', mine = admin ? 'admin' : 'client';
  const [{ data: qs }, { data: biz }] = await Promise.all([
    sb.from('questionnaires').select('*, author:profiles!questionnaires_author_id_fkey(name)').eq('client_id', cid).order('created_at', { ascending: false }),
    sb.from('clients').select('name').eq('id', cid).single(),
  ]);
  const toMe = (qs ?? []).filter((q) => q.from_party !== mine), byMe = (qs ?? []).filter((q) => q.from_party === mine);

  const Card = ({ q, answerable }: { q: any; answerable: boolean }) => (
    <div className="panel" style={{ marginBottom: 12 }}>
      <div className="mono mute">{ymd(q.created_at)} · from {q.author?.name}</div>
      <h2 style={{ margin: '6px 0 10px' }}>{q.title}</h2>
      {q.answers ? (q.questions as string[]).map((x, i) => <div className="qa" key={i}><b>{x}</b><span className="mute">{q.answers[i] || '—'}</span></div>)
        : answerable ? (
          <form action={answerQuestionnaire}>
            <input type="hidden" name="id" value={q.id} />
            {(q.questions as string[]).map((x, i) => <label className="qa" style={{ display: 'block' }} key={i}><b>{x}</b><textarea name={`a${i}`} style={{ minHeight: 46 }} /></label>)}
            <button className="btn">Send answers</button>
          </form>
        ) : <span className="tag off">Waiting for answers</span>}
    </div>
  );

  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Questionnaires`} title="Questionnaires" ok={searchParams.ok && OK[searchParams.ok]} error={searchParams.error}
        lede="Short sets of questions, sent either way. Answers stay here for both of you." />
      <section><h2>For you</h2>{toMe.length ? toMe.map((q) => <Card key={q.id} q={q} answerable />) : <p className="empty">Nothing to answer.</p>}</section>
      <section><h2>Sent by {admin ? 'the studio' : 'you'}</h2>{byMe.length ? byMe.map((q) => <Card key={q.id} q={q} answerable={false} />) : <p className="empty">None sent yet.</p>}</section>
      <section className="panel">
        <h2>Send a questionnaire</h2>
        <form action={sendQuestionnaire} className="form">
          <label>Title<input type="text" name="title" placeholder={admin ? 'e.g. February shoot planning' : 'e.g. Questions about our plan'} required /></label>
          <label>Questions, one per line<textarea name="questions" required /></label>
          <div><button className="btn">Send to {admin ? biz?.name : 'the studio'}</button></div>
        </form>
      </section>
    </>
  );
}
