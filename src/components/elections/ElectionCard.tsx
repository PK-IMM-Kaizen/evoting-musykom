import Link from 'next/link';
import { BarChart3, Calendar, Eye, Ticket, Users } from 'lucide-react';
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
  return (
    <article className="flex flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={election.status} isLegacyArchive={election.isLegacyArchive} />
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
            <Users className="h-3.5 w-3.5" />
            {election.positionCount} Jabatan
          </span>
        </div>

        <h3 className="mt-3 text-lg font-bold leading-snug text-[var(--text-primary)]">
          {election.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-[var(--text-secondary)]">
          {election.description}
        </p>

        {election.previewPhotoUrls && election.previewPhotoUrls.length > 0 && (
          <div className="mt-4 flex items-center gap-2">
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
            <span className="text-xs text-[var(--text-muted)]">Foto kandidat tersedia</span>
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-[var(--border-default)] pt-4">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>
            {election.startsAt} — {election.endsAt}
          </span>
        </div>

        {election.tokenStats && (
          <div className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
            <span>
              Token: <strong>{election.tokenStats.used}</strong> terpakai /{' '}
              <strong>{election.tokenStats.issued}</strong> diterbitkan ({election.tokenStats.unused}{' '}
              sisa)
            </span>
          </div>
        )}

        {(election.detailHref || election.resultHref || election.voteHref) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {election.voteHref && (
              <Link
                href={election.voteHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 text-xs font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                Masuk Bilik Suara
              </Link>
            )}
            {election.detailHref && (
              <Link
                href={election.detailHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
              >
                <Eye className="h-3.5 w-3.5" />
                Detail &amp; Kandidat
              </Link>
            )}
            {election.resultHref && (
              <Link
                href={election.resultHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--border-default)]"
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
