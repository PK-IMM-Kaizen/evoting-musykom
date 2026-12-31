import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { requireRole } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ElectionScheduleForm } from './ElectionScheduleForm';
import { AddCandidateForm } from './AddCandidateForm';
import { TokenManager } from './TokenManager';
import { CopyVoteLink } from './CopyVoteLink';
import { DeleteElectionButton } from './DeleteElectionButton';
import { candidatePhotoUrl } from '@/lib/photoUrl';
import { RevokeTokenButton } from './RevokeTokenButton';

export const dynamic = 'force-dynamic';

const TOKEN_LIST_LIMIT = 100;

function toWibInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Konversi ke WIB (+07:00) format YYYY-MM-DDTHH:mm
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16);
}

export default async function ManageElectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hint?: string | string[] }>;
}) {
  const profile = await requireRole(['super_admin', 'election_admin', 'auditor']);
  const { id } = await params;
  const hint = String((await searchParams).hint ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-4);
  const supabase = await createClient();

  const { data: election } = await supabase
    .from('elections')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
    .throwOnError();

  if (!election) {
    notFound();
  }

  // Statistik dihitung di database, terpisah dari daftar yang dibatasi.
  const countTokens = () =>
    supabase
      .from('voter_tokens')
      .select('id', { count: 'exact', head: true })
      .eq('election_id', election.id)
      .throwOnError();
  let tokenQuery = supabase
    .from('voter_tokens')
    .select('id, token_hint, is_used, is_revoked, created_at')
    .eq('election_id', election.id);
  if (hint) tokenQuery = tokenQuery.eq('token_hint', hint);

  const [
    { data: positions },
    { data: tokens },
    { data: snapshots },
    { count: totalCount },
    { count: activeCount },
    { count: usedTokenCount },
  ] = await Promise.all([
    supabase
      .from('positions')
      .select('id, title, min_choices, max_choices')
      .eq('election_id', election.id)
      .order('sort_order', { ascending: true })
      .throwOnError(),
    tokenQuery.order('created_at', { ascending: false }).limit(TOKEN_LIST_LIMIT).throwOnError(),
    supabase
      .from('archive_result_snapshots')
      .select('total_tokens_issued, total_tokens_used')
      .eq('election_id', election.id)
      .limit(1)
      .throwOnError(),
    countTokens(),
    countTokens().eq('is_revoked', false),
    countTokens().eq('is_used', true),
  ]);

  const positionIds = (positions ?? []).map((p) => p.id);
  const { data: candidates } =
    positionIds.length > 0
      ? await supabase
          .from('candidates')
          .select('id, position_id, candidate_number, name, photo_path')
          .in('position_id', positionIds)
          .is('deleted_at', null)
          .order('candidate_number', { ascending: true })
          .throwOnError()
      : { data: [] };

  const readOnly =
    profile.role === 'auditor' ||
    election.status === 'archived' ||
    election.is_legacy_archive;

  const tokenList = tokens ?? [];
  const snap = snapshots?.[0];
  const issuedCount = snap ? snap.total_tokens_issued : (activeCount ?? 0);
  const usedCount = snap ? snap.total_tokens_used : (usedTokenCount ?? 0);
  const remainingCount = Math.max(0, issuedCount - usedCount);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/elections/${election.slug}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Detail Publik
          </Link>
          {election.status === 'active' && (
            <Link
              href={`/vote/${election.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 text-xs font-semibold text-[var(--brand-primary-fg)]"
            >
              Buka Bilik Suara
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <StatusBadge status={election.status} isLegacyArchive={election.is_legacy_archive} />
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">{election.title}</h1>
        <p className="font-mono text-xs text-[var(--text-muted)]">Slug: /{election.slug}</p>
      </div>

      {!election.is_legacy_archive && (
        <CopyVoteLink slug={election.slug} title={election.title} />
      )}

      <ElectionScheduleForm
        electionId={election.id}
        status={election.status}
        resultVisibility={election.result_visibility}
        startsAtInput={toWibInputValue(election.starts_at)}
        endsAtInput={toWibInputValue(election.ends_at)}
        readOnly={readOnly}
      />

      {/* Manajemen Kandidat per Jabatan */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Jabatan &amp; Kandidat</h2>

        {(positions ?? []).map((pos) => {
          const posCands = (candidates ?? []).filter((c) => c.position_id === pos.id);
          const nextNum =
            posCands.length > 0
              ? Math.max(...posCands.map((c) => c.candidate_number)) + 1
              : 1;

          return (
            <div key={pos.id} className="space-y-4 border-t border-[var(--border-default)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">{pos.title}</h3>
                <span className="text-xs text-[var(--text-muted)]">
                  Pilihan: {pos.min_choices}–{pos.max_choices} kandidat • {posCands.length} terdaftar
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {posCands.map((c) => {
                  const photoUrl = c.photo_path ? candidatePhotoUrl(c.photo_path) : null;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-page)] p-3"
                    >
                      {photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoUrl}
                          alt={c.name}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface-muted)] text-xs font-bold">
                          #{c.candidate_number}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--brand-primary)]">
                          No. {c.candidate_number}
                        </p>
                        <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {c.name}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {!readOnly && (
                <AddCandidateForm
                  electionId={election.id}
                  positionId={pos.id}
                  nextNumber={nextNum}
                />
              )}
            </div>
          );
        })}
      </section>

      {/* Manajemen Token Sekali Pakai & Statistik Arsip */}
      <section className="space-y-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Token Pemilih Sekali Pakai
          </h2>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <span className="rounded-md bg-[var(--bg-surface-muted)] px-2.5 py-1">
              Diterbitkan: {issuedCount}
            </span>
            <span className="rounded-md bg-[var(--status-active-bg)] px-2.5 py-1 text-[var(--status-active-fg)]">
              Terpakai: {usedCount}
            </span>
            <span className="rounded-md bg-[var(--status-scheduled-bg)] px-2.5 py-1 text-[var(--status-scheduled-fg)]">
              Sisa: {remainingCount}
            </span>
          </div>
        </div>

        <TokenManager electionId={election.id} readOnly={readOnly} />

        {(totalCount ?? 0) > TOKEN_LIST_LIMIT && (
          <form className="flex flex-wrap items-end gap-3 text-xs">
            <label className="font-semibold text-[var(--text-secondary)]">
              Cari 4 karakter terakhir token
              <input
                name="hint"
                defaultValue={hint}
                maxLength={4}
                className="mt-1.5 block h-9 w-32 rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3 font-mono text-sm uppercase"
              />
            </label>
            <button
              type="submit"
              className="h-9 rounded-lg border border-[var(--border-default)] px-3 font-semibold text-[var(--text-primary)]"
            >
              Cari
            </button>
            <p className="text-[var(--text-muted)]">
              {hint
                ? `${tokenList.length} token cocok. Kosongkan untuk melihat semua.`
                : `Menampilkan ${tokenList.length} token terbaru dari ${totalCount}.`}
            </p>
          </form>
        )}

        {tokenList.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[var(--text-muted)]">
                  <th className="py-2 pr-4">Hint Token</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {tokenList.map((tok) => (
                  <tr key={tok.id} className="border-b border-[var(--border-default)]/50">
                    <td className="py-2.5 pr-4 font-mono font-semibold">••••-{tok.token_hint}</td>
                    <td className="py-2.5 pr-4">
                      {tok.is_revoked ? (
                        <span className="text-red-500">Dicabut</span>
                      ) : tok.is_used ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Terpakai</span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Aktif (Belum Dipakai)</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {!readOnly && !tok.is_used && !tok.is_revoked && (
                        <RevokeTokenButton electionId={election.id} tokenId={tok.id} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DeleteElectionButton
        electionId={election.id}
        title={election.title}
        disabled={profile.role === 'auditor' || election.is_legacy_archive}
      />
    </div>
  );
}
