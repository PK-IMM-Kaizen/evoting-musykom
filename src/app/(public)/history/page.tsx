import { Archive } from 'lucide-react';
import { ElectionCard } from '@/components/elections/ElectionCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatPeriodDate, getPublicHistoricalElections } from '@/lib/queries/archives';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const { configured, elections } = await getPublicHistoricalElections();

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-2 border-b border-[var(--border-default)] pb-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-[var(--status-archived-bg)] px-3 py-1 text-xs font-semibold text-[var(--status-archived-fg)]">
          <Archive className="h-3.5 w-3.5" />
          Arsip Publik (Read-Only)
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Riwayat &amp; Arsip Pemilihan
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Daftar pemilihan yang telah selesai maupun arsip historis terverifikasi. Halaman ini hanya
          menampilkan informasi publik, kandidat, dan rekapitulasi suara agregat tanpa data pemilih.
        </p>
      </header>

      {!configured ? (
        <EmptyState
          icon={<Archive className="h-6 w-6" />}
          title="Koneksi Supabase Belum Dikonfigurasi"
          description="Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local serta jalankan migrasi SQL agar arsip pemilihan dapat dimuat."
        />
      ) : elections.length === 0 ? (
        <EmptyState
          icon={<Archive className="h-6 w-6" />}
          title="Belum Ada Arsip Pemilihan"
          description="Pemilihan yang telah selesai atau diarsipkan akan tampil secara otomatis di halaman ini."
        />
      ) : (
        <section className="grid gap-5 sm:grid-cols-2">
          {elections.map((election) => (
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
                isLegacyArchive: election.isLegacyArchive,
                previewPhotoUrls: election.previewPhotoUrls,
                tokenStats: election.tokenStats,
                detailHref: `/elections/${election.slug}`,
                resultHref:
                  election.resultVisibility !== 'hidden'
                    ? `/results/${election.slug}`
                    : undefined,
              }}
            />
          ))}
        </section>
      )}
    </div>
  );
}
