/**
 * Memeriksa apakah VOTE_TOKEN_PEPPER di .env.local cocok dengan token yang sudah diterbitkan.
 * Hanya membaca. Token tidak ditampilkan saat diketik, tidak dicetak, dan tidak menjadi terpakai.
 *
 *   node scripts/check-token-pepper.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { hashVoterToken, normalizeToken } from '../src/lib/security/tokens.ts';

function readHidden(prompt) {
  process.stdout.write(prompt);
  const { stdin } = process;
  if (stdin.isTTY) stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let value = '';
    const finish = () => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      resolve(value);
    };
    stdin.on('end', finish);
    stdin.on('data', (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(130);
        if (ch === '\r' || ch === '\n') return finish();
        value = ch === '\b' || ch === '\u007f' ? value.slice(0, -1) : value + ch;
      }
    });
  });
}

try {
  process.loadEnvFile('.env.local');
} catch {
  // Variabel bisa sudah tersedia di environment.
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib ada di .env.local.');
  process.exit(2);
}

const token = await readHidden('Token yang belum dipakai (tidak ditampilkan): ');
if (normalizeToken(token).length !== 10) {
  console.error('Token harus 10 karakter.');
  process.exit(2);
}

const { data, error } = await createClient(url, key, { auth: { persistSession: false } })
  .from('voter_tokens')
  .select('is_used, is_revoked')
  .eq('token_hash', hashVoterToken(token))
  .maybeSingle();

if (error) {
  console.error('Tidak bisa memeriksa: Supabase tidak terjangkau atau menolak permintaan.');
  process.exitCode = 2;
} else if (data) {
  const status = data.is_used ? 'sudah dipakai' : data.is_revoked ? 'dicabut' : 'belum dipakai';
  console.log(`COCOK: pepper sesuai dengan token ini (status: ${status}).`);
} else {
  console.log('TIDAK COCOK: pepper berbeda, token salah ketik, atau project Supabase berbeda.');
  process.exitCode = 1;
}
