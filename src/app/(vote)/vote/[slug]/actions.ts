'use server';

import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/security/audit';
import { logServerError, publicDbError } from '@/lib/security/errors';
import {
  pseudonym,
  rateLimitHit,
  TOKEN_FAILURE_MAX,
  TOKEN_FAILURE_WINDOW_SECONDS,
  trustedClientIp,
} from '@/lib/security/rateLimit';
import { hashVoterToken, normalizeToken } from '@/lib/security/tokens';

const SERVICE_ERROR = 'Layanan sedang bermasalah. Coba lagi, atau hubungi panitia.';

const verifySchema = z.object({ electionId: z.uuid(), rawToken: z.string().max(64) });
const submitSchema = verifySchema.extend({
  selections: z
    .array(z.object({ position_id: z.uuid(), candidate_ids: z.array(z.uuid()).max(200) }))
    .max(50),
});

export interface VerifyTokenResult {
  valid: boolean;
  error?: string;
}

/**
 * Menghitung percobaan token yang tidak dikenal. Token yang sah tidak pernah ditolak karena
 * hitungan ini: satu jaringan atau bilik dipakai bersama, jadi pemblokiran bisa dipakai satu orang
 * untuk menghentikan pemilih lain. Penebakan ditahan oleh ruang token (31^10), hitungan ini untuk
 * memberi tahu panitia lewat audit log.
 */
async function unknownTokenError(
  admin: ReturnType<typeof createAdminClient>,
  electionId: string
): Promise<string> {
  const ip = await trustedClientIp();
  const key = `token-gagal:${electionId}:${ip ? pseudonym(ip) : 'semua'}`;
  const hits = await rateLimitHit(admin, key, TOKEN_FAILURE_WINDOW_SECONDS);
  if (hits === null || hits <= TOKEN_FAILURE_MAX) {
    return 'Token tidak ditemukan untuk pemilihan ini.';
  }
  if (hits === TOKEN_FAILURE_MAX + 1) {
    await writeAuditLog(admin, {
      action: 'token_failures_exceeded',
      entityType: 'election',
      entityId: electionId,
      metadata: { limit: TOKEN_FAILURE_MAX, windowSeconds: TOKEN_FAILURE_WINDOW_SECONDS },
    });
  }
  return 'Terlalu banyak percobaan token yang salah. Periksa kode Anda atau hubungi panitia.';
}

export async function verifyVoterTokenAction(
  electionId: string,
  rawToken: string
): Promise<VerifyTokenResult> {
  const parsed = verifySchema.safeParse({ electionId, rawToken });
  if (!parsed.success || normalizeToken(rawToken).length < 6) {
    return { valid: false, error: 'Format token tidak valid.' };
  }

  try {
    const admin = createAdminClient();
    const { data: election, error: electionError } = await admin
      .from('elections')
      .select('id, status, starts_at, ends_at, deleted_at')
      .eq('id', electionId)
      .maybeSingle();

    if (electionError) {
      logServerError('verifikasi token', electionError);
      return { valid: false, error: SERVICE_ERROR };
    }
    if (!election || election.deleted_at || election.status !== 'active') {
      return { valid: false, error: 'Pemilihan saat ini tidak aktif.' };
    }

    const now = Date.now();
    if (election.starts_at && now < new Date(election.starts_at).getTime()) {
      return { valid: false, error: 'Waktu pemilihan belum dimulai.' };
    }
    if (election.ends_at && now > new Date(election.ends_at).getTime()) {
      return { valid: false, error: 'Waktu pemilihan telah berakhir.' };
    }

    const { data: tokenRow, error: tokenError } = await admin
      .from('voter_tokens')
      .select('id, is_used, is_revoked')
      .eq('election_id', electionId)
      .eq('token_hash', hashVoterToken(rawToken))
      .maybeSingle();

    if (tokenError) {
      logServerError('verifikasi token', tokenError);
      return { valid: false, error: SERVICE_ERROR };
    }
    if (!tokenRow) {
      return { valid: false, error: await unknownTokenError(admin, electionId) };
    }
    if (tokenRow.is_revoked) {
      return { valid: false, error: 'Token ini telah dinonaktifkan oleh panitia.' };
    }
    if (tokenRow.is_used) {
      return { valid: false, error: 'Token ini sudah pernah digunakan.' };
    }
    return { valid: true };
  } catch (error) {
    logServerError('verifikasi token', error);
    return { valid: false, error: SERVICE_ERROR };
  }
}

export interface SubmitVoteResult {
  success: boolean;
  error?: string;
  tokenUsed?: boolean;
  /** Jawaban database tidak diterima: suara mungkin sudah tersimpan. Aman dikirim ulang. */
  uncertain?: boolean;
}

export async function submitVoteAction(
  electionId: string,
  rawToken: string,
  selections: { position_id: string; candidate_ids: string[] }[]
): Promise<SubmitVoteResult> {
  const parsed = submitSchema.safeParse({ electionId, rawToken, selections });
  if (!parsed.success || normalizeToken(rawToken).length < 6) {
    return { success: false, error: 'Token atau pilihan tidak valid.' };
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.rpc('cast_vote', {
      p_election_id: electionId,
      p_token_hash: hashVoterToken(rawToken),
      p_selections: parsed.data.selections,
    });

    if (!error) return { success: true };

    const message = publicDbError('kirim suara', error, SERVICE_ERROR);
    if (message.startsWith('Token tidak valid')) {
      return { success: false, error: await unknownTokenError(admin, electionId) };
    }
    return {
      success: false,
      error: message,
      tokenUsed: message.startsWith('Token ini sudah pernah digunakan'),
      uncertain: error.code !== 'P0001',
    };
  } catch (error) {
    logServerError('kirim suara', error);
    return { success: false, error: SERVICE_ERROR, uncertain: true };
  }
}
