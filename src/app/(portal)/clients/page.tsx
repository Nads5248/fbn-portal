import { headers } from 'next/headers';
import { requireAdmin } from '@/lib/session';
import { Head } from '@/components/Head';
import { CopyInvite } from '@/components/CopyInvite';
import { createClient, regenerateCode, resetAccess } from './actions';

export default async function Clients({ searchParams }: { searchParams: { created?: string; code?: string; error?: string } }) {
  const { sb } = await requireAdmin();
  const [{ data: clients }, { data: invites }, { data: people }] = await Promise.all([
    sb.from('clients').select('id, name, handle, plan').order('name'),
    sb.from('invites').select('client_id, code').is('used_at', null).is('revoked_at', null),
    sb.from('profiles').select('client_id, name, email').eq('role', 'client').not('client_id', 'is', null),
  ]);
  const h = headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const codeOf = (id: string) => invites?.find((i) => i.client_id === id)?.code;
  const invite = (code: string) => `Hi, your FBN Portal invite code is ${code}. Go to ${origin}/join and sign up with whichever email you'd like to use. — framebynadeem`;

  const flashId = searchParams.created ?? searchParams.code;
  const flashClient = clients?.find((c) => c.id === flashId);
  const flashCode = flashId ? codeOf(flashId) : undefined;

  return (
    <>
      <Head crumb="FBN / Clients" title="Clients" error={searchParams.error}
        lede="Add a client and send them their invite code. They sign up with any email, then connect their own accounts." />
      {flashClient && flashCode && (
        <div className="flash">
          <span>{searchParams.created ? `Portal created for ${flashClient.name}.` : `New code for ${flashClient.name}. The old one no longer works.`} Invite code: <span className="code">{flashCode}</span></span>
          <CopyInvite text={invite(flashCode)} />
        </div>
      )}
      <div className="panel" style={{ marginBottom: 20 }}>
        {clients?.length ? (
          <table>
            <thead><tr><th>Client</th><th>Plan</th><th>Portal access</th><th /></tr></thead>
            <tbody>{clients.map((c) => {
              const joined = people?.filter((p) => p.client_id === c.id) ?? [];
              const code = codeOf(c.id);
              return (
                <tr key={c.id}>
                  <td>{c.name}<div className="mono mute">{c.handle}</div></td>
                  <td>{c.plan}</td>
                  <td>
                    {joined.length ? joined.map((p) => <div key={p.email}><span className="tag ok">Joined</span><div className="mono mute">{p.name} · {p.email}</div></div>)
                      : <span className="tag dot">Not joined yet</span>}
                    {code && !joined.length && <div className="code">{code}</div>}
                  </td>
                  <td>
                    <div className="actions">
                      {code && !joined.length && <CopyInvite text={invite(code)} />}
                      {!joined.length && <form action={regenerateCode}><input type="hidden" name="id" value={c.id} /><button className="btn ghost small">New code</button></form>}
                      {joined.length > 0 && (
                        <details>
                          <summary>Reset access</summary>
                          <form action={resetAccess} style={{ maxWidth: 260 }}>
                            <p className="mute" style={{ fontSize: 13 }}>Signs out {joined.map((p) => p.email).join(', ')} for good. Their posts and messages stay. You&apos;ll get a new code to send.</p>
                            <input type="hidden" name="id" value={c.id} /><button className="btn red small">Remove access</button>
                          </form>
                        </details>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <p className="mute" style={{ margin: 0 }}>No clients yet.</p>}
      </div>
      <div className="panel">
        <h2>Add a client</h2>
        <form action={createClient} className="form">
          <label>Business name<input type="text" name="name" required /></label>
          <label>Main handle<input type="text" name="handle" placeholder="@" /></label>
          <label>Plan<select name="plan"><option>8 posts / month</option><option>12 posts / month</option><option>16 posts / month</option></select></label>
          <label>Brand voice notes<textarea name="voice" placeholder="How they talk, what to avoid" /></label>
          <div><button className="btn">Create portal</button></div>
        </form>
      </div>
    </>
  );
}
