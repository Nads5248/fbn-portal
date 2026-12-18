import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  await supabaseServer().auth.signOut();
  return NextResponse.redirect(new URL('/sign-in', req.url), { status: 303 });
}
