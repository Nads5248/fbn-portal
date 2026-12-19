import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Says whether each Supabase key is accepted. Returns no data, only true/false. */
export async function GET() {
  const pub = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const a = await pub.from('clients').select('id', { count: 'exact', head: true });
  let server = false;
  try { const b = await supabaseAdmin().from('clients').select('id', { count: 'exact', head: true }); server = !b.error; } catch { server = false; }
  return NextResponse.json({ publicKey: !a.error, serverKey: server });
}
