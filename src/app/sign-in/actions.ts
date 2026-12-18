'use server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export async function signIn(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!email || !password) return { error: 'Enter your email and password.' };
  const { error } = await supabaseServer().auth.signInWithPassword({ email, password });
  if (error) return { error: "That email and password don't match. Check both, or use your invite code if you haven't joined yet." };
  redirect('/');
}
