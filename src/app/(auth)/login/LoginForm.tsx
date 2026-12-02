'use client';

import { useActionState } from 'react';
import { Lock } from 'lucide-react';
import { loginAction, type LoginState } from './actions';

const INITIAL_STATE: LoginState = {};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, {
    error: initialError,
  });

  const errorMessage = state.error ?? INITIAL_STATE.error;

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400"
        >
          {errorMessage}
        </div>
      )}

      <div>
        <label
          htmlFor="email"
          className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
        >
          Email Panlih / Superadmin
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="superadmin@organisasi.org"
          className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]"
        >
          Kata Sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
      >
        <Lock className="h-4 w-4" />
        {isPending ? 'Memverifikasi...' : 'Masuk ke Panel Panlih'}
      </button>
    </form>
  );
}
