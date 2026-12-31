'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/env';
import { writeAuditLog } from '@/lib/security/audit';
import { logServerError } from '@/lib/security/errors';
import {
  LOGIN_FAILURE_LOGS_PER_WINDOW,
  LOGIN_MAX_PER_ACCOUNT,
  LOGIN_MAX_PER_ACCOUNT_IP,
  LOGIN_MAX_PER_ACCOUNT_NO_IP,
  LOGIN_MAX_PER_IP,
  LOGIN_WINDOW_SECONDS,
  pseudonym,
  rateLimitHit,
  trustedClientIp,
} from '@/lib/security/rateLimit';

const loginSchema = z.object({
  email: z.string().trim().max(254).email('Format email tidak valid.'),
  password: z
    .string()
    .min(6, 'Kata sandi minimal 6 karakter.')
    .max(200, 'Kata sandi terlalu panjang.'),
});

const SERVICE_ERROR = 'Layanan masuk sedang bermasalah. Coba lagi beberapa saat.';

export interface LoginState {
  error?: string;
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function logLoginProblem(
  admin: AdminClient,
  action: 'admin_login_failed' | 'admin_login_rate_limited',
  account: string,
  reason?: string
) {
  // Batas global hanya untuk jumlah log, supaya email acak tidak bisa memenuhi audit log.
  const logged = await rateLimitHit(admin, 'login-log', LOGIN_WINDOW_SECONDS);
  if (logged === null || logged > LOGIN_FAILURE_LOGS_PER_WINDOW) return;
  await writeAuditLog(admin, { action, entityType: 'auth', metadata: { account, reason } });
}

export async function loginAction(_prevState: LoginState, formData: FormData): Promise<LoginState> {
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

  try {
    const admin = createAdminClient();
    const account = pseudonym(parsed.data.email);
    const ip = await trustedClientIp();
    const accountLimits: [key: string, max: number][] = ip
      ? [
          [`login-akun-ip:${account}:${pseudonym(ip)}`, LOGIN_MAX_PER_ACCOUNT_IP],
          [`login-akun:${account}`, LOGIN_MAX_PER_ACCOUNT],
        ]
      : [[`login-akun:${account}`, LOGIN_MAX_PER_ACCOUNT_NO_IP]];
    const limits: [key: string, max: number][] = ip
      ? [[`login-ip:${pseudonym(ip)}`, LOGIN_MAX_PER_IP], ...accountLimits]
      : accountLimits;

    // Dihitung sebelum autentikasi, jadi permintaan paralel tidak bisa melewati batas.
    for (const [key, max] of limits) {
      const hits = await rateLimitHit(admin, key, LOGIN_WINDOW_SECONDS);
      if (hits === null) return { error: SERVICE_ERROR };
      if (hits > max) {
        if (hits === max + 1) await logLoginProblem(admin, 'admin_login_rate_limited', account);
        return { error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.' };
      }
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      if (error && (error.status === undefined || error.status >= 500)) {
        logServerError('login', error);
        return { error: SERVICE_ERROR };
      }
      await logLoginProblem(admin, 'admin_login_failed', account, 'kredensial');
      return { error: 'Email atau kata sandi salah.' };
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, role')
      .eq('id', data.user.id)
      .maybeSingle();

    const allowedRoles = ['super_admin', 'election_admin', 'auditor'];
    if (profileError || !profile || !allowedRoles.includes(profile.role)) {
      await supabase.auth.signOut();
      if (profileError) {
        logServerError('login', profileError);
        return { error: SERVICE_ERROR };
      }
      await logLoginProblem(admin, 'admin_login_failed', account, 'tanpa-role');
      return { error: 'Akun Anda tidak memiliki hak akses ke Panel Panlih / Superadmin.' };
    }

    for (const [key] of accountLimits) await admin.rpc('rate_limit_reset', { p_key: key });
    await writeAuditLog(admin, {
      actor: profile,
      action: 'admin_login_success',
      entityType: 'auth',
      entityId: profile.id,
    });
  } catch (error) {
    logServerError('login', error);
    return { error: SERVICE_ERROR };
  }

  // Di luar try: redirect() bekerja dengan melempar error khusus.
  redirect('/dashboard');
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.auth.signOut();
    if (user) {
      const admin = createAdminClient();
      const { data: profile } = await admin
        .from('profiles')
        .select('id, role')
        .eq('id', user.id)
        .maybeSingle();
      if (profile) {
        await writeAuditLog(admin, {
          actor: profile,
          action: 'admin_logout',
          entityType: 'auth',
          entityId: profile.id,
        });
      }
    }
  }
  redirect('/login');
}
