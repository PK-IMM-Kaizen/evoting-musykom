import { candidatePhotoUrl } from '@/lib/photoUrl';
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
  previewPhotoUrls: string[];
  tokenStats?: {
    issued: number;
    used: number;
    unused: number;
  } | null;
}

export interface PublicAnnouncementItem {
  id: string;
  title: string;
  content: string;
  createdAt: string;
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

export function getVotingWindowStatus(
  status: ElectionStatus,
  startsAt: string | null,
  endsAt: string | null
) {
  const now = Date.now();
  const notStarted = startsAt ? now < new Date(startsAt).getTime() : false;
  const ended = endsAt ? now > new Date(endsAt).getTime() : false;
  return {
    notStarted,
    ended,
    isOpen: status === 'active' && !notStarted && !ended,
  };
}

export async function getPublicHistoricalElections(): Promise<{
  configured: boolean;
  elections: PublicElectionItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, elections: [] };
  }

  const supabase = await createClient();
  // throwOnError: saat Supabase tidak terjangkau, tampilkan gangguan, bukan daftar kosong atau 0 suara.
  const { data } = await supabase
    .from('elections')
    .select(
      'id, title, slug, description, status, result_visibility, is_legacy_archive, starts_at, ends_at'
    )
    .in('status', ['closed', 'archived'])
    .is('deleted_at', null)
    .order('ends_at', { ascending: false, nullsFirst: false })
    .throwOnError();

  const electionIds = data.map((row) => row.id);
  const [{ data: positionRows }, { data: snapshotRows }] = await Promise.all([
    electionIds.length > 0
      ? supabase
          .from('positions')
          .select('id, election_id')
          .in('election_id', electionIds)
          .throwOnError()
      : Promise.resolve({ data: [] }),
    electionIds.length > 0
      ? supabase
          .from('archive_result_snapshots')
          .select('election_id, total_tokens_issued, total_tokens_used')
          .in('election_id', electionIds)
          .throwOnError()
      : Promise.resolve({ data: [] }),
  ]);

  const countMap = new Map<string, number>();
  const posToElection = new Map<string, string>();
  const positionIds: string[] = [];
  for (const p of positionRows ?? []) {
    countMap.set(p.election_id, (countMap.get(p.election_id) ?? 0) + 1);
    posToElection.set(p.id, p.election_id);
    positionIds.push(p.id);
  }

  const { data: candRows } =
    positionIds.length > 0
      ? await supabase
          .from('candidates')
          .select('position_id, photo_path, candidate_number')
          .in('position_id', positionIds)
          .is('deleted_at', null)
          .order('candidate_number', { ascending: true })
          .throwOnError()
      : { data: [] };

  const photoMap = new Map<string, string[]>();
  for (const c of candRows ?? []) {
    if (!c.photo_path) continue;
    const eId = posToElection.get(c.position_id);
    if (!eId) continue;
    const list = photoMap.get(eId) ?? [];
    if (list.length < 4) {
      list.push(candidatePhotoUrl(c.photo_path));
      photoMap.set(eId, list);
    }
  }

  const tokenStatsMap = new Map<string, { issued: number; used: number; unused: number }>();
  for (const s of snapshotRows ?? []) {
    if (!tokenStatsMap.has(s.election_id)) {
      tokenStatsMap.set(s.election_id, {
        issued: s.total_tokens_issued,
        used: s.total_tokens_used,
        unused: Math.max(0, s.total_tokens_issued - s.total_tokens_used),
      });
    }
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
      previewPhotoUrls: photoMap.get(row.id) ?? [],
      tokenStats: tokenStatsMap.get(row.id) ?? null,
    })),
  };
}

export async function getPublicHomeData(): Promise<{
  configured: boolean;
  activeElections: PublicElectionItem[];
  announcements: PublicAnnouncementItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, activeElections: [], announcements: [] };
  }

  const supabase = await createClient();
  const [{ data: elections }, { data: announcements }] = await Promise.all([
    supabase
      .from('elections')
      .select(
        'id, title, slug, description, status, result_visibility, is_legacy_archive, starts_at, ends_at'
      )
      .in('status', ['active', 'scheduled'])
      .is('deleted_at', null)
      .order('starts_at', { ascending: true, nullsFirst: false })
      .throwOnError(),
    supabase
      .from('announcements')
      .select('id, title, content, created_at')
      .eq('is_published', true)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(6)
      .throwOnError(),
  ]);

  const electionIds = (elections ?? []).map((e) => e.id);
  const { data: positionRows } =
    electionIds.length > 0
      ? await supabase
          .from('positions')
          .select('election_id')
          .in('election_id', electionIds)
          .throwOnError()
      : { data: [] };

  const countMap = new Map<string, number>();
  for (const p of positionRows ?? []) {
    countMap.set(p.election_id, (countMap.get(p.election_id) ?? 0) + 1);
  }

  return {
    configured: true,
    activeElections: (elections ?? []).map((row) => ({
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
      previewPhotoUrls: [],
      tokenStats: null,
    })),
    announcements: (announcements ?? []).map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      createdAt: a.created_at,
    })),
  };
}

export async function getPublicElectionDetailBySlug(
  slug: string
): Promise<PublicElectionDetail | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const { data: election } = await supabase
    .from('elections')
    .select(
      'id, title, slug, description, status, result_visibility, is_legacy_archive, starts_at, ends_at'
    )
    .eq('slug', slug)
    .neq('status', 'draft')
    .is('deleted_at', null)
    .maybeSingle()
    .throwOnError();

  if (!election) return null;

  const { data: positions } = await supabase
    .from('positions')
    .select('id, title, min_choices, max_choices, sort_order')
    .eq('election_id', election.id)
    .order('sort_order', { ascending: true })
    .throwOnError();

  const positionIds = (positions ?? []).map((p) => p.id);
  const { data: candidates } =
    positionIds.length > 0
      ? await supabase
          .from('candidates')
          .select('id, position_id, candidate_number, name, photo_path, vision, mission')
          .in('position_id', positionIds)
          .is('deleted_at', null)
          .order('candidate_number', { ascending: true })
          .throwOnError()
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
        photoUrl: c.photo_path ? candidatePhotoUrl(c.photo_path) : null,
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
    previewPhotoUrls: [],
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
  const { data: rpcRows } = await supabase
    .rpc('get_election_results', { p_election_id: detail.id })
    .throwOnError();

  let rowsToUse: {
    position_id: string;
    candidate_id: string;
    vote_count: number;
    total_tokens_issued: number;
    total_tokens_used: number;
  }[] = [];

  if (Array.isArray(rpcRows) && rpcRows.length > 0) {
    rowsToUse = rpcRows.map((r) => ({
      position_id: r.position_id,
      candidate_id: r.candidate_id,
      vote_count: Number(r.vote_count),
      total_tokens_issued: Number(r.total_tokens_issued),
      total_tokens_used: Number(r.total_tokens_used),
    }));
  } else {
    const { data: snapshots } = await supabase
      .from('archive_result_snapshots')
      .select('position_id, candidate_id, final_vote_count, total_tokens_issued, total_tokens_used')
      .eq('election_id', detail.id)
      .throwOnError();

    rowsToUse = (snapshots ?? []).map((s) => ({
      position_id: s.position_id,
      candidate_id: s.candidate_id,
      vote_count: s.final_vote_count,
      total_tokens_issued: s.total_tokens_issued,
      total_tokens_used: s.total_tokens_used,
    }));
  }

  const firstSnap = rowsToUse[0];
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
  for (const row of rowsToUse) {
    snapMap.set(`${row.position_id}:${row.candidate_id}`, row.vote_count);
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
