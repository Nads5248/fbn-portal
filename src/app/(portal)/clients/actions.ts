'use server';
import { redirect } from 'next/navigation';
import { requireAdmin, fail } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { newInviteCode } from '@/lib/codes';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function issueCode(sb: Awaited<ReturnType<typeof requireAdmin>>['sb'], clientId: string, by: string, role: 'owner' | 'member' = 'owner', invitee: string | null = null) {
  const { data, error } = await sb.from('invites').insert({ client_id: clientId, code: newInviteCode(), created_by: by, client_role: role, invitee }).select('id').single();
  if (error || !data) fail('/clients', 'Could not create an invite code. Try again.');
  return data.id as string;
}

export async function createClient(form: FormData) {
  const { sb, me } = await requireAdmin();
  const name = str(form, 'name');
  if (!name) fail('/clients', 'Give the business a name.');
  const { data: c, error } = await sb.from('clients')
    .insert({ name, handle: str(form, 'handle') || null, plan: str(form, 'plan') || null, voice: str(form, 'voice') || null })
    .select('id').single();
  if (error || !c) fail('/clients', 'The client could not be created. ' + (error?.message ?? ''));
  const inv = await issueCode(sb, c.id, me.id, 'owner', str(form, 'contact') || null);
  await sb.rpc('log_activity', { p_client: c.id, p_body: `Created portal for ${name}` });
  redirect(`/clients?created=${inv}`);
}

/** A new invite for one more person at this business. Other codes keep working. */
export async function inviteUser(form: FormData) {
  const { sb, me } = await requireAdmin();
  const id = str(form, 'id'), who = str(form, 'invitee');
  const role = str(form, 'role') === 'owner' ? 'owner' : 'member';
  const inv = await issueCode(sb, id, me.id, role, who || null);
  await sb.rpc('log_activity', { p_client: id, p_body: `Created an invite${who ? ' for ' + who : ''} (${role === 'owner' ? 'super admin' : 'team member'})` });
  redirect(`/clients?code=${inv}`);
}

export async function revokeInvite(form: FormData) {
  const { sb } = await requireAdmin();
  await sb.from('invites').update({ revoked_at: new Date().toISOString() }).eq('id', str(form, 'id')).is('used_at', null);
  redirect('/clients');
}

/** Super admin or team member. */
export async function setClientRole(form: FormData) {
  const { sb } = await requireAdmin();
  const role = str(form, 'role') === 'owner' ? 'owner' : 'member';
  const { data: p, error } = await sb.from('profiles').update({ client_role: role }).eq('id', str(form, 'id')).eq('role', 'client').select('client_id, name').single();
  if (error || !p) fail('/clients', 'Could not change their role.');
  await sb.rpc('log_activity', { p_client: p.client_id, p_body: `${p.name} is now ${role === 'owner' ? 'a super admin' : 'a team member'}` });
  redirect('/clients');
}

/** Deletes one person's account (name, email, login). The business's posts and files stay; their messages show as "Former contact". */
export async function removePerson(form: FormData) {
  const { sb } = await requireAdmin();
  const admin = supabaseAdmin();
  const { data: p } = await admin.from('profiles').select('id, client_id, name').eq('id', str(form, 'id')).eq('role', 'client').single();
  if (!p) fail('/clients', 'That person was already removed.');
  await admin.auth.admin.deleteUser(p.id);
  if (p.client_id) await sb.rpc('log_activity', { p_client: p.client_id, p_body: `Removed ${p.name}'s portal access` });
  redirect('/clients');
}

/**
 * A client leaves: delete everything about them except invoices (kept 6 years for tax).
 * Covers the 30-day deletion promise in the client agreement and the privacy policy.
 */
export async function offboardClient(form: FormData) {
  const { me } = await requireAdmin();
  const id = str(form, 'id');
  if (str(form, 'confirm') !== 'DELETE') fail('/clients', 'Type DELETE in capitals to confirm offboarding.');
  const admin = supabaseAdmin();
  const { data: client } = await admin.from('clients').select('name').eq('id', id).single();
  if (!client) fail('/clients', 'That client was not found.');

  // Files in storage live under <client id>/
  const { data: files } = await admin.storage.from('assets').list(id, { limit: 1000 });
  const paths = (files ?? []).map((f) => `${id}/${f.name}`);
  for (let i = 0; i < paths.length; i += 100) await admin.storage.from('assets').remove(paths.slice(i, i + 100));

  for (const table of ['posts', 'messages', 'questionnaires', 'ideas', 'idea_requests', 'account_stats', 'crawler_alerts',
    'assets', 'social_accounts', 'invites', 'notifications', 'activity_log']) {
    await admin.from(table).delete().eq('client_id', id);
  }
  const { data: people } = await admin.from('profiles').select('id').eq('client_id', id).eq('role', 'client');
  for (const p of people ?? []) await admin.auth.admin.deleteUser(p.id);

  await admin.from('clients').update({ archived_at: new Date().toISOString(), handle: null, voice: null }).eq('id', id);
  await admin.from('activity_log').insert({ client_id: null, actor_id: me.id, body: `Offboarded ${client.name}: all data deleted except invoices` });
  redirect('/clients?offboarded=' + encodeURIComponent(client.name));
}
