import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
            <Shield className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Masuk Panel Panitia</h1>
            <p className="text-xs text-[var(--text-muted)]">Autentikasi via Supabase Auth</p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-muted)] p-4 text-sm text-[var(--text-secondary)]">
          Halaman login disiapkan sebagai fondasi rute <code className="font-mono">/login</code>.
          Integrasi form autentikasi Supabase Auth akan diaktifkan setelah migrasi skema inti dan
          konfigurasi proyek Supabase disetujui.
        </div>

        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda Publik
          </Link>
        </div>
      </div>
    </div>
  );
}
