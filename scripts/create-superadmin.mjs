/**
 * Skrip Bootstrap Akun Superadmin (Supabase Auth + public.profiles)
 *
 * Penggunaan:
 *   node scripts/create-superadmin.mjs <email> <password> "<Nama Lengkap>" [id-lama]
 *
 * Isi <password> dengan - supaya kata sandi diketik tersembunyi dan tidak masuk riwayat terminal.
 * id-lama: ID akun di tabel profiles, untuk pemulihan backup ke project baru.
 *
 * Catatan: Tidak ada kredensial default hardcoded di dalam source code.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { readHidden } from './lib/read-hidden.mjs';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadEnvLocal();
  const [, , email, passwordArg, fullName = 'Super Admin Panlih', id] = process.argv;
  const password = passwordArg === '-' ? await readHidden('Kata sandi akun: ') : passwordArg;

  if (!email || !password || password.length < 8) {
    console.error(
      'Penggunaan: node scripts/create-superadmin.mjs <email> <password_min_8_char> "<Nama Lengkap>"'
    );
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib ada di .env.local.');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    ...(id && { id }),
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  let userId = created?.user?.id;
  if (createErr) {
    if (!createErr.message.toLowerCase().includes('already')) {
      throw createErr;
    }
    const { data: list, error: listErr } = await supabase.auth.admin.listUsers();
    if (listErr) throw listErr;
    const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!existing) throw createErr;
    userId = existing.id;
    await supabase.auth.admin.updateUserById(userId, { password, email_confirm: true });
  }

  const { error: profErr } = await supabase.from('profiles').upsert({
    id: userId,
    full_name: fullName,
    role: 'super_admin',
  });

  if (profErr) throw profErr;

  console.log(`Superadmin siap digunakan: ${email} (id=${userId}, role=super_admin)`);
}

main().catch((err) => {
  console.error('Gagal membuat superadmin:', err.message);
  process.exit(1);
});
