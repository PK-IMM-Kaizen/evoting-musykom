import Link from 'next/link';
import { Archive, ArrowRight, CheckCircle2, Lock, Megaphone, Shield, Vote } from 'lucide-react';
import { ElectionCard } from '@/components/elections/ElectionCard';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  formatPeriodDate,
  getPublicHistoricalElections,
  getPublicHomeData,
} from '@/lib/queries/archives';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [{ configured, activeElections, announcements }, { elections: archivedElections }] =
    await Promise.all([getPublicHomeData(), getPublicHistoricalElections()]);

  return (
    <div className="mx-auto max-w-6xl space-y-20 px-4 py-12 sm:px-6 sm:py-16">
      {/* Editorial Asymmetric Hero */}
      <section className="animate-enter grid gap-10 border-b border-[var(--border-default)] pb-14 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-7">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand-primary)]">
            Sistem Pemungutan Suara Organisasi
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Pemilihan digital dengan kerahasiaan suara yang terjaga.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
            Akses bilik suara berbasis token acak sekali pakai, tinjau profil kandidat, pantau hasil
            resmi sesuai kebijakan panitia, dan telusuri arsip pemilihan sebelumnya.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#daftar-pemilihan"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)] transition-all hover:bg-[var(--brand-primary-hover)] active:scale-[0.98]"
            >
              <Vote className="h-4 w-4" />
              Lihat Pemilihan Aktif
            </a>
            <Link
              href="/history"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--bg-surface-muted)] active:scale-[0.98]"
            >
              <Archive className="h-4 w-4" />
              Arsip Pemilihan
            </Link>
          </div>
        </div>

        {/* Live System & Integrity Summary Panel */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="h-1.5 w-full bg-gradient-to-r from-[var(--mk-maroon)] via-[var(--mk-orange)] to-[var(--mk-yellow)]" />
            <div className="p-6">
              <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Ringkasan Portal
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-orange)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {configured ? 'Terhubung Database' : 'Mode Inisialisasi'}
                </span>
              </div>

            <div className="grid grid-cols-2 gap-4 border-b border-[var(--border-default)] py-5">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Pemilihan Aktif</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {activeElections.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Arsip Tersimpan</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {archivedElections.length}
                </p>
              </div>
            </div>

            <ul className="space-y-3 pt-5 text-xs text-[var(--text-secondary)]">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <span>Satu token acak hanya berlaku untuk satu kali transaksi atomik.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Shield className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <span>Kotak suara memisahkan identitas pemilih dari kandidat terpilih.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <span>Arsip historis terkunci read-only melalui kebijakan RLS database.</span>
              </li>
            </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Daftar Pemilihan Aktif / Terjadwal */}
      <section id="daftar-pemilihan" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Pemilihan Aktif &amp; Terjadwal
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Pemilihan yang sedang dibuka atau dijadwalkan oleh panitia pemilihan.
            </p>
          </div>
          {archivedElections.length > 0 && (
            <Link
              href="/history"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline"
            >
              Lihat {archivedElections.length} Arsip Sebelumnya
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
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
            description="Saat ini belum ada pemilihan yang dibuka atau dijadwalkan. Anda dapat meninjau riwayat pemilihan sebelumnya pada halaman Arsip."
            action={
              <Link
                href="/history"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)]"
              >
                <Archive className="h-4 w-4" />
                Buka Arsip Pemilihan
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
      <section id="pengumuman" className="space-y-6 border-t border-[var(--border-default)] pt-14">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Pengumuman Resmi
          </h2>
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
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6"
              >
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {formatPeriodDate(item.createdAt)}
                </p>
                <h3 className="mt-2 text-base font-bold text-[var(--text-primary)]">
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
