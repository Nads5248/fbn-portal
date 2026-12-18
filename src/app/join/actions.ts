'use server';
import { redirect } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';

export async function join(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const code = String(form.get('code') ?? '').trim().toUpperCase();
  const name = String(form.get('name') ?? '').trim();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');

  if (!name) return { error: "Add your name so the studio knows who's writing." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a full email address, like you@business.ca.' };
  if (password.length < 8) return { error: 'Use at least 8 characters for your password.' };

  const admin = supabaseAdmin();
  // Claim first, atomically, so the same code can't be used twice at the same moment.
  const { data: clientId } = await admin.rpc('claim_invite', { p_code: code });
  if (!clientId) return { error: "That code isn't valid or was already used. Ask the studio for a new one." };

  const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  if (error || !created.user) {
    await admin.rpc('release_invite', { p_code: code });
    const taken = /already|registered|exists/i.test(error?.message ?? '');
    return { error: taken ? 'That email already has an account. Sign in instead.' : 'Something went wrong creating your account. Try again in a minute.' };
  }
  await admin.rpc('attach_user_to_client', { p_user: created.user.id, p_client: clientId, p_code: code });

  await supabaseServer().auth.signInWithPassword({ email, password });
  redirect('/');
}
