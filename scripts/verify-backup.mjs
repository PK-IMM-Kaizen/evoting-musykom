/**
 * Menguji pemulihan backup dan migrasi 0005 di database sementara pada Postgres LOKAL.
 * Database asal tidak disentuh. Yang dicetak hanya jumlah dan status.
 *
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres node scripts/verify-backup.mjs evoting.dump
 *
 * PG_BIN: folder pg_restore bila tidak ada di PATH.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createTestDb, TEST_URL } from '../tests/helpers/db.mjs';

const file = process.argv[2];
if (!file || !TEST_URL) {
  console.error(
    'Pemakaian: TEST_DATABASE_URL=<Postgres lokal> node scripts/verify-backup.mjs <file.dump>'
  );
  process.exit(2);
}
const bytes = readFileSync(file);
console.log(
  `Ukuran ${bytes.length} byte, SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`
);

const checkSql = readFileSync(
  new URL('../supabase/checks/before_0005.sql', import.meta.url),
  'utf8'
);
const db = await createTestDb({ upTo: '0000' });
try {
  const [{ name }] = await db.q('select current_database() as name');
  const target = new URL(TEST_URL);
  target.pathname = `/${name}`;
  const restore = (section) =>
    execFileSync(
      path.join(process.env.PG_BIN ?? '', 'pg_restore'),
      [
        '--no-owner',
        '--no-acl',
        '--role=evoting_owner',
        '--exit-on-error',
        `--section=${section}`,
        '-d',
        target.href,
        file,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
  const check = async () =>
    (await db.runAsOwner(`begin read only; ${checkSql}; commit`))[1].rows.map((r) => [
      r.pemeriksaan,
      r.hasil,
    ]);

  await db.q('drop schema public cascade');
  restore('pre-data');
  restore('data');
  // Akun Auth tidak ada di backup schema public. Tabel tiruan diisi id saja supaya relasinya utuh.
  await db.q('insert into auth.users(id) select id from public.profiles');
  restore('post-data');

  const before = await check();
  console.table(Object.fromEntries(before));
  if (before[0][1] === 'BELUM') {
    await db.migrate('0004~', '0005');
    const after = await check();
    const changed = after.slice(1).filter(([, value], i) => value !== before[i + 1][1]);
    if (after[0][1] !== 'SUDAH' || changed.length) {
      console.table(Object.fromEntries(changed));
      throw new Error('Hasil pemeriksaan berubah setelah migrasi 0005.');
    }
    console.log('Migrasi 0005 berhasil di salinan ini. Jumlah data tidak berubah.');
  }
  console.log('LULUS: backup bisa dipulihkan.');
} catch (error) {
  // Pesan Postgres bisa memuat isi baris, jadi hanya jenis errornya yang dicetak.
  console.error('GAGAL:', error.code ?? error.name, error.stderr ? 'pg_restore menolak file' : '');
  if (process.env.DEBUG) console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
