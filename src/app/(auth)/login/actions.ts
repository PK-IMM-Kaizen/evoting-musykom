'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/env';

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

export interface LoginState {
  error?: string;
}

export async function loginAction(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  if (!isSupabaseConfigured()) {
    return { error: 'Konfigurasi Supabase belum lengkap di environment server.' };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Input login tidak valid.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: 'Email atau kata sandi salah.' };
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role')
    .eq('id', data.user.id)
    .maybeSingle();

  const allowedRoles = ['super_admin', 'election_admin', 'auditor'];
  if (!profile || !allowedRoles.includes(profile.role)) {
    await supabase.auth.signOut();
    return { error: 'Akun Anda tidak memiliki hak akses ke Panel Panlih / Superadmin.' };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'admin_login_success',
    entity_type: 'auth',
    entity_id: profile.id,
    metadata: { email: parsed.data.email },
  });

  redirect('/dashboard');
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect('/login');
}
