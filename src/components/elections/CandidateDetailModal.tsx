'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { PublicCandidateItem } from '@/lib/queries/archives';

export function CandidateListWithModal({ candidates }: { candidates: PublicCandidateItem[] }) {
  const [selected, setSelected] = useState<PublicCandidateItem | null>(null);

  useEffect(() => {
    if (!selected) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelected(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected]);

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {candidates.map((cand) => (
          <article
            key={cand.id}
            className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--text-muted)]/40 hover:shadow-sm"
          >
            <div className="relative aspect-square w-full overflow-hidden bg-[var(--bg-surface-muted)]">
              {cand.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cand.photoUrl}
                  alt={`Foto ${cand.name}`}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-bold tabular-nums text-[var(--text-muted)]">
                  {String(cand.candidateNumber).padStart(2, '0')}
                </div>
              )}
              <span className="absolute left-3 top-3 rounded-md bg-[var(--bg-surface)]/95 px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--text-primary)] shadow-xs">
                {String(cand.candidateNumber).padStart(2, '0')}
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <h3 className="text-base font-bold leading-snug text-[var(--text-primary)]">
                {cand.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelected(cand)}
                className="mt-4 inline-flex h-9 w-full items-center justify-between rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)] active:scale-[0.98]"
              >
                <span>Visi &amp; Misi</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>
            </div>
          </article>
        ))}
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="candidate-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-default)] pb-4">
              <div className="flex items-center gap-3">
                {selected.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.photoUrl}
                    alt={selected.name}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                )}
                <div>
                  <p className="text-xs font-semibold tabular-nums text-[var(--brand-primary)]">
                    Kandidat Nomor {selected.candidateNumber}
                  </p>
                  <h3
                    id="candidate-modal-title"
                    className="mt-0.5 text-lg font-bold text-[var(--text-primary)]"
                  >
                    {selected.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-sm leading-relaxed">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Visi
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-[var(--text-primary)]">
                  {selected.vision?.trim() || 'Tidak dicantumkan.'}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Misi
                </h4>
                <p className="mt-1.5 whitespace-pre-line text-[var(--text-secondary)]">
                  {selected.mission?.trim() || 'Tidak dicantumkan.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
