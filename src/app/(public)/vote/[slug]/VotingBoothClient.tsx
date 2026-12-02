'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Check, CheckCircle2, KeyRound, Send, ShieldCheck } from 'lucide-react';
import type { PublicElectionDetail } from '@/lib/queries/archives';
import { submitVoteAction, verifyVoterTokenAction } from './actions';

type Step = 'verify' | 'ballot' | 'confirm' | 'success';

export function VotingBoothClient({ election }: { election: PublicElectionDetail }) {
  const [step, setStep] = useState<Step>('verify');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selectedByPos, setSelectedByPos] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await verifyVoterTokenAction(election.id, token);
      if (!res.valid) {
        setError(res.error || 'Token tidak valid.');
        return;
      }
      setStep('ballot');
    });
  }

  function toggleCandidate(posId: string, candId: string, maxChoices: number) {
    setError(null);
    setSelectedByPos((prev) => {
      const current = prev[posId] ?? [];
      if (current.includes(candId)) {
        return { ...prev, [posId]: current.filter((id) => id !== candId) };
      }
      if (current.length >= maxChoices) {
        if (maxChoices === 1) {
          return { ...prev, [posId]: [candId] };
        }
        setError(`Maksimal ${maxChoices} kandidat dapat dipilih untuk jabatan ini.`);
        return prev;
      }
      return { ...prev, [posId]: [...current, candId] };
    });
  }

  function handleGoConfirm() {
    for (const pos of election.positions) {
      const chosen = selectedByPos[pos.id] ?? [];
      if (chosen.length < pos.minChoices || chosen.length > pos.maxChoices) {
        setError(
          `Jabatan "${pos.title}" membutuhkan ${
            pos.minChoices === pos.maxChoices
              ? `tepat ${pos.maxChoices}`
              : `${pos.minChoices}–${pos.maxChoices}`
          } pilihan.`
        );
        return;
      }
    }
    setError(null);
    setStep('confirm');
  }

  function handleSubmitFinal() {
    setError(null);
    startTransition(async () => {
      const payload = election.positions.map((pos) => ({
        position_id: pos.id,
        candidate_ids: selectedByPos[pos.id] ?? [],
      }));
      const res = await submitVoteAction(election.id, token, payload);
      if (!res.success) {
        setError(res.error || 'Gagal menyimpan suara.');
        return;
      }
      setStep('success');
    });
  }

  if (step === 'verify') {
    return (
      <form
        onSubmit={handleVerify}
        className="mx-auto max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Verifikasi Token</h2>
            <p className="text-xs text-[var(--text-muted)]">Masukkan token acak sekali pakai Anda</p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Kode Token
          </label>
          <input
            value={token}
            onChange={(e) => setToken(e.target.value.toUpperCase())}
            placeholder="XXXXX-XXXXX"
            required
            className="mt-1.5 h-12 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-4 text-center font-mono text-lg font-bold tracking-widest text-[var(--text-primary)] uppercase"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          {isPending ? 'Memeriksa Token...' : 'Masuk ke Bilik Suara'}
        </button>
      </form>
    );
  }

  if (step === 'ballot') {
    return (
      <div className="space-y-8">
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {election.positions.map((pos) => {
          const chosen = selectedByPos[pos.id] ?? [];
          return (
            <section key={pos.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
                <h2 className="text-xl font-bold text-[var(--text-primary)]">{pos.title}</h2>
                <span className="rounded-full bg-[var(--brand-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
                  Terpilih: {chosen.length} / {pos.maxChoices} (Min {pos.minChoices})
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {pos.candidates.map((cand) => {
                  const isSelected = chosen.includes(cand.id);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => toggleCandidate(pos.id, cand.id, pos.maxChoices)}
                      className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/40 bg-[var(--brand-accent-soft)]/20'
                          : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)]/50'
                      }`}
                    >
                      <div className="relative aspect-square w-full bg-[var(--bg-surface-muted)]">
                        {cand.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cand.photoUrl}
                            alt={cand.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[var(--text-muted)]">
                            #{cand.candidateNumber}
                          </div>
                        )}
                        <span className="absolute left-3 top-3 rounded-md bg-[var(--bg-surface)]/90 px-2 py-0.5 text-xs font-bold">
                          No. {cand.candidateNumber}
                        </span>
                        {isSelected && (
                          <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
                            <Check className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="font-bold text-[var(--text-primary)]">{cand.name}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        <div className="flex justify-end border-t border-[var(--border-default)] pt-6">
          <button
            type="button"
            onClick={handleGoConfirm}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)]"
          >
            Tinjau &amp; Konfirmasi Pilihan
          </button>
        </div>
      </div>
    );
  }

  if (step === 'confirm') {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-6">
        <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
          <ShieldCheck className="h-6 w-6 text-[var(--brand-primary)]" />
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Konfirmasi Pilihan Suara
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Periksa kembali pilihan Anda. Setelah dikirim, suara bersifat final dan token hangus.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <div className="space-y-4">
          {election.positions.map((pos) => {
            const chosenIds = selectedByPos[pos.id] ?? [];
            const chosenCands = pos.candidates.filter((c) => chosenIds.includes(c.id));
            return (
              <div
                key={pos.id}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-page)] p-4"
              >
                <p className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                  {pos.title}
                </p>
                <ul className="mt-2 space-y-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  {chosenCands.map((c) => (
                    <li key={c.id}>
                      No. {c.candidateNumber} — {c.name}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => setStep('ballot')}
            disabled={isPending}
            className="inline-flex h-11 items-center rounded-lg border border-[var(--border-default)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            Ubah Pilihan
          </button>
          <button
            type="button"
            onClick={handleSubmitFinal}
            disabled={isPending}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {isPending ? 'Mengirim Suara...' : 'Kirim Suara Final'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
      <h2 className="text-xl font-bold text-[var(--text-primary)]">Suara Berhasil Disimpan</h2>
      <p className="text-sm text-[var(--text-secondary)]">
        Terima kasih telah berpartisipasi. Pilihan Anda telah masuk ke kotak suara secara anonim
        tanpa terhubung dengan token Anda.
      </p>
      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)]"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </div>
  );
}
