import Link from 'next/link';
import { ArrowUpRight, BarChart3, Calendar, Ticket, Users } from 'lucide-react';
import type { ElectionStatus } from '@/types/database';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface ElectionSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: ElectionStatus;
  startsAt: string;
  endsAt: string;
  positionCount: number;
  isLegacyArchive?: boolean;
  previewPhotoUrls?: string[];
  tokenStats?: {
    issued: number;
    used: number;
    unused: number;
  } | null;
  detailHref?: string;
  resultHref?: string;
  voteHref?: string;
}

export function ElectionCard({ election }: { election: ElectionSummary }) {
  const participationPct =
    election.tokenStats && election.tokenStats.issued > 0
      ? Math.round((election.tokenStats.used / election.tokenStats.issued) * 100)
      : null;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--text-muted)]/40 hover:shadow-sm">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={election.status} isLegacyArchive={election.isLegacyArchive} />
          <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[var(--text-muted)]">
            <Users className="h-3.5 w-3.5" />
            {election.positionCount} Jabatan
          </span>
        </div>

        <h3 className="mt-4 text-lg font-bold leading-snug tracking-tight text-[var(--text-primary)]">
          {election.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          {election.description}
        </p>

        {election.previewPhotoUrls && election.previewPhotoUrls.length > 0 && (
          <div className="mt-4 flex items-center gap-3">
            <div className="flex -space-x-2">
              {election.previewPhotoUrls.map((url, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={url}
                  src={url}
                  alt={`Kandidat ${idx + 1}`}
                  className="h-9 w-9 rounded-full border-2 border-[var(--bg-surface)] object-cover"
                  loading="lazy"
                />
              ))}
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Profil &amp; foto kandidat
            </span>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-3 border-t border-[var(--border-default)] pt-4">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>
            {election.startsAt} — {election.endsAt}
          </span>
        </div>

        {election.tokenStats && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Ticket className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span className="tabular-nums">
                  {election.tokenStats.used} / {election.tokenStats.issued} token terpakai
                </span>
              </span>
              {participationPct !== null && (
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {participationPct}%
                </span>
              )}
            </div>
            {participationPct !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--brand-primary)]"
                  style={{ width: `${Math.min(100, participationPct)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {(election.detailHref || election.resultHref || election.voteHref) && (
          <div className="flex flex-wrap gap-2 pt-2">
            {election.voteHref && (
              <Link
                href={election.voteHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-[var(--brand-primary-fg)] transition-all hover:bg-[var(--brand-primary-hover)] active:scale-[0.98]"
              >
                Masuk Bilik Suara
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {election.detailHref && (
              <Link
                href={election.detailHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--bg-surface-muted)] active:scale-[0.98]"
              >
                Detail &amp; Kandidat
              </Link>
            )}
            {election.resultHref && (
              <Link
                href={election.resultHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--bg-surface-muted)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--border-default)] active:scale-[0.98]"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Hasil Akhir
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
