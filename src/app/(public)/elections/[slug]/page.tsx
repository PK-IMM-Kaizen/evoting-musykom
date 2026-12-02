import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BarChart3, Calendar, Users } from 'lucide-react';
import { CandidateListWithModal } from '@/components/elections/CandidateDetailModal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatPeriodDate, getPublicElectionDetailBySlug } from '@/lib/queries/archives';

export const dynamic = 'force-dynamic';

export default async function ElectionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const election = await getPublicElectionDetailBySlug(slug);

  if (!election) {
    notFound();
  }

  const canViewResults =
    election.resultVisibility === 'live' ||
    (election.resultVisibility === 'after_close' &&
      (election.status === 'closed' || election.status === 'archived'));

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <div>
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Riwayat Pemilihan
        </Link>
      </div>

      <header className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge status={election.status} isLegacyArchive={election.isLegacyArchive} />
          {canViewResults && (
            <Link
              href={`/results/${election.slug}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <BarChart3 className="h-4 w-4" />
              Lihat Hasil Akhir
            </Link>
          )}
        </div>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {election.title}
        </h1>
        {election.description && (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {election.description}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-6 border-t border-[var(--border-default)] pt-4 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            Periode: {formatPeriodDate(election.startsAt)} — {formatPeriodDate(election.endsAt)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4" />
            {election.positions.length} Jabatan
          </span>
        </div>
      </header>

      <div className="space-y-10">
        {election.positions.map((position) => (
          <section key={position.id} className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-default)] pb-3">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">{position.title}</h2>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Aturan Pilihan:{' '}
                {position.minChoices === position.maxChoices
                  ? `Tepat ${position.maxChoices} kandidat`
                  : `${position.minChoices} s.d. ${position.maxChoices} kandidat`}
              </span>
            </div>

            <CandidateListWithModal candidates={position.candidates} />
          </section>
        ))}
      </div>
    </div>
  );
}
