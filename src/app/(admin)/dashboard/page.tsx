import Link from 'next/link';
import { Calendar, PlusCircle, Settings2 } from 'lucide-react';
import { requireRole } from '@/lib/auth/guards';
import { createClient } from '@/lib/supabase/server';
import { formatPeriodDate } from '@/lib/queries/archives';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const profile = await requireRole(['super_admin', 'election_admin', 'auditor']);
  const supabase = await createClient();

  const { data: elections } = await supabase
    .from('elections')
    .select('id, title, slug, status, is_legacy_archive, starts_at, ends_at, created_at')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .throwOnError();

  const list = elections ?? [];
  const activeCount = list.filter((e) => e.status === 'active').length;
  const scheduledCount = list.filter((e) => e.status === 'scheduled').length;
  const archivedCount = list.filter((e) => e.status === 'archived').length;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            Dashboard Panitia Pemilihan
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola jadwal pemilihan, kandidat, dan token pemilih sekali pakai.
          </p>
        </div>

        {profile.role !== 'auditor' && (
          <Link
            href="/admin/elections/new"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            <PlusCircle className="h-4 w-4" />
            Buat Pemilihan Baru
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Total Pemilihan</p>
          <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{list.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Sedang Aktif</p>
          <p className="mt-1 text-2xl font-bold text-[var(--brand-primary)]">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Terjadwal</p>
          <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{scheduledCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Arsip</p>
          <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{archivedCount}</p>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Daftar Pemilihan</h2>

        {list.length === 0 ? (
          <EmptyState
            title="Belum Ada Pemilihan"
            description="Buat pemilihan baru untuk mulai mengatur jadwal, kandidat, dan token pemilih."
          />
        ) : (
          <div className="space-y-3">
            {list.map((elec) => (
              <div
                key={elec.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={elec.status} isLegacyArchive={elec.is_legacy_archive} />
                    <span className="font-mono text-xs text-[var(--text-muted)]">/{elec.slug}</span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{elec.title}</h3>
                  <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatPeriodDate(elec.starts_at)} — {formatPeriodDate(elec.ends_at)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/admin/elections/${elec.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Kelola &amp; Token
                  </Link>
                  <Link
                    href={`/elections/${elec.slug}`}
                    className="inline-flex h-9 items-center rounded-lg border border-[var(--border-default)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    Lihat Publik
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
