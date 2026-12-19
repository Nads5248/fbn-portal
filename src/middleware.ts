import { createServerClient, type CookieOptions } from '@supabase/ssr';
type CookieList = { name: string; value: string; options: CookieOptions }[];
import { NextResponse, type NextRequest } from 'next/server';

const AUTH_PAGES = ['/sign-in', '/join'];
/** Readable by anyone, signed in or not (Meta's reviewers must reach the privacy policy). */
const OPEN_PAGES = ['/privacy', '/confidentialite', '/api/health', '/robots.txt'];

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: CookieList) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  const path = req.nextUrl.pathname;
  if (OPEN_PAGES.some((p) => path.startsWith(p))) return res;
  const isPublic = AUTH_PAGES.some((p) => path.startsWith(p));
  if (!user && !isPublic) return NextResponse.redirect(new URL('/sign-in', req.url));
  if (user && isPublic) return NextResponse.redirect(new URL('/', req.url));
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|api/cron|.*\\.(?:png|jpg|svg|ico)$).*)'] };
