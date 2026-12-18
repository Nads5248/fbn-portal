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

/** Removes the client contact's access but keeps their posts, messages and files. */
export async function resetAccess(form: FormData) {
  const { sb, me } = await requireAdmin();
  const id = str(form, 'id');
  const admin = supabaseAdmin();
  const { data: people } = await admin.from('profiles').update({ client_id: null }).eq('client_id', id).eq('role', 'client').select('id');
  for (const p of people ?? []) await admin.auth.admin.updateUserById(p.id, { ban_duration: '876000h' });
  await issueCode(sb, id, me.id);
  await sb.rpc('log_activity', { p_client: id, p_body: 'Reset portal access' });
  redirect(`/clients?code=${id}`);
}
