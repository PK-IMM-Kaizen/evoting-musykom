import Link from 'next/link';
import { Lock, Megaphone, ShieldCheck, Vote } from 'lucide-react';
import { ElectionCard, type ElectionSummary } from '@/components/elections/ElectionCard';

// Data dummy untuk pratinjau fondasi Fase 1 (bukan data pemilih/DB lama)
const DUMMY_ELECTIONS: ElectionSummary[] = [
  {
    id: 'demo-1',
    title: 'Pemilihan Ketua & Pengurus Periode Baru (Contoh)',
    slug: 'contoh-pemilihan-pengurus',
    description:
      'Contoh tampilan kartu pemilihan aktif pada portal publik. Fitur pemungutan suara akan diaktifkan setelah Gate 0 dan rancangan keamanan disetujui.',
    status: 'active',
    startsAt: '10 Des 2026, 08:00 WIB',
    endsAt: '10 Des 2026, 17:00 WIB',
    positionCount: 2,
  },
  {
    id: 'demo-2',
    title: 'Pemilihan Dewan Perwakilan Anggota (Contoh Terjadwal)',
    slug: 'contoh-dewan-perwakilan',
    description:
      'Contoh pemilihan terjadwal yang belum dibuka. Pemilih dapat melihat informasi jadwal serta profil kandidat sebelum hari pemilihan.',
    status: 'scheduled',
    startsAt: '20 Des 2026, 08:00 WIB',
    endsAt: '20 Des 2026, 16:00 WIB',
    positionCount: 1,
  },
];

const DUMMY_ANNOUNCEMENTS = [
  {
    id: 'ann-1',
    title: 'Tahap Inisialisasi Fondasi Aplikasi E-Voting',
    date: '2 Desember 2026',
    summary:
      'Fondasi aplikasi (Next.js, TypeScript, Tailwind CSS, dan konfigurasi Supabase) telah disiapkan. Fitur pemungutan suara dan migrasi arsip menunggu persetujuan Gate 0.',
  },
  {
    id: 'ann-2',
    title: 'Prinsip Kerahasiaan Suara & Anti-Suara Ganda',
    date: '2 Desember 2026',
    summary:
      'Sistem baru memisahkan identitas/token pemilih dari tabel surat suara serta menerapkan layar konfirmasi pilihan sebelum suara dikirim secara final.',
  },
];

export default function HomePage() {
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
            Portal informasi pemilihan organisasi, profil kandidat, pengumuman resmi panitia, dan
            pemantauan hasil sesuai kebijakan visibilitas yang ditetapkan.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="#daftar-pemilihan"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <Vote className="h-4 w-4" />
              Lihat Daftar Pemilihan
            </a>
            <Link
              href="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
            >
              <Lock className="h-4 w-4" />
              Portal Panitia / Admin
            </Link>
          </div>
        </div>
      </section>

      {/* Daftar Pemilihan (Dummy Preview) */}
      <section id="daftar-pemilihan" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              Daftar Pemilihan (Pratinjau Dummy)
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Menampilkan contoh tata letak kartu pemilihan sebelum skema database aktif.
            </p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {DUMMY_ELECTIONS.map((election) => (
            <ElectionCard key={election.id} election={election} />
          ))}
        </div>
      </section>

      {/* Pengumuman Resmi (Dummy Preview) */}
      <section id="pengumuman" className="space-y-5">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Pengumuman Resmi</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {DUMMY_ANNOUNCEMENTS.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">{item.date}</p>
              <h3 className="mt-1.5 text-base font-bold text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.summary}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
