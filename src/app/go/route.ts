import { NextResponse, type NextRequest } from 'next/server';

/** Opens a notification: switches an admin to that client, then goes to the page. */
export function GET(req: NextRequest) {
  const c = req.nextUrl.searchParams.get('c');
  const to = req.nextUrl.searchParams.get('to') ?? '/';
  const safeTo = to.startsWith('/') && !to.startsWith('//') ? to : '/';
  const res = NextResponse.redirect(new URL(safeTo, req.url));
  if (c && /^[0-9a-f-]{36}$/i.test(c)) res.cookies.set('fbn_client', c, { path: '/', sameSite: 'lax', httpOnly: true });
  return res;
}
