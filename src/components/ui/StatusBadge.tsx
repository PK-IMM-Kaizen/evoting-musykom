import type { ElectionStatus } from '@/types/database';

interface StatusBadgeProps {
  status: ElectionStatus;
  isLegacyArchive?: boolean;
}

const STATUS_CONFIG: Record<ElectionStatus, { label: string; style: string }> = {
  draft: {
    label: 'Draf',
    style: 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]',
  },
  scheduled: {
    label: 'Terjadwal',
    style: 'bg-[var(--status-scheduled-bg)] text-[var(--status-scheduled-fg)]',
  },
  active: {
    label: 'Berlangsung',
    style: 'bg-[var(--status-active-bg)] text-[var(--status-active-fg)]',
  },
  closed: {
    label: 'Selesai',
    style: 'bg-[var(--status-closed-bg)] text-[var(--status-closed-fg)]',
  },
  archived: {
    label: 'Arsip',
    style: 'bg-[var(--status-archived-bg)] text-[var(--status-archived-fg)]',
  },
};

export function StatusBadge({ status, isLegacyArchive = false }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  const label = isLegacyArchive ? 'Arsip Historis • Read-Only' : config.label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase ${config.style}`}
    >
      {status === 'active' && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />
      )}
      {label}
    </span>
  );
}
