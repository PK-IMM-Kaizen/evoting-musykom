export interface DbError {
  code?: string;
  message: string;
}

const CONSTRAINT_MESSAGES: Record<string, string> = {
  elections_slug_key:
    'Slug URL sudah dipakai pemilihan lain (termasuk yang sudah dihapus). Isi slug lain.',
  uq_candidates_position_number_active: 'Nomor urut sudah dipakai kandidat lain di jabatan ini.',
  chk_elections_dates: 'Waktu selesai harus lebih akhir daripada waktu mulai.',
};

/**
 * Pesan yang aman ditampilkan. P0001 = RAISE EXCEPTION dari fungsi/trigger kita sendiri, teksnya
 * memang untuk pengguna. Selain itu detail database hanya dicatat di log server, tanpa isi baris.
 */
export function publicDbError(context: string, error: DbError | null, fallback: string): string {
  if (!error) return fallback;
  if (error.code === 'P0001') return error.message;
  const constraint = Object.keys(CONSTRAINT_MESSAGES).find((name) => error.message.includes(name));
  if (constraint) return CONSTRAINT_MESSAGES[constraint]!;
  logServerError(context, error);
  return fallback;
}

/** Hanya konteks dan kode: pesan error bisa memuat nilai masukan (token, email, pilihan). */
export function logServerError(context: string, error: unknown): void {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  console.error(`[evoting] ${context} gagal (kode: ${String(code || name || 'tidak diketahui')})`);
}
