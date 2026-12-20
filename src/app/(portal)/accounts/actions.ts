'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getMe, fail } from '@/lib/session';
import { unseal } from '@/lib/crypto';
import { listPages } from '@/lib/meta';
import { connectPage } from '@/lib/connect';

export async function disconnect(form: FormData) {
  const { sb, me } = await getMe();
  if (me.role !== 'admin' && me.client_role !== 'owner') fail('/accounts', 'Only your super admin or the studio can disconnect accounts.');
  const id = String(form.get('id'));
  const { data: a } = await sb.from('social_accounts').select('client_id, platform, handle').eq('id', id).single();
  if (!a) fail('/accounts', 'That account was already disconnected.');
  const { error } = await sb.from('social_accounts').delete().eq('id', id);
  if (error) fail('/accounts', 'Could not disconnect. Try again.');
  await sb.rpc('log_activity', { p_client: a.client_id, p_body: `Disconnected ${a.platform} (${a.handle ?? ''})` });
  redirect('/accounts?ok=' + encodeURIComponent('Disconnected. Scheduled posts for that account will not go out until it is reconnected.'));
}

export async function pickPage(form: FormData) {
  const { me } = await getMe();
  const raw = cookies().get('fbn_meta_pick')?.value;
  if (!raw) fail('/accounts', 'That connection expired. Start again.');
  const { clientId, userId, token } = JSON.parse(unseal(raw));
  if (userId !== me.id) fail('/accounts', 'Sign in as the same person who started the connection.');
  const ids = form.getAll('page').map(String);
  const pages = (await listPages(token)).filter((p) => ids.includes(p.id));
  if (!pages.length) fail('/accounts/pick', 'Tick at least one Page.');
  let ig = 0;
  for (const page of pages) if ((await connectPage(clientId, page, me.id)).instagram) ig++;
  cookies().delete('fbn_meta_pick');
  redirect('/accounts?ok=' + encodeURIComponent(`Connected ${pages.length} Page${pages.length > 1 ? 's' : ''}${ig ? ` and ${ig} Instagram account${ig > 1 ? 's' : ''}` : ''}.`));
}
