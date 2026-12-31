import type { createAdminClient } from '@/lib/supabase/admin';
import type { UserRole } from '@/types/database';
import { logServerError } from '@/lib/security/errors';

// Kunci metadata yang boleh disimpan per aksi. Jangan pernah menambahkan token, hash token,
// pilihan kandidat, kata sandi, email mentah, atau IP. Suara yang masuk sengaja tidak dicatat
// per kejadian: waktunya bisa dicocokkan dengan orang yang sedang berada di bilik.
const METADATA_KEYS = {
  admin_login_success: [],
  admin_login_failed: ['account', 'reason'],
  admin_login_rate_limited: ['account'],
  admin_logout: [],
  create_election: ['title', 'status', 'resultVisibility'],
  update_election_schedule: [
    'statusFrom',
    'statusTo',
    'visibilityFrom',
    'visibilityTo',
    'startsAtFrom',
    'startsAtTo',
    'endsAtFrom',
    'endsAtTo',
  ],
  soft_delete_election: ['title', 'previousStatus'],
  add_candidate: ['electionId', 'candidateNumber', 'name'],
  generate_voter_tokens: ['count'],
  revoke_voter_token: ['electionId'],
  token_failures_exceeded: ['limit', 'windowSeconds'],
} as const;

export type AuditAction = keyof typeof METADATA_KEYS;

export function pickMetadata(action: AuditAction, metadata: Record<string, unknown> = {}) {
  const allowed: readonly string[] = METADATA_KEYS[action];
  return Object.fromEntries(
    allowed
      .filter((key) => metadata[key] !== undefined)
      .map((key) => [key, metadata[key] as string])
  );
}

/** Pelaku wajib berasal dari requireRole() atau sesi login yang baru diverifikasi, bukan dari input. */
export async function writeAuditLog(
  admin: ReturnType<typeof createAdminClient>,
  entry: {
    actor?: { id: string; role: UserRole };
    action: AuditAction;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await admin.from('audit_logs').insert({
    actor_id: entry.actor?.id ?? null,
    actor_role: entry.actor?.role ?? null,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    metadata: pickMetadata(entry.action, entry.metadata),
  });
  // Tindakannya sudah terjadi, jadi kegagalan log dilaporkan ke log server, bukan ke pengguna.
  if (error) logServerError(`audit ${entry.action}`, error);
}
