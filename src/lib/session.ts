import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';

export type Profile = { id: string; role: 'admin' | 'client'; name: string; email: string; client_id: string | null; client_role: 'owner' | 'member' };

export const getMe = cache(async () => {
  const sb = supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/sign-in');
  const { data: me } = await sb.from('profiles').select('id, role, name, email, client_id, client_role').eq('id', user.id).single();
  if (!me) redirect('/sign-in');
  return { sb, me: me as Profile };
});

/** The business being viewed: a client's own, or the one an admin picked in the switcher. */
export const getActiveClient = cache(async (): Promise<string | null> => {
  const { sb, me } = await getMe();
  if (me.role === 'client') return me.client_id;
  const { data } = await sb.from('clients').select('id').is('archived_at', null).order('name');
  const ids = (data ?? []).map((c) => c.id as string);
  const picked = cookies().get('fbn_client')?.value;
  return picked && ids.includes(picked) ? picked : ids[0] ?? null;
});

export async function requireAdmin() {
  const ctx = await getMe();
  if (ctx.me.role !== 'admin') redirect('/');
  return ctx;
}

/** Send the user back to a page with a readable error, instead of a generic crash screen. */
export function fail(path: string, message: string): never {
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}error=${encodeURIComponent(message)}`);
}
