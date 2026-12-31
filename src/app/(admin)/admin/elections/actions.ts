'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/guards';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/security/audit';
import { logServerError, publicDbError } from '@/lib/security/errors';
import { PhotoError, processCandidatePhoto } from '@/lib/security/photo';
import { MAX_PHOTO_BYTES } from '@/lib/security/photoLimits';
import { panelLimitReached } from '@/lib/security/rateLimit';
import { generateReadableToken, hashVoterToken } from '@/lib/security/tokens';

const LIMIT_ERROR = 'Terlalu banyak operasi dalam waktu singkat. Coba lagi dalam 10 menit.';
const uuidSchema = z.uuid();

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** null = kosong, undefined = terisi tetapi tidak valid. */
function parseWibDateTime(raw: FormDataEntryValue | null): string | null | undefined {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  // Input datetime-local diasumsikan WIB (+07:00) jika belum memiliki offset
  const value = raw.trim();
  const withOffset = value.includes('+') || value.endsWith('Z') ? value : `${value}:00+07:00`;
  const parsed = new Date(withOffset);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function parseSchedule(
  formData: FormData
): { startsAt: string | null; endsAt: string | null } | { error: string } {
  const startsAt = parseWibDateTime(formData.get('starts_at'));
  const endsAt = parseWibDateTime(formData.get('ends_at'));
  if (startsAt === undefined || endsAt === undefined) {
    return { error: 'Format waktu mulai atau selesai tidak valid.' };
  }
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { error: 'Waktu selesai harus lebih akhir daripada waktu mulai.' };
  }
  return { startsAt, endsAt };
}

/** Pemilihan yang boleh diubah: ada, belum dihapus, bukan arsip. Database memeriksa ulang lewat trigger. */
async function getEditableElection(
  admin: ReturnType<typeof createAdminClient>,
  electionId: string
) {
  if (!uuidSchema.safeParse(electionId).success) return { error: 'Pemilihan tidak ditemukan.' };

  const { data, error } = await admin
    .from('elections')
    .select('id, status, result_visibility, starts_at, ends_at, is_legacy_archive')
    .eq('id', electionId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !data) {
    return { error: publicDbError('baca pemilihan', error, 'Pemilihan tidak ditemukan.') };
  }
  if (data.is_legacy_archive || data.status === 'archived') {
    return { error: 'Pemilihan berstatus arsip bersifat read-only dan tidak dapat diubah.' };
  }
  return { election: data };
}

const createElectionSchema = z.object({
  title: z.string().trim().min(3, 'Judul pemilihan minimal 3 karakter.').max(200),
  slug: z.string().trim().max(200).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(['draft', 'scheduled', 'active']),
  resultVisibility: z.enum(['hidden', 'live', 'after_close']),
  positionTitle: z.string().trim().min(2, 'Nama jabatan wajib diisi.').max(200),
  minChoices: z.coerce.number().int().min(1).max(200),
  maxChoices: z.coerce.number().int().min(1).max(200),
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

  const schedule = parseSchedule(formData);
  if ('error' in schedule) return schedule;

  const finalSlug = toSlug(parsed.data.slug || parsed.data.title) || `pemilihan-${Date.now()}`;

  const admin = createAdminClient();
  if (await panelLimitReached(admin, profile.id, 'operasi')) return { error: LIMIT_ERROR };

  const { data: election, error: elecErr } = await admin
    .from('elections')
    .insert({
      title: parsed.data.title,
      slug: finalSlug,
      description: parsed.data.description || null,
      status: parsed.data.status,
      result_visibility: parsed.data.resultVisibility,
      starts_at: schedule.startsAt,
      ends_at: schedule.endsAt,
      created_by: profile.id,
    })
    .select('id')
    .single();

  if (elecErr || !election) {
    return { error: publicDbError('buat pemilihan', elecErr, 'Gagal membuat pemilihan baru.') };
  }

  const { error: posErr } = await admin.from('positions').insert({
    election_id: election.id,
    title: parsed.data.positionTitle,
    min_choices: parsed.data.minChoices,
    max_choices: parsed.data.maxChoices,
    sort_order: 1,
  });

  if (posErr) {
    return { error: publicDbError('buat jabatan', posErr, 'Gagal membuat jabatan pemilihan.') };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'create_election',
    entityType: 'election',
    entityId: election.id,
    metadata: parsed.data,
  });

  revalidatePath('/');
  revalidatePath('/dashboard');
  redirect(`/admin/elections/${election.id}`);
}

