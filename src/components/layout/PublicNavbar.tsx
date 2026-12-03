import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';

export function PublicNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-default)] bg-[var(--bg-page)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-sm font-bold tracking-tight text-[var(--text-primary)]"
        >
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--mk-white)] p-1 shadow-xs transition-transform duration-200 group-hover:scale-105">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/logo-sm.webp"
              alt="Logo E-Voting"
              className="h-full w-full object-contain"
            />
          </span>
          <span className="text-base">Portal E-Voting</span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            Beranda
          </Link>
          <Link
            href="/history"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            Arsip
          </Link>
          <Link
            href="/#pengumuman"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            Pengumuman
          </Link>
          <div className="mx-1 hidden h-4 w-px bg-[var(--border-default)] sm:block" />
          <ThemeToggle />
          <Link
            href="/login"
            className="ml-1 inline-flex h-9 items-center justify-center rounded-lg bg-[var(--mk-maroon)] px-3.5 text-xs font-semibold text-[var(--mk-white)] transition-all hover:bg-[#7d1e20] active:scale-[0.98]"
          >
            Panel Panlih
          </Link>
        </nav>
      </div>
    </header>
  );
}
