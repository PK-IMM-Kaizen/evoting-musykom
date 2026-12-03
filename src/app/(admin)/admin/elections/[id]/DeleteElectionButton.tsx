'use client';

import { useActionState, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteElectionAction, type ActionResult } from '../actions';

export function DeleteElectionButton({
  electionId,
  title,
  disabled,
}: {
  electionId: string;
  title: string;
  disabled: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const boundAction = deleteElectionAction.bind(null, electionId);
  const [state, formAction, isPending] = useActionState<ActionResult, FormData>(boundAction, {});

  if (disabled) return null;

  return (
    <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-red-700 dark:text-red-400">Hapus Pemilihan</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Menghapus pemilihan ini dari daftar aktif dan portal publik (soft delete).
          </p>
        </div>

        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-700 transition-colors hover:bg-red-500/20 dark:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
            Hapus Pemilihan
          </button>
        ) : (
          <form action={formAction} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-red-700 dark:text-red-300">
              Yakin hapus &ldquo;{title}&rdquo;?
            </span>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {isPending ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={isPending}
              className="inline-flex h-9 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
            >
              Batal
            </button>
          </form>
        )}
      </div>

      {state.error && (
        <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{state.error}</p>
      )}
    </div>
  );
}
