'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { hashVoterToken, normalizeToken } from '@/lib/security/tokens';

export interface VerifyTokenResult {
  valid: boolean;
  error?: string;
}

export async function verifyVoterTokenAction(
  electionId: string,
  rawToken: string
): Promise<VerifyTokenResult> {
  const normalized = normalizeToken(rawToken);
  if (normalized.length < 6) {
    return { valid: false, error: 'Format token tidak valid.' };
  }

  const admin = createAdminClient();
  const { data: election } = await admin
    .from('elections')
    .select('id, status, starts_at, ends_at, deleted_at')
    .eq('id', electionId)
    .maybeSingle();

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

  const tokenHash = hashVoterToken(normalized);
  const { data: tokenRow } = await admin
    .from('voter_tokens')
    .select('id, is_used, is_revoked')
    .eq('election_id', electionId)
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (!tokenRow) {
    return { valid: false, error: 'Token tidak ditemukan untuk pemilihan ini.' };
  }
  if (tokenRow.is_revoked) {
    return { valid: false, error: 'Token ini telah dinonaktifkan oleh panitia.' };
  }
  if (tokenRow.is_used) {
    return { valid: false, error: 'Token ini sudah pernah digunakan.' };
  }

  return { valid: true };
}

export interface SubmitVoteResult {
  success: boolean;
  error?: string;
}

export async function submitVoteAction(
  electionId: string,
  rawToken: string,
  selections: { position_id: string; candidate_ids: string[] }[]
): Promise<SubmitVoteResult> {
  const normalized = normalizeToken(rawToken);
  if (normalized.length < 6) {
    return { success: false, error: 'Token tidak valid.' };
  }

  const tokenHash = hashVoterToken(normalized);
  const admin = createAdminClient();

  const { error } = await admin.rpc('cast_vote', {
    p_election_id: electionId,
    p_token_hash: tokenHash,
    p_selections: selections,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  // Catat log agregat tanpa menyimpan token maupun kandidat terpilih
  await admin.from('audit_logs').insert({
    action: 'vote_cast_success',
    entity_type: 'election',
    entity_id: electionId,
    metadata: { anonymous: true },
  });

  return { success: true };
}
