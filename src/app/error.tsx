'use client';

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-20 text-center">
      <h1 className="text-xl font-extrabold text-[var(--text-primary)]">Layanan sedang terganggu</h1>
      <p role="alert" className="text-sm text-[var(--text-secondary)]">
        Server belum bisa mengambil data. Token yang belum dipakai tetap berlaku. Muat ulang halaman
        beberapa saat lagi, atau hubungi panitia.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex h-11 items-center rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-primary-fg)]"
      >
        Muat Ulang
      </button>
    </main>
  );
}
