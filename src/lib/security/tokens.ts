import crypto from 'node:crypto';
import { getServerEnv } from '@/lib/env';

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
  const { VOTE_TOKEN_PEPPER } = getServerEnv();
  const pepper = VOTE_TOKEN_PEPPER || 'fallback-dev-pepper-change-in-prod';

  return crypto
    .createHmac('sha256', pepper)
    .update(normalized)
    .digest('hex');
}
