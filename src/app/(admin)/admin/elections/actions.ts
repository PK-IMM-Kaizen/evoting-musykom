'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/guards';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateReadableToken, hashVoterToken } from '@/lib/security/tokens';

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function parseWibDateTime(raw: FormDataEntryValue | null): string | null {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  // Input datetime-local diasumsikan WIB (+07:00) jika belum memiliki offset
  const value = raw.trim();
  const withOffset = value.includes('+') || value.endsWith('Z') ? value : `${value}:00+07:00`;
  const parsed = new Date(withOffset);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

const createElectionSchema = z.object({
  title: z.string().trim().min(3, 'Judul pemilihan minimal 3 karakter.'),
  slug: z.string().trim().optional(),
  description: z.string().trim().optional(),
  status: z.enum(['draft', 'scheduled', 'active']),
  resultVisibility: z.enum(['hidden', 'live', 'after_close']),
  positionTitle: z.string().trim().min(2, 'Nama jabatan wajib diisi.'),
  minChoices: z.coerce.number().int().min(1),
  maxChoices: z.coerce.number().int().min(1),
});

export interface ActionResult {
  error?: string;
  success?: string;
}

export async function createElectionAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);

  const parsed = createElectionSchema.safeParse({
    title: formData.get('title'),
    slug: formData.get('slug') || undefined,
    description: formData.get('description') || undefined,
    status: formData.get('status') || 'draft',
    resultVisibility: formData.get('result_visibility') || 'after_close',
    positionTitle: formData.get('position_title'),
    minChoices: formData.get('min_choices'),
    maxChoices: formData.get('max_choices'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Input tidak valid.' };
  }

  if (parsed.data.maxChoices < parsed.data.minChoices) {
    return { error: 'Maksimal pilihan tidak boleh lebih kecil dari minimal pilihan.' };
  }

  const startsAt = parseWibDateTime(formData.get('starts_at'));
  const endsAt = parseWibDateTime(formData.get('ends_at'));

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { error: 'Waktu selesai harus lebih akhir daripada waktu mulai.' };
  }

  const finalSlug =
    toSlug(parsed.data.slug || parsed.data.title) || `pemilihan-${Date.now()}`;

  const admin = createAdminClient();
  const { data: election, error: elecErr } = await admin
    .from('elections')
    .insert({
      title: parsed.data.title,
      slug: finalSlug,
      description: parsed.data.description || null,
      status: parsed.data.status,
      result_visibility: parsed.data.resultVisibility,
      starts_at: startsAt,
      ends_at: endsAt,
      created_by: profile.id,
    })
    .select('id')
    .single();

  if (elecErr || !election) {
    return { error: elecErr?.message || 'Gagal membuat pemilihan baru.' };
  }

  const { error: posErr } = await admin.from('positions').insert({
    election_id: election.id,
    title: parsed.data.positionTitle,
    min_choices: parsed.data.minChoices,
    max_choices: parsed.data.maxChoices,
    sort_order: 1,
  });

  if (posErr) {
    return { error: posErr.message };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'create_election',
    entity_type: 'election',
    entity_id: election.id,
    metadata: { title: parsed.data.title, status: parsed.data.status },
  });

  revalidatePath('/');
  revalidatePath('/dashboard');
  redirect(`/admin/elections/${election.id}`);
}

export async function updateElectionScheduleAction(
  electionId: string,
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);

  const status = String(formData.get('status') || 'draft') as
    | 'draft'
    | 'scheduled'
    | 'active'
    | 'closed'
    | 'archived';
  const resultVisibility = String(formData.get('result_visibility') || 'after_close') as
    | 'hidden'
    | 'live'
    | 'after_close';
  const startsAt = parseWibDateTime(formData.get('starts_at'));
  const endsAt = parseWibDateTime(formData.get('ends_at'));

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { error: 'Waktu selesai harus lebih akhir daripada waktu mulai.' };
  }

  const admin = createAdminClient();
  const { data: current } = await admin
    .from('elections')
    .select('status, is_legacy_archive')
    .eq('id', electionId)
    .single();

  if (!current || current.is_legacy_archive || current.status === 'archived') {
    return { error: 'Pemilihan berstatus arsip bersifat read-only dan tidak dapat diubah.' };
  }

  const { error } = await admin
    .from('elections')
    .update({
      status,
      result_visibility: resultVisibility,
      starts_at: startsAt,
      ends_at: endsAt,
      archived_at: status === 'archived' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', electionId);

  if (error) {
    return { error: error.message };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'update_election_schedule',
    entity_type: 'election',
    entity_id: electionId,
    metadata: { status, resultVisibility, startsAt, endsAt },
  });

  revalidatePath('/');
  revalidatePath('/history');
  revalidatePath('/dashboard');
  revalidatePath(`/admin/elections/${electionId}`);
  return { success: 'Jadwal dan status pemilihan berhasil diperbarui.' };
}

