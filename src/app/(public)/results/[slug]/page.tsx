import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Award, BarChart3, Lock, Users } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatPeriodDate, getPublicElectionResultsBySlug } from '@/lib/queries/archives';

export const dynamic = 'force-dynamic';

export default async function ElectionResultsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPublicElectionResultsBySlug(slug);

  if (!data) {
    notFound();
  }

  const { election, participation, positions } = data;
  const isHidden = positions.length === 0;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/elections/${election.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Detail Pemilihan
        </Link>
        <Link
          href="/history"
          className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Semua Arsip Pemilihan
        </Link>
      </div>

      <header className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <StatusBadge status={election.status} isLegacyArchive={election.isLegacyArchive} />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Hasil Akhir: {election.title}
        </h1>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Periode: {formatPeriodDate(election.startsAt)} — {formatPeriodDate(election.endsAt)}
        </p>

        {participation && (
          <div className="mt-6 grid gap-px overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--border-default)] sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-[var(--bg-page)] p-4">
              <p className="text-xs font-medium text-[var(--text-muted)]">Token Diterbitkan</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {participation.totalTokensIssued}
              </p>
            </div>
            <div className="bg-[var(--bg-page)] p-4">
              <p className="text-xs font-medium text-[var(--text-muted)]">Token Terpakai</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--brand-primary)]">
                {participation.totalTokensUsed}
              </p>
            </div>
            <div className="bg-[var(--bg-page)] p-4">
              <p className="text-xs font-medium text-[var(--text-muted)]">Token Sisa</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {participation.totalTokensUnused}
              </p>
            </div>
            <div className="bg-[var(--bg-page)] p-4">
              <p className="text-xs font-medium text-[var(--text-muted)]">Tingkat Partisipasi</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {participation.participationRate}%
              </p>
            </div>
          </div>
        )}
      </header>

      {isHidden ? (
        <EmptyState
          icon={<Lock className="h-6 w-6" />}
          title="Hasil Belum Dipublikasikan"
          description="Sesuai kebijakan visibilitas panitia, rekapitulasi hasil pemilihan ini belum dibuka untuk publik."
        />
      ) : (
        <div className="space-y-10">
          {positions.map((pos) => (
            <section
              key={pos.positionId}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[var(--brand-primary)]" />
                  <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                    {pos.positionTitle}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                  <Users className="h-4 w-4" />
                  Total Suara Sah: {pos.totalVotes} • Kuota Terpilih: Top {pos.maxChoices}
                </span>
              </div>

              <div className="mt-5 divide-y divide-[var(--border-default)]">
                {pos.candidates.map((cand, index) => {
                  const rank = index + 1;
                  const isWinnerQuota = rank <= pos.maxChoices;
                  const percentage =
                    pos.totalVotes > 0
                      ? Math.round((cand.finalVoteCount / pos.totalVotes) * 1000) / 10
                      : 0;

                  return (
                    <div
                      key={cand.candidateId}
                      className={`py-4 first:pt-1 last:pb-1 ${
                        isWinnerQuota ? 'bg-[var(--brand-accent-soft)]/25 -mx-3 px-3 rounded-lg' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <span className="w-7 text-sm font-bold tabular-nums text-[var(--text-muted)]">
                            {String(rank).padStart(2, '0')}
                          </span>
                          {cand.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cand.photoUrl}
                              alt={`Foto ${cand.name}`}
                              className="h-12 w-12 shrink-0 rounded-lg border border-[var(--border-default)] object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface-muted)] text-xs font-bold tabular-nums text-[var(--text-muted)]">
                              {String(cand.candidateNumber).padStart(2, '0')}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-[var(--text-primary)]">{cand.name}</p>
                            <p className="text-xs tabular-nums text-[var(--text-muted)]">
                              Nomor Urut {cand.candidateNumber}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {isWinnerQuota && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--brand-accent-soft)] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-accent-text)]">
                              <Award className="h-3 w-3" />
                              Terpilih
                            </span>
                          )}
                          <div className="text-right tabular-nums">
                            <p className="text-base font-extrabold text-[var(--text-primary)]">
                              {cand.finalVoteCount}
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">{percentage}%</p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isWinnerQuota
                              ? 'bg-gradient-to-r from-[var(--mk-maroon)] via-[var(--mk-orange)] to-[var(--mk-yellow)]'
                              : 'bg-[var(--text-muted)]/50'
                          }`}
                          style={{ width: `${Math.min(100, percentage)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
