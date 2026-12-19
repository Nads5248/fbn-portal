import { NextResponse } from 'next/server';
import { getMe, getActiveClient } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * "Download your data": everything the portal holds for one business, as JSON.
 * Runs as the signed-in user, so row-level security decides what can be included. Access tokens are never included.
 */
export async function GET() {
  const { sb, me } = await getMe();
  const cid = await getActiveClient();
  if (!cid) return NextResponse.json({ error: 'No business selected' }, { status: 400 });
  const q = (table: string, cols = '*') => sb.from(table).select(cols).eq('client_id', cid).then((r) => r.data ?? []);
  const [{ data: business }, people, posts, messages, questionnaires, ideas, ideaRequests, invoices, stats, accounts, files] = await Promise.all([
    sb.from('clients').select('name, handle, plan, voice, created_at').eq('id', cid).single(),
    sb.from('profiles').select('name, email, role, created_at').eq('client_id', cid).then((r) => r.data ?? []),
    q('posts', 'scheduled_for, platform, format, caption, stage, change_note, created_at'),
    q('messages', 'body, created_at, author:profiles(name, role)'),
    q('questionnaires', 'from_party, title, questions, answers, answered_at, created_at'),
    q('ideas', 'title, body, source, status, created_at'),
    q('idea_requests', 'body, answered_at, created_at'),
    q('invoices', 'number, period, amount_cents, due_on, status, created_at'),
    q('account_stats', 'platform, captured_on, followers, reach, engagement_rate'),
    q('social_accounts', 'platform, handle, connected_at'),
    q('assets', 'name, created_at'),
  ]);
  const body = { exported_at: new Date().toISOString(), exported_by: me.email, business, people, posts, messages, questionnaires,
    ideas, idea_requests: ideaRequests, invoices, account_stats: stats, connected_accounts: accounts,
    files: { note: 'File names only. Download the files themselves from the Library page.', list: files } };
  const slug = (business?.name ?? 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="fbn-portal-${slug}-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
