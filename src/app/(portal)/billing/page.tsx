import { getMe, getActiveClient } from '@/lib/session';
import { addDays, ymd } from '@/lib/time';
import { Head } from '@/components/Head';
import { createInvoice, markPaid } from '../more-actions';

const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2 })}`;

export default async function Billing({ searchParams }: { searchParams: { error?: string } }) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return <Head crumb="FBN / Billing" title="Billing" lede="Add a client first." />;
  const admin = me.role === 'admin', today = ymd(new Date());
  const [{ data: inv }, { data: biz }] = await Promise.all([
    sb.from('invoices').select('*').eq('client_id', cid).order('due_on', { ascending: false }),
    sb.from('clients').select('name, plan').eq('id', cid).single(),
  ]);
  const status = (i: any) => i.status === 'paid' ? 'Paid' : i.due_on < today ? 'Overdue' : 'Due';
  return (
    <>
      <Head crumb={`FBN / ${biz?.name} / Billing`} title="Billing" error={searchParams.error} lede={biz?.plan ? `Plan: ${biz.plan}.` : undefined} />
      <div className="panel" style={{ marginBottom: 20 }}>
        {inv?.length ? (
          <table>
            <thead><tr><th>Invoice</th><th>Period</th><th>Amount</th><th>Due</th><th>Status</th><th /></tr></thead>
            <tbody>{inv.map((i) => {
              const s = status(i);
              return (
                <tr key={i.id}>
                  <td className="num">{i.number}</td><td>{i.period}</td><td className="num">{money(i.amount_cents)}</td><td className="num">{i.due_on}</td>
                  <td><span className={`tag ${s === 'Paid' ? 'ok' : s === 'Overdue' ? 'dot' : 'off'}`}>{s}</span></td>
                  <td>{s !== 'Paid' && (admin
                    ? <form action={markPaid}><input type="hidden" name="id" value={i.id} /><button className="btn ghost small">Mark paid</button></form>
                    : i.payment_url && <a className="btn small" href={i.payment_url} target="_blank" rel="noreferrer">Pay</a>)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <p className="mute" style={{ margin: 0 }}>No invoices yet.</p>}
      </div>
      {admin && (
        <div className="panel">
          <h2>New invoice</h2>
          <form action={createInvoice} className="form">
            <div className="row r3">
              <label>Period<input type="text" name="period" placeholder="January 2027" required /></label>
              <label>Amount (CAD)<input type="text" name="amount" inputMode="decimal" placeholder="650.00" required /></label>
              <label>Due<input type="date" name="due" defaultValue={ymd(addDays(new Date(), 14))} required /></label>
            </div>
            <label>Payment link (optional)<input type="text" name="payment_url" placeholder="https://buy.stripe.com/…" /></label>
            <div><button className="btn">Create and send</button></div>
          </form>
        </div>
      )}
    </>
  );
}
