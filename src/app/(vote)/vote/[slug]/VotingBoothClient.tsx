'use client';

import { useState, useTransition } from 'react';
import { Check, CheckCircle2, KeyRound, Send, ShieldCheck } from 'lucide-react';
import type { PublicElectionDetail } from '@/lib/queries/archives';
import { submitVoteAction, verifyVoterTokenAction, type SubmitVoteResult } from './actions';

type Step = 'verify' | 'ballot' | 'confirm';

const STEPS: { key: Step; label: string }[] = [
  { key: 'verify', label: '1. Verifikasi Token' },
  { key: 'ballot', label: '2. Pilih Kandidat' },
  { key: 'confirm', label: '3. Konfirmasi Pilihan' },
];

export function VotingBoothClient({ election }: { election: PublicElectionDetail }) {
  const [step, setStep] = useState<Step>('verify');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lastVoteSuccess, setLastVoteSuccess] = useState(false);
  const [selectedByPos, setSelectedByPos] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();
  // true bila pengiriman terakhir terputus: suara mungkin sudah tersimpan walaupun jawaban tidak diterima.
  const [submitUncertain, setSubmitUncertain] = useState(false);

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLastVoteSuccess(false);
    startTransition(async () => {
      let res;
      try {
        res = await verifyVoterTokenAction(election.id, token);
      } catch {
        setError('Koneksi ke server terputus. Periksa jaringan, lalu coba lagi.');
        return;
      }
      if (!res.valid) {
        setError(res.error || 'Token tidak valid.');
        return;
      }
      setSubmitUncertain(false);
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
      let res: SubmitVoteResult;
      try {
        res = await submitVoteAction(election.id, token, payload);
      } catch {
        res = { success: false, uncertain: true };
      }
      if (res.uncertain) {
        setSubmitUncertain(true);
        setError(
          'Koneksi terputus sebelum jawaban server diterima. Tekan Kirim Suara Final sekali lagi. Suara tidak akan tercatat dua kali. Bila tetap gagal, hubungi panitia.'
        );
        return;
      }
      if (!res.success) {
        setError(
          submitUncertain && res.tokenUsed
            ? 'Token ini sudah terpakai. Pengiriman Anda sebelumnya kemungkinan besar sudah tersimpan. Hubungi panitia untuk memastikan status token.'
            : res.error || 'Gagal menyimpan suara.'
        );
        return;
      }
      // Langsung reset ke tahap awal (masukkan token) untuk pemilih berikutnya
      setToken('');
      setSelectedByPos({});
      setError(null);
      setLastVoteSuccess(true);
      setStep('verify');
    });
  }

  const currentIdx = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="space-y-8">
      <nav aria-label="Tahapan pemungutan suara" className="mx-auto max-w-xl">
        <ol className="grid grid-cols-3 gap-2">
          {STEPS.map((s, idx) => {
            const isActive = idx === currentIdx;
            const isDone = idx < currentIdx;
            return (
              <li
                key={s.key}
                className={`border-t-2 pt-2 text-center text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                    : isDone
                      ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                      : 'border-[var(--border-default)] text-[var(--text-muted)]'
                }`}
              >
                {s.label}
              </li>
            );
          })}
        </ol>
      </nav>

      {step === 'verify' && (
        <form
          onSubmit={handleVerify}
          className="mx-auto max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          {lastVoteSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Suara berhasil disimpan secara anonim! Bilik suara siap untuk pemilih berikutnya.
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Verifikasi Token</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Masukkan token acak sekali pakai Anda
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              Kode Token
            </label>
            <input
              value={token}
              onChange={(e) => {
                setToken(e.target.value.toUpperCase());
                if (lastVoteSuccess) setLastVoteSuccess(false);
              }}
              placeholder="XXXXX-XXXXX"
              required
              autoFocus
              className="mt-1.5 h-12 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-4 text-center font-mono text-lg font-bold tracking-widest text-[var(--text-primary)] uppercase outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] transition-all hover:bg-[var(--brand-primary-hover)] active:scale-[0.98] disabled:opacity-60"
          >
            {isPending ? 'Memeriksa Token...' : 'Masuk ke Bilik Suara'}
          </button>
        </form>
      )}

      {step === 'ballot' && (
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
                  <span className="rounded-md bg-[var(--brand-accent-soft)] px-3 py-1 text-xs font-semibold tabular-nums text-[var(--brand-accent-text)]">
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
                        className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all duration-200 active:scale-[0.99] ${
                          isSelected
                            ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/40 bg-[var(--brand-accent-soft)]/20'
                            : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:-translate-y-0.5 hover:border-[var(--text-muted)]/40'
                        }`}
                      >
                        <div className="relative aspect-square w-full overflow-hidden bg-[var(--bg-surface-muted)]">
                          {cand.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cand.photoUrl}
                              alt={cand.name}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-2xl font-bold tabular-nums text-[var(--text-muted)]">
                              {String(cand.candidateNumber).padStart(2, '0')}
                            </div>
                          )}
                          <span className="absolute left-3 top-3 rounded-md bg-[var(--bg-surface)]/95 px-2 py-0.5 text-xs font-bold tabular-nums">
                            {String(cand.candidateNumber).padStart(2, '0')}
                          </span>
                          {isSelected && (
                            <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] shadow-sm">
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
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] transition-all hover:bg-[var(--brand-primary-hover)] active:scale-[0.98]"
            >
              Tinjau &amp; Konfirmasi Pilihan
            </button>
          </div>
        </div>
      )}

      {step === 'confirm' && (
        <div className="mx-auto max-w-2xl rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-6">
          <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
            <ShieldCheck className="h-6 w-6 text-[var(--brand-primary)]" />
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Konfirmasi Pilihan Suara
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Periksa kembali pilihan Anda. Setelah dikirim, suara bersifat final dan token
                hangus.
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
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {pos.title}
                  </p>
                  <ul className="mt-2.5 space-y-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    {chosenCands.map((c) => (
                      <li key={c.id} className="tabular-nums">
                        {String(c.candidateNumber).padStart(2, '0')} — {c.name}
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
              className="inline-flex h-11 items-center rounded-lg border border-[var(--border-default)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
            >
              Ubah Pilihan
            </button>
            <button
              type="button"
              onClick={handleSubmitFinal}
              disabled={isPending}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] transition-all hover:bg-[var(--brand-primary-hover)] active:scale-[0.98] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {isPending ? 'Mengirim Suara...' : 'Kirim Suara Final'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
