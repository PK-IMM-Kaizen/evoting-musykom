import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { ElectionStatus, ResultVisibility } from '@/types/database';

export interface PublicElectionItem {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  status: ElectionStatus;
  resultVisibility: ResultVisibility;
  isLegacyArchive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  positionCount: number;
}

export interface PublicCandidateItem {
  id: string;
  candidateNumber: number;
  name: string;
  photoUrl: string | null;
  vision: string | null;
  mission: string | null;
}

export interface PublicPositionWithCandidates {
  id: string;
  title: string;
  minChoices: number;
  maxChoices: number;
  sortOrder: number;
  candidates: PublicCandidateItem[];
}

export interface PublicElectionDetail extends PublicElectionItem {
  positions: PublicPositionWithCandidates[];
}

export interface CandidateResultRow {
  candidateId: string;
  candidateNumber: number;
  name: string;
  photoUrl: string | null;
  finalVoteCount: number;
}

export interface PositionResultGroup {
  positionId: string;
  positionTitle: string;
  maxChoices: number;
  totalVotes: number;
  candidates: CandidateResultRow[];
}

export interface PublicElectionResults {
  election: PublicElectionItem;
  participation: {
    totalTokensIssued: number;
    totalTokensUsed: number;
    totalTokensUnused: number;
    participationRate: number;
  } | null;
  positions: PositionResultGroup[];
}

export function formatPeriodDate(iso: string | null): string {
  if (!iso) return 'Tidak ditentukan';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(iso));
}

export async function getPublicHistoricalElections(): Promise<{
  configured: boolean;
  elections: PublicElectionItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, elections: [] };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('elections')
    .select(
      'id, title, slug, description, status, result_visibility, is_legacy_archive, starts_at, ends_at'
    )
    .in('status', ['closed', 'archived'])
    .is('deleted_at', null)
    .order('ends_at', { ascending: false, nullsFirst: false });

  if (error || !data) {
    return { configured: true, elections: [] };
  }

  const electionIds = data.map((row) => row.id);
  const { data: positionRows } =
    electionIds.length > 0
      ? await supabase.from('positions').select('election_id').in('election_id', electionIds)
      : { data: [] };

  const countMap = new Map<string, number>();
  for (const p of positionRows ?? []) {
    countMap.set(p.election_id, (countMap.get(p.election_id) ?? 0) + 1);
  }

  return {
    configured: true,
    elections: data.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      status: row.status,
      resultVisibility: row.result_visibility,
      isLegacyArchive: row.is_legacy_archive,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      positionCount: countMap.get(row.id) ?? 0,
    })),
  };
}

export async function getPublicElectionDetailBySlug(
  slug: string
): Promise<PublicElectionDetail | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const { data: election, error } = await supabase
    .from('elections')
    .select(
      'id, title, slug, description, status, result_visibility, is_legacy_archive, starts_at, ends_at'
    )
    .eq('slug', slug)
    .neq('status', 'draft')
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !election) return null;

  const { data: positions } = await supabase
    .from('positions')
    .select('id, title, min_choices, max_choices, sort_order')
    .eq('election_id', election.id)
    .order('sort_order', { ascending: true });

  const positionIds = (positions ?? []).map((p) => p.id);
  const { data: candidates } =
    positionIds.length > 0
      ? await supabase
          .from('candidates')
          .select('id, position_id, candidate_number, name, photo_path, vision, mission')
          .in('position_id', positionIds)
          .is('deleted_at', null)
          .order('candidate_number', { ascending: true })
      : { data: [] };

  const mappedPositions: PublicPositionWithCandidates[] = (positions ?? []).map((pos) => ({
    id: pos.id,
    title: pos.title,
    minChoices: pos.min_choices,
    maxChoices: pos.max_choices,
    sortOrder: pos.sort_order,
    candidates: (candidates ?? [])
      .filter((c) => c.position_id === pos.id)
      .map((c) => ({
        id: c.id,
        candidateNumber: c.candidate_number,
        name: c.name,
        photoUrl: c.photo_path
          ? supabase.storage.from('candidate-photos').getPublicUrl(c.photo_path).data.publicUrl
          : null,
        vision: c.vision,
        mission: c.mission,
      })),
  }));

  return {
    id: election.id,
    title: election.title,
    slug: election.slug,
    description: election.description,
    status: election.status,
    resultVisibility: election.result_visibility,
    isLegacyArchive: election.is_legacy_archive,
    startsAt: election.starts_at,
    endsAt: election.ends_at,
    positionCount: mappedPositions.length,
    positions: mappedPositions,
  };
}

export async function getPublicElectionResultsBySlug(
  slug: string
): Promise<PublicElectionResults | null> {
  const detail = await getPublicElectionDetailBySlug(slug);
  if (!detail) return null;

  const canShowPublicResults =
    detail.resultVisibility === 'live' ||
    (detail.resultVisibility === 'after_close' &&
      (detail.status === 'closed' || detail.status === 'archived'));

  if (!canShowPublicResults) {
    return {
      election: detail,
      participation: null,
      positions: [],
    };
  }

  const supabase = await createClient();
  const { data: snapshots } = await supabase
    .from('archive_result_snapshots')
    .select('position_id, candidate_id, final_vote_count, total_tokens_issued, total_tokens_used')
    .eq('election_id', detail.id);

  const firstSnap = snapshots?.[0];
  const participation = firstSnap
    ? {
        totalTokensIssued: firstSnap.total_tokens_issued,
        totalTokensUsed: firstSnap.total_tokens_used,
        totalTokensUnused: Math.max(0, firstSnap.total_tokens_issued - firstSnap.total_tokens_used),
        participationRate:
          firstSnap.total_tokens_issued > 0
            ? Math.round((firstSnap.total_tokens_used / firstSnap.total_tokens_issued) * 1000) / 10
            : 0,
      }
    : null;

  const snapMap = new Map<string, number>();
  for (const row of snapshots ?? []) {
    snapMap.set(`${row.position_id}:${row.candidate_id}`, row.final_vote_count);
  }

  const positionResults: PositionResultGroup[] = detail.positions.map((pos) => {
    const rows: CandidateResultRow[] = pos.candidates
      .map((cand) => ({
        candidateId: cand.id,
        candidateNumber: cand.candidateNumber,
        name: cand.name,
        photoUrl: cand.photoUrl,
        finalVoteCount: snapMap.get(`${pos.id}:${cand.id}`) ?? 0,
      }))
      .sort((a, b) => b.finalVoteCount - a.finalVoteCount || a.candidateNumber - b.candidateNumber);

    const totalVotes = rows.reduce((sum, r) => sum + r.finalVoteCount, 0);
    return {
      positionId: pos.id,
      positionTitle: pos.title,
      maxChoices: pos.maxChoices,
      totalVotes,
      candidates: rows,
    };
  });

  return {
    election: detail,
    participation,
    positions: positionResults,
  };
}
