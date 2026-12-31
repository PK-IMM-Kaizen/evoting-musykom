import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getPublicEnv, getServerEnv } from '@/lib/env';
import { fetchWithTimeout } from '@/lib/supabase/fetch';

/**
 * Client Supabase dengan hak akses service_role.
 * HANYA boleh digunakan di sisi server (Server Actions / Route Handlers)
 * untuk operasi terkontrol seperti RPC cast_vote dan penulisan audit_logs.
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() dilarang keras dipanggil di browser.');
  }

  const publicEnv = getPublicEnv();
  const serverEnv = getServerEnv();

  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !serverEnv.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY atau NEXT_PUBLIC_SUPABASE_URL belum dikonfigurasi di environment server.'
    );
  }

  return createSupabaseClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: { fetch: fetchWithTimeout },
    }
  );
}
