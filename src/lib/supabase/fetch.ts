const TIMEOUT_MS = 10_000;

/**
 * Tanpa batas waktu, internet server yang putus membuat layar "Mengirim Suara..." menggantung
 * beberapa menit. Setelah batas ini hasilnya tidak pasti, bukan gagal: lihat submitVoteAction.
 */
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
};
