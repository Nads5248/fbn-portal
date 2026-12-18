'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getMe, fail } from '@/lib/session';
import { unseal } from '@/lib/crypto';
import { listPages } from '@/lib/meta';
import { connectPage } from '@/lib/connect';

export async function disconnect(form: FormData) {
  const { sb } = await getMe();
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
  const page = (await listPages(token)).find((p) => p.id === String(form.get('page')));
  if (!page) fail('/accounts/pick', 'Pick one of the Pages listed.');
  const r = await connectPage(clientId, page, me.id);
  cookies().delete('fbn_meta_pick');
  redirect('/accounts?ok=' + encodeURIComponent(`Connected ${page.name}${r.instagram ? ' on Facebook and Instagram' : ' on Facebook'}.`));
}
