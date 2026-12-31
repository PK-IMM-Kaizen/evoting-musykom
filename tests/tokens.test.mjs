import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { generateReadableToken, getVoteTokenPepper, hashVoterToken } from '../src/lib/security/tokens.ts';

// Pepper dummy khusus tes, bukan pepper sungguhan.
const PEPPER = 'tes-pepper-dummy-0123456789abcdef';

function withPepper(value, fn) {
  const prev = process.env.VOTE_TOKEN_PEPPER;
  if (value === undefined) delete process.env.VOTE_TOKEN_PEPPER;
  else process.env.VOTE_TOKEN_PEPPER = value;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.VOTE_TOKEN_PEPPER;
    else process.env.VOTE_TOKEN_PEPPER = prev;
  }
}

// Salinan perilaku hashVoterToken sebelum perubahan (fecb4ac) untuk pepper yang terisi.
function legacyHash(rawToken, pepper) {
  const normalized = rawToken.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return crypto.createHmac('sha256', pepper).update(normalized).digest('hex');
}

test('pepper valid: hash sama dengan implementasi lama', () => {
  withPepper(PEPPER, () => {
    for (let i = 0; i < 50; i++) {
      const raw = generateReadableToken(10);
      assert.equal(hashVoterToken(raw), legacyHash(raw, PEPPER));
    }
  });
});

test('pepper valid: vektor tetap (format hex 64, normalisasi tidak berubah)', () => {
  withPepper(PEPPER, () => {
    const expected = legacyHash('ABCDE-23456', PEPPER);
    assert.match(expected, /^[0-9a-f]{64}$/);
    assert.equal(hashVoterToken('ABCDE-23456'), expected);
    assert.equal(hashVoterToken(' abcde 23456 '), expected);
  });
});

test('token lama tetap terverifikasi dengan pepper yang sama', () => {
  const raw = 'K7M2P-Q9RST';
  const stored = legacyHash(raw, PEPPER); // token_hash yang disimpan versi lama
  withPepper(PEPPER, () => assert.equal(hashVoterToken(raw), stored));
  withPepper(PEPPER + 'x', () => assert.notEqual(hashVoterToken(raw), stored));
});

test('pepper kosong atau tidak ada ditolak', () => {
  for (const v of [undefined, '']) {
    withPepper(v, () => {
      assert.throws(() => getVoteTokenPepper(), /VOTE_TOKEN_PEPPER wajib diisi/);
      assert.throws(() => hashVoterToken('ABCDE-23456'), /VOTE_TOKEN_PEPPER wajib diisi/);
    });
  }
});

test('pepper terlalu pendek ditolak', () => {
  withPepper('a'.repeat(15), () => assert.throws(() => getVoteTokenPepper(), /minimal 16/));
  withPepper('a'.repeat(16), () => assert.equal(getVoteTokenPepper().length, 16));
});

test('placeholder .env.example ditolak', () => {
  const line = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('VOTE_TOKEN_PEPPER='));
  const placeholder = line.slice('VOTE_TOKEN_PEPPER='.length).trim();
  withPepper(placeholder, () => assert.throws(() => getVoteTokenPepper(), /nilai contoh publik/));
});

test('fallback konstan lama tidak dipakai dan ditolak', () => {
  const legacyFallback = 'fallback-dev-pepper-change-in-prod';
  withPepper(legacyFallback, () => assert.throws(() => hashVoterToken('ABCDE-23456'), /nilai contoh publik/));
  const src = readFileSync(new URL('../src/lib/security/tokens.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /VOTE_TOKEN_PEPPER\s*\|\|/);
});

test('pesan error tidak memuat nilai pepper', () => {
  const secretish = 'short-secret';
  withPepper(secretish, () => {
    assert.throws(() => getVoteTokenPepper(), (err) => !String(err.message).includes(secretish));
  });
});
