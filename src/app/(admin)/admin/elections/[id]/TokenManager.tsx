'use client';

import { useActionState } from 'react';
import { Printer, Ticket } from 'lucide-react';
import { generateTokensAction, type GenerateTokensState } from '../actions';

export function TokenManager({
  electionId,
  readOnly,
}: {
  electionId: string;
  readOnly: boolean;
}) {
  const boundAction = generateTokensAction.bind(null, electionId);
  const [state, formAction, isPending] = useActionState<GenerateTokensState, FormData>(
    boundAction,
    {}
  );

  if (readOnly) return null;

  return (
    <div className="space-y-4">
      <form action={formAction} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Jumlah Token Acak Sekali Pakai (1–500)
          </label>
          <input
            type="number"
            name="count"
            min={1}
            max={500}
            defaultValue={25}
            required
            className="mt-1.5 h-10 w-44 rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          <Ticket className="h-4 w-4" />
          {isPending ? 'Membuat Token...' : 'Generate Batch Token'}
        </button>
      </form>

      {state.error && (
        <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
      )}

      {state.generatedTokens && state.generatedTokens.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {state.generatedTokens.length} Token Baru Berhasil Dibuat
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Simpan atau cetak token ini sekarang. Database hanya menyimpan hash SHA-256 sehingga
                kode mentah tidak ditampilkan ulang setelah halaman ditutup.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Kupon
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-4">
            {state.generatedTokens.map((tok) => (
              <div
                key={tok}
                className="rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-center font-mono text-sm font-bold tracking-wider text-[var(--text-primary)]"
              >
                {tok}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
