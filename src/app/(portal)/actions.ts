'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getMe, requireAdmin, getActiveClient, fail } from '@/lib/session';
import { fromLocal, ymd } from '@/lib/time';
import { NEXT_STAGE, stageLabel, type Stage } from '@/lib/stages';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function setActiveClient(id: string) {
  await requireAdmin();
  cookies().set('fbn_client', id, { path: '/', sameSite: 'lax', httpOnly: true });
  revalidatePath('/', 'layout');
}

/* ---------- content: studio ---------- */
export async function createPost(form: FormData) {
  const { sb } = await requireAdmin();
  const clientId = await getActiveClient();
  const caption = str(form, 'caption');
  if (!clientId) fail('/content', 'Add a client first.');
  if (!caption) fail('/content', 'Write a caption before sending it for approval.');
  const date = str(form, 'date'), time = str(form, 'time');
  const { error } = await sb.from('posts').insert({
    client_id: clientId, caption, platform: str(form, 'platform') || 'Instagram', format: str(form, 'format') || 'Post',
    scheduled_for: date ? fromLocal(date, time).toISOString() : null, stage: 'awaiting_approval', asset_id: str(form, 'asset') || null,
  });
  if (error) fail('/content', 'The post could not be saved. ' + error.message);
  await sb.rpc('notify_client', { p_client: clientId, p_body: 'A new post is ready for your approval.', p_link: '/content?stage=awaiting_approval' });
  await sb.rpc('log_activity', { p_client: clientId, p_body: `Sent a post for approval${date ? ' (' + date + ')' : ''}` });
  redirect('/content?stage=awaiting_approval');
}

export async function movePost(form: FormData) {
  const { sb } = await requireAdmin();
  const id = str(form, 'id'), from = str(form, 'from') as Stage;
  const to = NEXT_STAGE[from];
  if (!to) fail('/content', 'That post has no next stage.');
  const { data: p, error } = await sb.from('posts').update({ stage: to, change_note: to === 'awaiting_approval' ? null : undefined })
    .eq('id', id).eq('stage', from).select('client_id, scheduled_for').single();
  if (error || !p) fail(`/content?stage=${from}`, 'Someone else changed this post. Refresh and try again.');
  if (to === 'awaiting_approval') await sb.rpc('notify_client', { p_client: p.client_id, p_body: 'A post is ready for your approval.', p_link: '/content?stage=awaiting_approval' });
  await sb.rpc('log_activity', { p_client: p.client_id, p_body: `Moved a post${p.scheduled_for ? ' for ' + ymd(p.scheduled_for) : ''} to ${stageLabel(to).toLowerCase()}` });
  redirect(`/content?stage=${from}`);
}

export async function editCaption(form: FormData) {
  const { sb } = await requireAdmin();
  const id = str(form, 'id'), caption = str(form, 'caption'), back = `/content?stage=${str(form, 'stage')}`;
  if (!caption) fail(back, "A caption can't be empty.");
  const { data: p, error } = await sb.from('posts').update({ caption }).eq('id', id).select('client_id').single();
  if (error || !p) fail(back, 'The caption could not be saved.');
  await sb.rpc('log_activity', { p_client: p.client_id, p_body: 'Edited a caption' });
  redirect(back);
}

/** Publish by hand (e.g. TikTok) or confirm a post that went out some other way. */
export async function markLive(form: FormData) {
  const { sb } = await requireAdmin();
  const id = str(form, 'id'), from = str(form, 'from');
  const { data: p } = await sb.from('posts').update({ stage: 'live', change_note: null }).eq('id', id).in('stage', ['scheduled', 'failed']).select('client_id').single();
  if (!p) fail(`/content?stage=${from}`, 'That post changed. Refresh and try again.');
  await sb.rpc('log_activity', { p_client: p.client_id, p_body: 'Marked a post live (posted by hand)' });
  await sb.rpc('notify_client', { p_client: p.client_id, p_body: 'Your post went live.', p_link: '/content?stage=live' });
  redirect(`/content?stage=${from}`);
}

/** Put a failed post back in the queue. If its time has passed it goes out on the next publishing run. */
export async function retryPost(form: FormData) {
  const { sb } = await requireAdmin();
  const { data: p } = await sb.from('posts').update({ stage: 'scheduled', change_note: null }).eq('id', str(form, 'id')).eq('stage', 'failed').select('client_id').single();
  if (!p) fail('/content?stage=failed', 'That post changed. Refresh and try again.');
  await sb.rpc('log_activity', { p_client: p.client_id, p_body: 'Retried a post that did not go out' });
  redirect('/content?stage=scheduled');
}

export async function attachAsset(form: FormData) {
  const { sb } = await requireAdmin();
  const stage = str(form, 'stage');
  await sb.from('posts').update({ asset_id: str(form, 'asset') || null }).eq('id', str(form, 'id'));
  redirect(`/content?stage=${stage}`);
}

/* ---------- content: client ---------- */
export async function approvePost(form: FormData) {
  const { sb } = await getMe();
  const { error } = await sb.rpc('approve_post', { p_post: str(form, 'id') });
  if (error) fail('/content?stage=awaiting_approval', error.message);
  redirect('/content?stage=awaiting_approval&done=approved');
}

export async function requestChanges(form: FormData) {
  const { sb } = await getMe();
  const { error } = await sb.rpc('request_changes', { p_post: str(form, 'id'), p_note: str(form, 'note') });
  if (error) fail('/content?stage=awaiting_approval', error.message);
  redirect('/content?stage=awaiting_approval&done=changes');
}

/* ---------- messages ---------- */
export async function sendMessage(form: FormData) {
  const { sb, me } = await getMe();
  const clientId = await getActiveClient();
  const body = str(form, 'body');
  if (!clientId || !body) redirect('/messages');
  const { error } = await sb.from('messages').insert({ client_id: clientId, author_id: me.id, body: body.slice(0, 5000) });
  if (error) fail('/messages', 'Your message was not sent. Try again.');
  if (me.role === 'admin') await sb.rpc('notify_client', { p_client: clientId, p_body: `${me.name} replied to your message.`, p_link: '/messages' });
  else await sb.rpc('notify_admins', { p_client: clientId, p_body: `New message from ${me.name}.`, p_link: '/messages' });
  redirect('/messages');
}
