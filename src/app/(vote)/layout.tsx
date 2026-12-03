import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { FullscreenToggle } from '@/components/layout/FullscreenToggle';

export default function VoteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-default)] bg-[var(--bg-page)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-sm font-bold tracking-tight text-[var(--text-primary)]">
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--mk-white)] p-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo/logo-sm.webp"
                alt="Logo E-Voting"
                className="h-full w-full object-contain"
              />
            </span>
            <span className="text-base">Portal E-Voting</span>
          </div>

          <div className="flex items-center gap-2">
            <FullscreenToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
