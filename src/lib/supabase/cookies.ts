import type { CookieOptions } from '@supabase/ssr';

const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

/**
 * Bawaan @supabase/ssr: bisa dibaca JavaScript dan bertahan 400 hari. Aplikasi ini hanya memakai
 * sesi di server, jadi cookie dibuat HttpOnly dan berakhir 12 jam setelah terakhir disegarkan.
 * Mode produksi wajib HTTPS (deploy/Caddyfile): browser menolak cookie Secure lewat HTTP.
 */
export function sessionCookieOptions(options: CookieOptions): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // maxAge 0 berarti hapus cookie (logout), jangan ditimpa.
    maxAge: options.maxAge ? Math.min(options.maxAge, SESSION_MAX_AGE_SECONDS) : options.maxAge,
  };
}
