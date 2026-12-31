import crypto from 'node:crypto';

const MIN_PEPPER_LENGTH = 16;

// Nilai yang tertulis di repo publik (.env.example dan fallback lama): tidak boleh dipakai sebagai pepper.
const PUBLIC_PEPPER_VALUES = new Set([
  'replace-with-cryptographically-random-32-char-secret',
  'fallback-dev-pepper-change-in-prod',
]);

// Karakter alfanumerik tanpa karakter ambigu (0/O, 1/I/L)
const TOKEN_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Menghasilkan token acak kriptografis (10 karakter, dikelompokkan 5-5 agar mudah dibaca di bilik suara).
 */
export function generateReadableToken(length = 10): string {
  // randomInt menolak sampel di luar rentang, jadi tidak ada bias modulo (256 % 31 != 0).
  let raw = '';
  for (let i = 0; i < length; i++) {
    raw += TOKEN_ALPHABET[crypto.randomInt(TOKEN_ALPHABET.length)];
  }
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/**
 * Normalisasi token input (hapus spasi/tanda hubung, uppercase).
 */
export function normalizeToken(rawToken: string): string {
  return rawToken.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

/**
 * Menghasilkan hash SHA-256 dengan server pepper agar token mentah tidak pernah disimpan di database.
 */
export function hashVoterToken(rawToken: string): string {
  if (typeof window !== 'undefined') {
    throw new Error('hashVoterToken() hanya boleh dipanggil di sisi server.');
  }

  const normalized = normalizeToken(rawToken);

  return crypto
    .createHmac('sha256', getVoteTokenPepper())
    .update(normalized)
    .digest('hex');
}

/**
 * Mengembalikan VOTE_TOKEN_PEPPER yang valid, atau melempar error (fail-closed) di semua mode.
 * Pesan error tidak memuat nilai pepper.
 */
export function getVoteTokenPepper(): string {
  const pepper = process.env.VOTE_TOKEN_PEPPER ?? '';
  if (pepper.length < MIN_PEPPER_LENGTH) {
    throw new Error(
      `VOTE_TOKEN_PEPPER wajib diisi di .env.local (minimal ${MIN_PEPPER_LENGTH} karakter). ` +
        'Buat nilai acak: node -e "console.log(require(\'node:crypto\').randomBytes(32).toString(\'hex\'))". ' +
        'Jangan mengganti pepper yang sudah dipakai: token yang sudah diterbitkan menjadi tidak valid.'
    );
  }
  if (PUBLIC_PEPPER_VALUES.has(pepper)) {
    throw new Error('VOTE_TOKEN_PEPPER masih memakai nilai contoh publik. Ganti dengan nilai acak rahasia.');
  }
  return pepper;
}
