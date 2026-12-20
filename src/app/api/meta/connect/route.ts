import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'crypto';
import { supabaseServer } from '@/lib/supabase/server';
import { sign } from '@/lib/crypto';
import { loginUrl } from '@/lib/meta';

export const dynamic = 'force-dynamic';

/** Starts Facebook Login for one client. The signed state ties the reply back to this user and business. */
export async function GET(req: NextRequest) {
  const sb = supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/sign-in', req.url));
  const clientId = req.nextUrl.searchParams.get('c') ?? '';
  const { data: visible } = await sb.from('clients').select('id').eq('id', clientId).maybeSingle();
  if (!visible) return NextResponse.redirect(new URL('/accounts?error=' + encodeURIComponent('That business was not found.'), req.url));
  const { data: me } = await sb.from('profiles').select('role, client_role').eq('id', user.id).single();
  if (me?.role !== 'admin' && me?.client_role !== 'owner')
    return NextResponse.redirect(new URL('/accounts?error=' + encodeURIComponent('Only your super admin or the studio can connect accounts.'), req.url));
  if (!process.env.META_APP_ID) return NextResponse.redirect(new URL('/accounts?error=' + encodeURIComponent('Facebook connection is not set up yet (META_APP_ID is missing).'), req.url));

  const state = sign(`${clientId}.${user.id}.${Date.now()}.${randomBytes(8).toString('hex')}`);
  const res = NextResponse.redirect(loginUrl(state, `${process.env.APP_URL}/api/meta/callback`));
  res.cookies.set('fbn_meta_state', state, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 900, path: '/' });
  return res;
}
