import { supabaseAdmin } from './supabase/admin';
import { seal } from './crypto';
import type { MetaPage } from './meta';

/** Saves a Facebook Page (and its linked Instagram account, if any) for a client. Tokens are encrypted. */
export async function connectPage(clientId: string, page: MetaPage, by: string) {
  const db = supabaseAdmin();
  const save = async (platform: string, externalId: string, handle: string) => {
    const { data, error } = await db.from('social_accounts')
      .upsert({ client_id: clientId, platform, external_id: externalId, handle, page_id: page.id, connected_by: by, connected_at: new Date().toISOString() }, { onConflict: 'client_id,platform,external_id' })
      .select('id').single();
    if (error || !data) throw new Error('Could not save the connection');
    await db.from('social_tokens').upsert({ account_id: data.id, access_token: seal(page.access_token), expires_at: null });
  };
  await save('facebook', page.id, page.name);
  const ig = page.instagram_business_account;
  if (ig) await save('instagram', ig.id, ig.username ? '@' + ig.username : 'Instagram');

  const connected = ig ? 'Facebook and Instagram' : 'Facebook';
  const { data: who } = await db.from('profiles').select('name').eq('id', by).single();
  const { data: biz } = await db.from('clients').select('name').eq('id', clientId).single();
  await db.from('activity_log').insert({ client_id: clientId, actor_id: by, body: `Connected ${connected} (${page.name})` });
  const { data: admins } = await db.from('profiles').select('id').eq('role', 'admin').neq('id', by);
  if (admins?.length) await db.from('notifications').insert(admins.map((a) => ({ recipient_id: a.id, client_id: clientId, link: '/accounts',
    body: `${who?.name ?? 'Someone'} connected ${connected} for ${biz?.name}.` })));
  return { instagram: !!ig };
}
