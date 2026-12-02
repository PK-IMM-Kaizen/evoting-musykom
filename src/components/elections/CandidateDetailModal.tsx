'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {candidates.map((cand) => (
          <article
            key={cand.id}
            className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-xs"
          >
            <div className="relative aspect-square w-full bg-[var(--bg-surface-muted)]">
              {cand.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cand.photoUrl}
                  alt={`Foto ${cand.name}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[var(--text-muted)]">
                  #{cand.candidateNumber}
                </div>
              )}
              <span className="absolute left-3 top-3 rounded-md bg-[var(--bg-surface)]/90 px-2 py-0.5 text-xs font-bold text-[var(--text-primary)] shadow-xs">
                No. {cand.candidateNumber}
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <h3 className="text-base font-bold text-[var(--text-primary)]">{cand.name}</h3>
              <button
                type="button"
                onClick={() => setSelected(cand)}
                className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--border-default)]"
              >
                Lihat Visi &amp; Misi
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
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-default)] pb-4">
              <div>
                <p className="text-xs font-semibold text-[var(--brand-primary)]">
                  Kandidat Nomor {selected.candidateNumber}
                </p>
                <h3
                  id="candidate-modal-title"
                  className="mt-1 text-lg font-bold text-[var(--text-primary)]"
                >
                  {selected.name}
                </h3>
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

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <h4 className="font-semibold text-[var(--text-primary)]">Visi</h4>
                <p className="mt-1 whitespace-pre-line text-[var(--text-secondary)]">
                  {selected.vision?.trim() || 'Tidak dicantumkan.'}
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-[var(--text-primary)]">Misi</h4>
                <p className="mt-1 whitespace-pre-line text-[var(--text-secondary)]">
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
