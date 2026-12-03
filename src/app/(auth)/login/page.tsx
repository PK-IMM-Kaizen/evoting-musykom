import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { LoginForm } from './LoginForm';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const initialError =
    params.error === 'unauthorized'
      ? 'Akses ditolak. Silakan masuk menggunakan akun Panlih atau Superadmin.'
      : undefined;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-xs">
        <div className="h-1.5 w-full bg-gradient-to-r from-[var(--mk-maroon)] via-[var(--mk-orange)] to-[var(--mk-yellow)]" />
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--mk-white)] p-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo/logo-sm.webp"
                alt="Logo E-Voting"
                className="h-full w-full object-contain"
              />
            </span>
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                Masuk Panel Panlih / Superadmin
              </h1>
              <p className="text-xs text-[var(--text-muted)]">Autentikasi aman via Supabase Auth</p>
            </div>
          </div>

          <LoginForm initialError={initialError} />

          <div className="mt-6 border-t border-[var(--border-default)] pt-4">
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
    </div>
  );
}
