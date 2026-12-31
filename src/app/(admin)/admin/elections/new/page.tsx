'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { ArrowLeft, CalendarPlus } from 'lucide-react';
import { createElectionAction, type ActionResult } from '../actions';

const INITIAL_STATE: ActionResult = {};

export default function NewElectionPage() {
  const [state, formAction, isPending] = useActionState(createElectionAction, INITIAL_STATE);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </Link>
      </div>

      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Buat Pemilihan Baru</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Atur judul, jadwal waktu mulai &amp; selesai (WIB), dan aturan jabatan awal.
        </p>

        <form action={formAction} className="mt-6 space-y-5">
          {state.error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
              {state.error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Judul Pemilihan
              </label>
              <input
                name="title"
                required
                placeholder="Contoh: Pemilihan Formatur Periode 2026-2027"
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Slug URL (Opsional)
              </label>
              <input
                name="slug"
                placeholder="otomatis-dari-judul"
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Status Awal
              </label>
              <select
                name="status"
                defaultValue="scheduled"
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              >
                <option value="draft">Draf (Draft)</option>
                <option value="scheduled">Terjadwal (Scheduled)</option>
                <option value="active">Langsung Aktif (Active)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Waktu Mulai (WIB)
              </label>
              <input
                type="datetime-local"
                name="starts_at"
                required
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Waktu Selesai (WIB)
              </label>
              <input
                type="datetime-local"
                name="ends_at"
                required
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Visibilitas Hasil
              </label>
              <select
                name="result_visibility"
                defaultValue="after_close"
                className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              >
                <option value="after_close">Terbuka Setelah Pemilihan Selesai</option>
                <option value="live">Live Quick Count (Real-time Publik)</option>
                <option value="hidden">Tertutup (tidak ditampilkan di aplikasi)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                Deskripsi
              </label>
              <textarea
                name="description"
                rows={3}
                placeholder="Keterangan singkat acara pemilihan..."
                className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] p-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="border-t border-[var(--border-default)] pt-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Jabatan Pertama</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                  Nama Jabatan
                </label>
                <input
                  name="position_title"
                  required
                  defaultValue="Formatur"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                  Minimal Pilihan
                </label>
                <input
                  type="number"
                  name="min_choices"
                  min={1}
                  defaultValue={1}
                  required
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
                  Maksimal Pilihan
                </label>
                <input
                  type="number"
                  name="max_choices"
                  min={1}
                  defaultValue={1}
                  required
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <CalendarPlus className="h-4 w-4" />
              {isPending ? 'Menyimpan...' : 'Simpan & Lanjut Kelola Kandidat/Token'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
