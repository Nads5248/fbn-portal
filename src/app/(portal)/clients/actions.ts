'use server';
import { redirect } from 'next/navigation';
import { requireAdmin, fail } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { newInviteCode } from '@/lib/codes';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function issueCode(sb: Awaited<ReturnType<typeof requireAdmin>>['sb'], clientId: string, by: string) {
  await sb.from('invites').update({ revoked_at: new Date().toISOString() }).eq('client_id', clientId).is('used_at', null).is('revoked_at', null);
  const { error } = await sb.from('invites').insert({ client_id: clientId, code: newInviteCode(), created_by: by });
  if (error) fail('/clients', 'Could not create an invite code. Try again.');
}

export async function createClient(form: FormData) {
  const { sb, me } = await requireAdmin();
  const name = str(form, 'name');
  if (!name) fail('/clients', 'Give the business a name.');
  const { data: c, error } = await sb.from('clients')
    .insert({ name, handle: str(form, 'handle') || null, plan: str(form, 'plan') || null, voice: str(form, 'voice') || null })
    .select('id').single();
  if (error || !c) fail('/clients', 'The client could not be created. ' + (error?.message ?? ''));
  await issueCode(sb, c.id, me.id);
  await sb.rpc('log_activity', { p_client: c.id, p_body: `Created portal for ${name}` });
  redirect(`/clients?created=${c.id}`);
}

export async function regenerateCode(form: FormData) {
  const { sb, me } = await requireAdmin();
  const id = str(form, 'id');
  await issueCode(sb, id, me.id);
  await sb.rpc('log_activity', { p_client: id, p_body: 'Issued a new invite code' });
  redirect(`/clients?code=${id}`);
}

/** Deletes the client contact's account (name, email, login). The business's posts and files stay; their messages show as "Former contact". */
export async function resetAccess(form: FormData) {
  const { sb, me } = await requireAdmin();
  const id = str(form, 'id');
  const admin = supabaseAdmin();
  const { data: people } = await admin.from('profiles').select('id').eq('client_id', id).eq('role', 'client');
  for (const p of people ?? []) await admin.auth.admin.deleteUser(p.id);
  await issueCode(sb, id, me.id);
  await sb.rpc('log_activity', { p_client: id, p_body: 'Reset portal access' });
  redirect(`/clients?code=${id}`);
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
