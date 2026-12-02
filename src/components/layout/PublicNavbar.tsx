import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export function PublicNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[var(--text-primary)]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span>Portal E-Voting</span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            Beranda
          </Link>
          <Link
            href="/history"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            Riwayat
          </Link>
          <Link
            href="#pengumuman"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            Pengumuman
          </Link>
          <ThemeToggle />
          <Link
            href="/login"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            Masuk Panitia
          </Link>
        </nav>
      </div>
    </header>
  );
}
