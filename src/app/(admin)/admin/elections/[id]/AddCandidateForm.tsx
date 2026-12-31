'use client';

import { useActionState } from 'react';
import { UserPlus } from 'lucide-react';
import { MAX_PHOTO_BYTES } from '@/lib/security/photoLimits';
import { addCandidateAction, type ActionResult } from '../actions';

export function AddCandidateForm({
  electionId,
  positionId,
  nextNumber,
}: {
  electionId: string;
  positionId: string;
  nextNumber: number;
}) {
  const boundAction = addCandidateAction.bind(null, electionId, positionId);
  const [state, formAction, isPending] = useActionState<ActionResult, FormData>(boundAction, {});

  return (
    <form
      action={formAction}
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-page)] p-4 space-y-3"
    >
      <h3 className="text-sm font-bold text-[var(--text-primary)]">Tambah Kandidat</h3>

      {state.error && (
        <p className="text-xs text-red-600 dark:text-red-400">{state.error}</p>
      )}
      {state.success && (
        <p className="text-xs text-emerald-700 dark:text-emerald-300">{state.success}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
            No. Urut
          </label>
          <input
            type="number"
            name="candidate_number"
            min={1}
            defaultValue={nextNumber}
            required
            className="mt-1 h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
            Nama Kandidat
          </label>
          <input
            name="name"
            required
            placeholder="Nama lengkap kandidat"
            className="mt-1 h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
            Foto Kandidat (JPG/PNG/WEBP, maks 4 MB)
          </label>
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const tooBig = (e.target.files?.[0]?.size ?? 0) > MAX_PHOTO_BYTES;
              e.target.setCustomValidity(tooBig ? 'Ukuran foto maksimal 4 MB.' : '');
              e.target.reportValidity();
            }}
            className="mt-1 block w-full text-xs text-[var(--text-secondary)]"
          />
        </div>
        <div className="sm:col-span-3">
          <input
            name="vision"
            placeholder="Visi (opsional)"
            className="h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
          />
        </div>
        <div className="sm:col-span-3">
          <textarea
            name="mission"
            rows={2}
            placeholder="Misi (opsional)"
            className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
      >
        <UserPlus className="h-3.5 w-3.5" />
        {isPending ? 'Mengunggah...' : 'Tambah Kandidat'}
      </button>
    </form>
  );
}