const updateElectionSchema = z.object({
  status: z.enum(['draft', 'scheduled', 'active', 'closed', 'archived']),
  resultVisibility: z.enum(['hidden', 'live', 'after_close']),
});

export async function updateElectionScheduleAction(
  electionId: string,
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);

  const parsed = updateElectionSchema.safeParse({
    status: formData.get('status'),
    resultVisibility: formData.get('result_visibility'),
  });
  if (!parsed.success) return { error: 'Status atau visibilitas hasil tidak valid.' };
  const { status, resultVisibility } = parsed.data;

  const schedule = parseSchedule(formData);
  if ('error' in schedule) return schedule;

  const admin = createAdminClient();
  if (await panelLimitReached(admin, profile.id, 'operasi')) return { error: LIMIT_ERROR };
  const { election: current, error: notEditable } = await getEditableElection(admin, electionId);
  if (!current) return { error: notEditable };

  const { error } = await admin
    .from('elections')
    .update({
      status,
      result_visibility: resultVisibility,
      starts_at: schedule.startsAt,
      ends_at: schedule.endsAt,
      archived_at: status === 'archived' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', electionId);

  if (error) {
    return {
      error: publicDbError('ubah pemilihan', error, 'Gagal menyimpan perubahan pemilihan.'),
    };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'update_election_schedule',
    entityType: 'election',
    entityId: electionId,
    metadata: {
      statusFrom: current.status,
      statusTo: status,
      visibilityFrom: current.result_visibility,
      visibilityTo: resultVisibility,
      startsAtFrom: current.starts_at,
      startsAtTo: schedule.startsAt,
      endsAtFrom: current.ends_at,
      endsAtTo: schedule.endsAt,
    },
  });

  revalidatePath('/');
  revalidatePath('/history');
  revalidatePath('/dashboard');
  revalidatePath(`/admin/elections/${electionId}`);
  return { success: 'Jadwal dan status pemilihan berhasil diperbarui.' };
}

const candidateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  candidateNumber: z.coerce.number().int().min(1).max(9999),
  vision: z.string().trim().max(5000),
  mission: z.string().trim().max(5000),
});

