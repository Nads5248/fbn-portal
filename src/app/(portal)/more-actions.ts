'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getMe, requireAdmin, getActiveClient, fail } from '@/lib/session';
import { crawlAll } from '@/lib/jobs';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const other = async (sb: any, admin: boolean, cid: string, body: string, link: string) =>
  admin ? sb.rpc('notify_client', { p_client: cid, p_body: body, p_link: link }) : sb.rpc('notify_admins', { p_client: cid, p_body: body, p_link: link });

/* ---------- questionnaires ---------- */
export async function sendQuestionnaire(form: FormData) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  const title = str(form, 'title');
  const questions = str(form, 'questions').split('\n').map((q) => q.trim()).filter(Boolean).slice(0, 30);
  if (!cid || !title || !questions.length) fail('/questionnaires', 'Add a title and at least one question.');
  const admin = me.role === 'admin';
  const { error } = await sb.from('questionnaires').insert({ client_id: cid, from_party: admin ? 'admin' : 'client', author_id: me.id, title, questions });
  if (error) fail('/questionnaires', 'The questionnaire was not sent. Try again.');
  await other(sb, admin, cid, `${me.name} sent you a questionnaire: ${title}`, '/questionnaires');
  await sb.rpc('log_activity', { p_client: cid, p_body: `Sent questionnaire "${title}"` });
  redirect('/questionnaires?ok=sent');
}

export async function answerQuestionnaire(form: FormData) {
  const { sb, me } = await getMe();
  const id = str(form, 'id');
  const { data: q } = await sb.from('questionnaires').select('client_id, title, questions').eq('id', id).single();
  if (!q) fail('/questionnaires', 'That questionnaire was not found.');
  const answers = (q.questions as string[]).map((_, i) => str(form, `a${i}`));
  const { data: saved, error } = await sb.from('questionnaires').update({ answers, answered_by: me.id, answered_at: new Date().toISOString() }).eq('id', id).is('answers', null).select('id');
  if (error || !saved?.length) fail('/questionnaires', 'Those answers could not be saved. It may already have been answered.');
  await other(sb, me.role === 'admin', q.client_id, `${me.name} answered "${q.title}".`, '/questionnaires');
  await sb.rpc('log_activity', { p_client: q.client_id, p_body: `Answered "${q.title}"` });
  redirect('/questionnaires?ok=answered');
}

/* ---------- ideas ---------- */
export async function planIdea(form: FormData) {
  const { sb } = await getMe();
  const { error } = await sb.rpc('plan_idea', { p_idea: str(form, 'id') });
  if (error) fail('/ideas', error.message);
  redirect('/ideas?ok=planned');
}

export async function passIdea(form: FormData) {
  const { sb } = await getMe();
  await sb.from('ideas').update({ status: 'passed' }).eq('id', str(form, 'id')).eq('status', 'new');
  redirect('/ideas');
}

export async function askForIdeas(form: FormData) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  const body = str(form, 'body');
  if (!cid || !body) fail('/ideas', "Tell us what's coming up or what you'd like to show.");
  await sb.from('idea_requests').insert({ client_id: cid, author_id: me.id, body });
  await sb.rpc('notify_admins', { p_client: cid, p_body: `${me.name} asked for ideas: ${body.slice(0, 120)}`, p_link: '/ideas' });
  redirect('/ideas?ok=asked');
}

export async function addIdea(form: FormData) {
  const { sb, me } = await requireAdmin();
  const cid = await getActiveClient();
  const title = str(form, 'title');
  if (!cid || !title) fail('/ideas', 'Give the idea a title.');
  await sb.from('ideas').insert({ client_id: cid, title, body: str(form, 'body') || null, source: 'studio' });
  const req = str(form, 'request');
  if (req) await sb.from('idea_requests').update({ answered_at: new Date().toISOString() }).eq('id', req);
  await sb.rpc('notify_client', { p_client: cid, p_body: `${me.name} suggested an idea: ${title}`, p_link: '/ideas' });
  redirect('/ideas?ok=added');
}

/* ---------- library ---------- */
export async function addAsset(path: string, name: string) {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid || !path.startsWith(cid + '/')) throw new Error('Wrong folder');
  const { error } = await sb.from('assets').insert({ client_id: cid, storage_path: path, name, uploaded_by: me.id });
  if (error) throw new Error('Could not save the file record');
  revalidatePath('/library');
}

/* ---------- billing ---------- */
export async function createInvoice(form: FormData) {
  const { sb } = await requireAdmin();
  const cid = await getActiveClient();
  const amount = Math.round(parseFloat(str(form, 'amount').replace(',', '.')) * 100);
  const due = str(form, 'due'), period = str(form, 'period');
  if (!cid || !period || !due || !(amount > 0)) fail('/billing', 'Fill in the period, a positive amount and a due date.');
  const url = str(form, 'payment_url');
  if (url && !/^https:\/\//.test(url)) fail('/billing', 'The payment link must start with https://');
  const { data: number } = await sb.rpc('next_invoice_number');
  const { error } = await sb.from('invoices').insert({ client_id: cid, number, period, amount_cents: amount, due_on: due, payment_url: url || null });
  if (error) fail('/billing', 'The invoice could not be created.');
  await sb.rpc('notify_client', { p_client: cid, p_body: `New invoice ${number}: $${(amount / 100).toFixed(2)}, due ${due}.`, p_link: '/billing' });
  await sb.rpc('log_activity', { p_client: cid, p_body: `Created invoice ${number}` });
  redirect('/billing');
}

export async function markPaid(form: FormData) {
  const { sb } = await requireAdmin();
  const { data: inv } = await sb.from('invoices').update({ status: 'paid' }).eq('id', str(form, 'id')).select('client_id, number').single();
  if (inv) await sb.rpc('log_activity', { p_client: inv.client_id, p_body: `Marked ${inv.number} paid` });
  redirect('/billing');
}

/* ---------- crawler ---------- */
export async function runCrawler() {
  await requireAdmin();
  const r = await crawlAll();
  redirect(`/crawler?ok=${encodeURIComponent(`Checked ${r.checked} account${r.checked === 1 ? '' : 's'}. ${r.flagged} new flag${r.flagged === 1 ? '' : 's'}.`)}`);
}

export async function handleAlert(form: FormData) {
  const { sb, me } = await requireAdmin();
  await sb.from('crawler_alerts').update({ handled_at: new Date().toISOString(), handled_by: me.id }).eq('id', str(form, 'id'));
  redirect('/crawler');
}
