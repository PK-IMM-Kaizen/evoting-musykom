import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { UserRole } from '@/types/database';

export interface AuthenticatedProfile {
  id: string;
  email: string | undefined;
  fullName: string;
  role: UserRole;
}

/**
 * Memverifikasi sesi pengguna dan peran dari database (server-side).
 * Mengarahkan ke /login jika belum terautentikasi atau peran tidak diizinkan.
 */
export async function requireRole(allowedRoles: UserRole[]): Promise<AuthenticatedProfile> {
  if (!isSupabaseConfigured()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || !allowedRoles.includes(profile.role)) {
    redirect('/login?error=unauthorized');
  }

  return {
    id: profile.id,
    email: user.email,
    fullName: profile.full_name,
    role: profile.role,
  };
}
