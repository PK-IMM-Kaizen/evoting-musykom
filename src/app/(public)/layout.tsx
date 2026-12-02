import { PublicNavbar } from '@/components/layout/PublicNavbar';

export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6">
          <p>Portal E-Voting Digital — Fondasi Tahap 1</p>
          <p>Privasi Suara Terjamin • Arsitektur Next.js &amp; Supabase</p>
        </div>
      </footer>
    </div>
  );
}
