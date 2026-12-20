import { headers } from 'next/headers';
import { requireAdmin } from '@/lib/session';
import { Head } from '@/components/Head';
import { CopyInvite } from '@/components/CopyInvite';
import { createClient, inviteUser, revokeInvite, setClientRole, removePerson, offboardClient } from './actions';

export default async function Clients({ searchParams }: { searchParams: { created?: string; code?: string; error?: string; offboarded?: string } }) {
  const { sb } = await requireAdmin();
  const [{ data: clients }, { data: invites }, { data: people }] = await Promise.all([
    sb.from('clients').select('id, name, handle, plan, archived_at').order('name'),
    sb.from('invites').select('id, client_id, code, client_role, invitee').is('used_at', null).is('revoked_at', null).order('created_at'),
    sb.from('profiles').select('id, client_id, name, email, client_role').eq('role', 'client').not('client_id', 'is', null).order('name'),
  ]);
  const h = headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const invite = (code: string) => `Hi, your FBN Portal invite code is ${code}. Go to ${origin}/join and sign up with whichever email you'd like to use. — framebynadeem`;
  const roleName = (r: string) => (r === 'owner' ? 'Super admin' : 'Team member');

  const flashInv = invites?.find((i) => i.id === (searchParams.created ?? searchParams.code));
  const flashClient = clients?.find((c) => c.id === flashInv?.client_id);
  const flashCode = flashInv?.code;

  return (
    <>
      <Head crumb="FBN / Clients" title="Clients" error={searchParams.error}
        ok={searchParams.offboarded ? `${searchParams.offboarded} was offboarded. Everything was deleted except invoices.` : undefined}
        lede="Add a client, then invite their people: one super admin who approves and picks accounts for every post, and team members such as the people you film. Each invite code works once." />
      {flashClient && flashCode && (
        <div className="flash">
          <span>{searchParams.created ? `Portal created for ${flashClient.name}.` : `New invite for ${flashInv?.invitee ?? flashClient.name}`} ({roleName(flashInv!.client_role)}). Invite code: <span className="code">{flashCode}</span></span>
          <CopyInvite text={invite(flashCode)} />
        </div>
      )}
      <div className="panel" style={{ marginBottom: 20 }}>
        {clients?.length ? (
          <table>
            <thead><tr><th>Client</th><th>Plan</th><th>Portal access</th><th /></tr></thead>
            <tbody>{clients.map((c) => {
              if (c.archived_at) return (
                <tr key={c.id}><td>{c.name}</td><td>{c.plan}</td><td><span className="tag off">Offboarded {c.archived_at.slice(0, 10)}</span></td><td className="mute" style={{ fontSize: 13 }}>Invoices kept</td></tr>
              );
              const joined = people?.filter((p) => p.client_id === c.id) ?? [];
              const pending = invites?.filter((i) => i.client_id === c.id) ?? [];
              return (
                <tr key={c.id}>
                  <td>{c.name}<div className="mono mute">{c.handle}</div></td>
                  <td>{c.plan}</td>
                  <td>
                    {joined.map((p) => (
                      <div key={p.id} style={{ marginBottom: 8 }}>
                        <span className={`tag ${p.client_role === 'owner' ? 'ok' : 'dot'}`}>{roleName(p.client_role)}</span>
                        <div className="mono mute">{p.name} · {p.email}</div>
                        <div className="actions" style={{ marginTop: 4 }}>
                          <form action={setClientRole}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="role" value={p.client_role === 'owner' ? 'member' : 'owner'} />
                            <button className="btn ghost small">{p.client_role === 'owner' ? 'Make team member' : 'Make super admin'}</button></form>
                          <details>
                            <summary>Remove</summary>
                            <form action={removePerson} style={{ maxWidth: 260 }}>
                              <p className="mute" style={{ fontSize: 13 }}>Deletes {p.name}&apos;s account: name, email and login. The business&apos;s posts and files stay; their messages show as &ldquo;Former contact&rdquo;.</p>
                              <input type="hidden" name="id" value={p.id} /><button className="btn red small">Delete account</button>
                            </form>
                          </details>
                        </div>
                      </div>
                    ))}
                    {pending.map((i) => (
                      <div key={i.id} style={{ marginBottom: 8 }}>
                        <span className="tag dot">Invited · {roleName(i.client_role)}</span>
                        <div className="mono mute">{i.invitee ?? 'Unnamed'} · <span className="code">{i.code}</span></div>
                        <div className="actions" style={{ marginTop: 4 }}>
                          <CopyInvite text={invite(i.code)} />
                          <form action={revokeInvite}><input type="hidden" name="id" value={i.id} /><button className="btn ghost small">Cancel invite</button></form>
                        </div>
                      </div>
                    ))}
                    {!joined.length && !pending.length && <span className="tag dot">Nobody invited yet</span>}
                  </td>
                  <td>
                    <div className="actions">
                      <details>
                        <summary>Invite someone</summary>
                        <form action={inviteUser} className="form" style={{ maxWidth: 260 }}>
                          <input type="hidden" name="id" value={c.id} />
                          <label>Their name<input type="text" name="invitee" placeholder="Who this code is for" /></label>
                          <label>Role<select name="role" defaultValue={joined.some((p) => p.client_role === 'owner') ? 'member' : 'owner'}>
                            <option value="owner">Super admin</option><option value="member">Team member</option></select></label>
                          <div><button className="btn small">Create invite</button></div>
                        </form>
                      </details>
                      <details>
                        <summary>Offboard</summary>
                        <form action={offboardClient} style={{ maxWidth: 280 }} className="form">
                          <p className="mute" style={{ fontSize: 13, margin: 0 }}>For when {c.name} leaves. Permanently deletes their posts, files, messages, questionnaires, ideas, stats, connected accounts and logins. Invoices are kept for tax. This can&apos;t be undone.</p>
                          <input type="hidden" name="id" value={c.id} />
                          <label>Type DELETE to confirm<input type="text" name="confirm" autoComplete="off" required /></label>
                          <div><button className="btn red small">Offboard and delete</button></div>
                        </form>
                      </details>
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
          <label>Super admin&apos;s name<input type="text" name="contact" placeholder="Who approves posts for this business" /></label>
          <label>Plan<select name="plan"><option>8 posts / month</option><option>12 posts / month</option><option>16 posts / month</option></select></label>
          <label>Brand voice notes<textarea name="voice" placeholder="How they talk, what to avoid" /></label>
          <div><button className="btn">Create portal</button></div>
        </form>
      </div>
    </>
  );
}
