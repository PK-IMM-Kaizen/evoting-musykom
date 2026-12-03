import Link from 'next/link';
import { LayoutDashboard, LogOut, PlusCircle } from 'lucide-react';
import { requireRole } from '@/lib/auth/guards';
import { logoutAction } from '@/app/(auth)/login/actions';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await requireRole(['super_admin', 'election_admin', 'auditor']);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 text-base font-bold text-[var(--text-primary)]"
            >
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--mk-white)] p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo/logo-sm.webp"
                  alt="Logo"
                  className="h-full w-full object-contain"
                />
              </span>
              <span>Panel Panlih</span>
            </Link>

            <nav className="hidden items-center gap-2 sm:flex">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              {profile.role !== 'auditor' && (
                <Link
                  href="/admin/elections/new"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                >
                  <PlusCircle className="h-4 w-4" />
                  Buat Pemilihan
                </Link>
              )}
              <Link
                href="/"
                className="inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                Portal Publik
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-[var(--text-primary)]">{profile.fullName}</p>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                {profile.role}
              </p>
            </div>
            <ThemeToggle />
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
