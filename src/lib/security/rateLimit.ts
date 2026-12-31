import crypto from 'node:crypto';
import { headers } from 'next/headers';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logServerError } from '@/lib/security/errors';
import { getVoteTokenPepper } from '@/lib/security/tokens';

type AdminClient = ReturnType<typeof createAdminClient>;

export const LOGIN_WINDOW_SECONDS = 15 * 60;
export const LOGIN_MAX_PER_IP = 40;
// Dengan IP tepercaya, batas ketat berlaku per pasangan akun+IP, sehingga orang lain yang
// mengetahui email panitia tidak bisa mengunci panitia itu dari jaringannya sendiri.
export const LOGIN_MAX_PER_ACCOUNT_IP = 8;
export const LOGIN_MAX_PER_ACCOUNT = 50;
export const LOGIN_MAX_PER_ACCOUNT_NO_IP = 10;
export const LOGIN_FAILURE_LOGS_PER_WINDOW = 200;

export const TOKEN_FAILURE_WINDOW_SECONDS = 10 * 60;
export const TOKEN_FAILURE_MAX = 60;

const PANEL_LIMITS = { operasi: 120, 'buat-token': 20 } as const;
const PANEL_WINDOW_SECONDS = 10 * 60;

/** Nama samaran tetap untuk email/IP. Awalan "samaran:" memisahkannya dari hash token (hanya A-Z0-9). */
export function pseudonym(value: string): string {
  return crypto
    .createHmac('sha256', getVoteTokenPepper())
    .update(`samaran:${value.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * IP hanya dipercaya bila TRUST_PROXY_IP=1, yaitu saat aplikasi hanya bisa dicapai lewat proxy yang
 * menimpa x-real-ip (deploy/Caddyfile). Tanpa itu header bisa dipalsukan, jadi tidak dipakai (null).
 */
export async function trustedClientIp(): Promise<string | null> {
  if (process.env.TRUST_PROXY_IP !== '1') return null;
  return (await headers()).get('x-real-ip');
}

/** Jumlah hit di jendela berjalan, atau null bila penghitung tidak tersedia. */
export async function rateLimitHit(
  admin: AdminClient,
  key: string,
  windowSeconds: number
): Promise<number | null> {
  const { data, error } = await admin.rpc('rate_limit_hit', {
    p_key: key,
    p_window_seconds: windowSeconds,
  });
  if (error || typeof data !== 'number') {
    logServerError('rate limit', error);
    return null;
  }
  return data;
}

/** Batas operasi panel per akun. Gagal tertutup: operasi panel juga tidak bisa jalan tanpa database. */
export async function panelLimitReached(
  admin: AdminClient,
  profileId: string,
  kind: keyof typeof PANEL_LIMITS
): Promise<boolean> {
  const hits = await rateLimitHit(admin, `panel-${kind}:${profileId}`, PANEL_WINDOW_SECONDS);
  return hits === null || hits > PANEL_LIMITS[kind];
}
