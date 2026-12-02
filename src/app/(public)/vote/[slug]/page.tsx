import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock } from 'lucide-react';
import {
  formatPeriodDate,
  getPublicElectionDetailBySlug,
  getVotingWindowStatus,
} from '@/lib/queries/archives';
import { EmptyState } from '@/components/ui/EmptyState';
import { VotingBoothClient } from './VotingBoothClient';

export const dynamic = 'force-dynamic';

export default async function VotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const election = await getPublicElectionDetailBySlug(slug);

  if (!election) {
    notFound();
  }

  const { notStarted, isOpen } = getVotingWindowStatus(
    election.status,
    election.startsAt,
    election.endsAt
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-1 text-center">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
          {election.title}
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Periode: {formatPeriodDate(election.startsAt)} — {formatPeriodDate(election.endsAt)}
        </p>
      </header>

      {!isOpen ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title="Bilik Suara Belum / Tidak Dibuka"
          description={
            notStarted
              ? 'Pemilihan belum memasuki waktu mulai yang dijadwalkan panitia.'
              : 'Pemilihan telah selesai atau saat ini tidak berstatus aktif.'
          }
          action={
            <Link
              href={`/elections/${election.slug}`}
              className="inline-flex h-10 items-center rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)]"
            >
              Lihat Detail Pemilihan
            </Link>
          }
        />
      ) : (
        <VotingBoothClient election={election} />
      )}
    </div>
  );
}