export async function addCandidateAction(
  electionId: string,
  positionId: string,
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);

  const name = String(formData.get('name') || '').trim();
  const candidateNumber = Number(formData.get('candidate_number'));
  const vision = String(formData.get('vision') || '').trim();
  const mission = String(formData.get('mission') || '').trim();
  const photoFile = formData.get('photo') as File | null;

  if (!name || !Number.isInteger(candidateNumber) || candidateNumber < 1) {
    return { error: 'Nama kandidat dan nomor urut valid wajib diisi.' };
  }

  const admin = createAdminClient();
  let photoPath: string | null = null;

  if (photoFile && photoFile.size > 0) {
    if (photoFile.size > 5 * 1024 * 1024) {
      return { error: 'Ukuran foto maksimal 5 MB.' };
    }
    const ext = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
    const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
    const storagePath = `elections/${electionId}/cand-${candidateNumber}-${Date.now()}.${safeExt}`;
    const arrayBuffer = await photoFile.arrayBuffer();

    const { error: upErr } = await admin.storage
      .from('candidate-photos')
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: photoFile.type || 'image/jpeg',
        upsert: true,
      });

    if (upErr) {
      return { error: `Gagal mengunggah foto: ${upErr.message}` };
    }
    photoPath = storagePath;
  }

  const { error: insErr } = await admin.from('candidates').insert({
    position_id: positionId,
    candidate_number: candidateNumber,
    name,
    photo_path: photoPath,
    vision: vision || null,
    mission: mission || null,
  });

  if (insErr) {
    return { error: insErr.message };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'add_candidate',
    entity_type: 'candidate',
    entity_id: positionId,
    metadata: { electionId, candidateNumber, name },
  });

  revalidatePath(`/admin/elections/${electionId}`);
  return { success: `Kandidat ${name} berhasil ditambahkan.` };
}

export interface GenerateTokensState {
  error?: string;
  generatedTokens?: string[];
}

export async function generateTokensAction(
  electionId: string,
  _prev: GenerateTokensState,
  formData: FormData
): Promise<GenerateTokensState> {
  const profile = await requireRole(['super_admin', 'election_admin']);
  const count = Number(formData.get('count'));

  if (!Number.isInteger(count) || count < 1 || count > 500) {
    return { error: 'Jumlah token per batch harus antara 1 hingga 500.' };
  }

  const admin = createAdminClient();
  const plaintextTokens: string[] = [];
  const rows = [];

  for (let i = 0; i < count; i++) {
    const raw = generateReadableToken(10);
    plaintextTokens.push(raw);
    rows.push({
      election_id: electionId,
      token_hash: hashVoterToken(raw),
      token_hint: raw.slice(-4),
    });
  }

  const { error } = await admin.from('voter_tokens').insert(rows);
  if (error) {
    return { error: error.message };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'generate_voter_tokens',
    entity_type: 'election',
    entity_id: electionId,
    metadata: { count },
  });

  revalidatePath(`/admin/elections/${electionId}`);
  return { generatedTokens: plaintextTokens };
}

export async function revokeTokenAction(electionId: string, tokenId: string) {
  const profile = await requireRole(['super_admin', 'election_admin']);
  const admin = createAdminClient();

  await admin
    .from('voter_tokens')
    .update({ is_revoked: true })
    .eq('id', tokenId)
    .eq('election_id', electionId)
    .eq('is_used', false);

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'revoke_voter_token',
    entity_type: 'voter_token',
    entity_id: tokenId,
    metadata: { electionId },
  });

  revalidatePath(`/admin/elections/${electionId}`);
}

export async function deleteElectionAction(
  electionId: string,
  _prev: ActionResult
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);
  const admin = createAdminClient();

  const { data: current } = await admin
    .from('elections')
    .select('id, title, is_legacy_archive, status')
    .eq('id', electionId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!current) {
    return { error: 'Pemilihan tidak ditemukan.' };
  }

  if (current.is_legacy_archive) {
    return { error: 'Arsip historis tidak dapat dihapus.' };
  }

  const { error } = await admin
    .from('elections')
    .update({
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', electionId);

  if (error) {
    return { error: error.message };
  }

  await admin.from('audit_logs').insert({
    actor_id: profile.id,
    actor_role: profile.role,
    action: 'soft_delete_election',
    entity_type: 'election',
    entity_id: electionId,
    metadata: { title: current.title, previousStatus: current.status },
  });

  revalidatePath('/');
  revalidatePath('/history');
  revalidatePath('/dashboard');
  redirect('/dashboard');
}
