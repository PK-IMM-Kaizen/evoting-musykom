import Link from 'next/link';
import { Archive, Lock, Megaphone, ShieldCheck, Vote } from 'lucide-react';
import { ElectionCard } from '@/components/elections/ElectionCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatPeriodDate, getPublicHomeData } from '@/lib/queries/archives';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { configured, activeElections, announcements } = await getPublicHomeData();

  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 sm:py-14">
      {/* Hero Section */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-10">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Sistem E-Voting Terstruktur &amp; Dapat Diaudit
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Pemilihan Digital yang Aman, Rahasia, dan Transparan
          </h1>
          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            Portal informasi pemilihan organisasi, profil kandidat, pengumuman resmi panitia, bilik
            suara berbasis token sekali pakai, dan arsip hasil pemilihan.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="#daftar-pemilihan"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <Vote className="h-4 w-4" />
              Pemilihan Aktif
            </a>
            <Link
              href="/history"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
            >
              <Archive className="h-4 w-4" />
              Arsip &amp; Riwayat
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
            >
              <Lock className="h-4 w-4" />
              Portal Panlih / Superadmin
            </Link>
          </div>
        </div>
      </section>

      {/* Daftar Pemilihan Aktif / Terjadwal */}
      <section id="daftar-pemilihan" className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Pemilihan Aktif &amp; Terjadwal
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Pemilihan yang sedang dibuka atau dijadwalkan oleh panitia pemilihan.
          </p>
        </div>

        {!configured ? (
          <EmptyState
            icon={<Vote className="h-6 w-6" />}
            title="Supabase Belum Dikonfigurasi"
            description="Lengkapi .env.local untuk memuat daftar pemilihan dari database."
          />
        ) : activeElections.length === 0 ? (
          <EmptyState
            icon={<Vote className="h-6 w-6" />}
            title="Belum Ada Pemilihan Aktif"
            description="Saat ini belum ada pemilihan yang dibuka atau dijadwalkan. Anda dapat melihat riwayat pemilihan sebelumnya pada menu Arsip & Riwayat."
            action={
              <Link
                href="/history"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)]"
              >
                <Archive className="h-4 w-4" />
                Lihat Arsip Pemilihan
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {activeElections.map((election) => (
              <ElectionCard
                key={election.id}
                election={{
                  id: election.id,
                  title: election.title,
                  slug: election.slug,
                  description: election.description || 'Tidak ada deskripsi tambahan.',
                  status: election.status,
                  startsAt: formatPeriodDate(election.startsAt),
                  endsAt: formatPeriodDate(election.endsAt),
                  positionCount: election.positionCount,
                  detailHref: `/elections/${election.slug}`,
                  voteHref: election.status === 'active' ? `/vote/${election.slug}` : undefined,
                  resultHref:
                    election.resultVisibility === 'live' ? `/results/${election.slug}` : undefined,
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Pengumuman Resmi */}
      <section id="pengumuman" className="space-y-5">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Pengumuman Resmi</h2>
        </div>

        {announcements.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-6 w-6" />}
            title="Belum Ada Pengumuman"
            description="Pengumuman resmi dari panitia pemilihan akan muncul di sini."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {announcements.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
              >
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {formatPeriodDate(item.createdAt)}
                </p>
                <h3 className="mt-1.5 text-base font-bold text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
