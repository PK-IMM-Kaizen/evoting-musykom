'use client';

import { useActionState } from 'react';
import { Save } from 'lucide-react';
import type { ElectionStatus, ResultVisibility } from '@/types/database';
import { updateElectionScheduleAction, type ActionResult } from '../actions';

interface Props {
  electionId: string;
  status: ElectionStatus;
  resultVisibility: ResultVisibility;
  startsAtInput: string;
  endsAtInput: string;
  readOnly: boolean;
}

export function ElectionScheduleForm({
  electionId,
  status,
  resultVisibility,
  startsAtInput,
  endsAtInput,
  readOnly,
}: Props) {
  const boundAction = updateElectionScheduleAction.bind(null, electionId);
  const [state, formAction, isPending] = useActionState<ActionResult, FormData>(boundAction, {});

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-4"
    >
      <h2 className="text-lg font-bold text-[var(--text-primary)]">
        Pengaturan Jadwal &amp; Status Pemilihan
      </h2>

      {readOnly && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-700 dark:text-amber-300">
          Pemilihan berstatus arsip bersifat read-only dan tidak dapat diubah.
        </div>
      )}

      {state.error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {state.success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Status Pemilihan
          </label>
          <select
            name="status"
            defaultValue={status}
            disabled={readOnly}
            className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] disabled:opacity-60"
          >
            <option value="draft">Draf</option>
            <option value="scheduled">Terjadwal</option>
            <option value="active">Aktif (Dibuka)</option>
            <option value="closed">Selesai (Ditutup)</option>
            <option value="archived">Arsip (Read-Only)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Visibilitas Hasil
          </label>
          <select
            name="result_visibility"
            defaultValue={resultVisibility}
            disabled={readOnly}
            className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] disabled:opacity-60"
          >
            <option value="after_close">Setelah Pemilihan Selesai</option>
            <option value="live">Live Quick Count</option>
            <option value="hidden">Tertutup (tidak ditampilkan di aplikasi)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Waktu Mulai (WIB)
          </label>
          <input
            type="datetime-local"
            name="starts_at"
            defaultValue={startsAtInput}
            disabled={readOnly}
            className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] disabled:opacity-60"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Waktu Selesai (WIB)
          </label>
          <input
            type="datetime-local"
            name="ends_at"
            defaultValue={endsAtInput}
            disabled={readOnly}
            className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)] disabled:opacity-60"
          />
        </div>
      </div>

      {!readOnly && (
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {isPending ? 'Menyimpan...' : 'Simpan Jadwal & Status'}
        </button>
      )}
    </form>
  );
}
