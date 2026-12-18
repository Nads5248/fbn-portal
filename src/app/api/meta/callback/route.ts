import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { seal, verify } from '@/lib/crypto';
import { exchangeCode, listPages } from '@/lib/meta';
import { connectPage } from '@/lib/connect';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const back = (msg: string, ok = false) => {
    const r = NextResponse.redirect(new URL(`/accounts?${ok ? 'ok' : 'error'}=${encodeURIComponent(msg)}`, req.url));
    r.cookies.delete('fbn_meta_state');
    return r;
  };
  const q = req.nextUrl.searchParams;
  if (q.get('error')) return back('Facebook connection was cancelled. Nothing was changed.');

  const state = q.get('state') ?? '';
  const payload = verify(state);
  if (!payload || state !== req.cookies.get('fbn_meta_state')?.value) return back('That connection link expired. Start again from this page.');
  const [clientId, userId, ts] = payload.split('.');
  if (Date.now() - Number(ts) > 15 * 60_000) return back('That connection link expired. Start again from this page.');

  const { data: { user } } = await supabaseServer().auth.getUser();
  if (!user || user.id !== userId) return back('Sign in as the same person who started the connection, then try again.');

  try {
    const token = await exchangeCode(q.get('code') ?? '', `${process.env.APP_URL}/api/meta/callback`);
    const pages = await listPages(token);
    if (!pages.length) return back("No Facebook Page came through. Make sure you picked the business's Page when Facebook asked, and that you're an admin of it.");
    if (pages.length === 1) {
      const r = await connectPage(clientId, pages[0], userId);
      return back(r.instagram ? `Connected ${pages[0].name} on Facebook and Instagram.`
        : `Connected ${pages[0].name} on Facebook. No Instagram professional account is linked to this Page, so Instagram isn't connected.`, true);
    }
    // Several Pages: let them choose. The token is kept encrypted in a short-lived cookie.
    const res = NextResponse.redirect(new URL('/accounts/pick', req.url));
    res.cookies.delete('fbn_meta_state');
    res.cookies.set('fbn_meta_pick', seal(JSON.stringify({ clientId, userId, token })), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/' });
    return res;
  } catch (e) {
    return back('Facebook said: ' + (e instanceof Error ? e.message : 'unknown error'));
  }
}