export async function addCandidateAction(
  electionId: string,
  positionId: string,
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);

  const parsed = candidateSchema.safeParse({
    name: formData.get('name'),
    candidateNumber: formData.get('candidate_number'),
    vision: formData.get('vision') ?? '',
    mission: formData.get('mission') ?? '',
  });
  if (!parsed.success) {
    return { error: 'Nama kandidat dan nomor urut valid wajib diisi.' };
  }
  const { name, candidateNumber, vision, mission } = parsed.data;

  const admin = createAdminClient();
  if (await panelLimitReached(admin, profile.id, 'operasi')) return { error: LIMIT_ERROR };
  const { election, error: notEditable } = await getEditableElection(admin, electionId);
  if (!election) return { error: notEditable };

  const { data: position } = uuidSchema.safeParse(positionId).success
    ? await admin
        .from('positions')
        .select('id')
        .eq('id', positionId)
        .eq('election_id', electionId)
        .maybeSingle()
    : { data: null };
  if (!position) return { error: 'Jabatan tidak ditemukan di pemilihan ini.' };

  const photoFile = formData.get('photo');
  let photoPath: string | null = null;

  if (photoFile instanceof File && photoFile.size > 0) {
    if (photoFile.size > MAX_PHOTO_BYTES) return { error: 'Ukuran foto maksimal 4 MB.' };

    let photo: Buffer;
    try {
      photo = await processCandidatePhoto(Buffer.from(await photoFile.arrayBuffer()));
    } catch (error) {
      if (error instanceof PhotoError) return { error: error.message };
      throw error;
    }

    photoPath = `elections/${electionId}/${randomUUID()}.webp`;
    const { error: upErr } = await admin.storage
      .from('candidate-photos')
      .upload(photoPath, photo, { contentType: 'image/webp', upsert: false });

    if (upErr) {
      logServerError('unggah foto', upErr);
      return { error: 'Gagal mengunggah foto. Kandidat belum disimpan, coba lagi.' };
    }
  }

  const { data: candidate, error: insErr } = await admin
    .from('candidates')
    .insert({
      position_id: positionId,
      candidate_number: candidateNumber,
      name,
      photo_path: photoPath,
      vision: vision || null,
      mission: mission || null,
    })
    .select('id')
    .single();

  if (insErr || !candidate) {
    if (photoPath) await admin.storage.from('candidate-photos').remove([photoPath]);
    return { error: publicDbError('tambah kandidat', insErr, 'Gagal menyimpan kandidat.') };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'add_candidate',
    entityType: 'candidate',
    entityId: candidate.id,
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
  if (await panelLimitReached(admin, profile.id, 'buat-token')) return { error: LIMIT_ERROR };
  const { election, error: notEditable } = await getEditableElection(admin, electionId);
  if (!election) return { error: notEditable };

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
    return { error: publicDbError('buat token', error, 'Gagal membuat token. Coba lagi.') };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'generate_voter_tokens',
    entityType: 'election',
    entityId: electionId,
    metadata: { count },
  });

  revalidatePath(`/admin/elections/${electionId}`);
  return { generatedTokens: plaintextTokens };
}

export async function revokeTokenAction(
  electionId: string,
  tokenId: string
): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);
  const admin = createAdminClient();
  if (await panelLimitReached(admin, profile.id, 'operasi')) return { error: LIMIT_ERROR };
  const { election, error: notEditable } = await getEditableElection(admin, electionId);
  if (!election) return { error: notEditable };
  if (!uuidSchema.safeParse(tokenId).success) return { error: 'Token tidak ditemukan.' };

  const { data: revoked, error } = await admin
    .from('voter_tokens')
    .update({ is_revoked: true })
    .eq('id', tokenId)
    .eq('election_id', electionId)
    .eq('is_used', false)
    .eq('is_revoked', false)
    .select('id');

  if (error || !revoked?.length) {
    return {
      error: publicDbError('cabut token', error, 'Token sudah terpakai atau sudah dicabut.'),
    };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'revoke_voter_token',
    entityType: 'voter_token',
    entityId: tokenId,
    metadata: { electionId },
  });

  revalidatePath(`/admin/elections/${electionId}`);
  return {};
}

export async function deleteElectionAction(electionId: string): Promise<ActionResult> {
  const profile = await requireRole(['super_admin', 'election_admin']);
  if (!uuidSchema.safeParse(electionId).success) return { error: 'Pemilihan tidak ditemukan.' };

  const admin = createAdminClient();
  if (await panelLimitReached(admin, profile.id, 'operasi')) return { error: LIMIT_ERROR };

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
    return { error: publicDbError('hapus pemilihan', error, 'Gagal menghapus pemilihan.') };
  }

  await writeAuditLog(admin, {
    actor: profile,
    action: 'soft_delete_election',
    entityType: 'election',
    entityId: electionId,
    metadata: { title: current.title, previousStatus: current.status },
  });

  revalidatePath('/');
  revalidatePath('/history');
  revalidatePath('/dashboard');
  redirect('/dashboard');
}
