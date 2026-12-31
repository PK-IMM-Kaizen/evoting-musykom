/**
 * Membuat salinan backup terenkripsi (gpg, AES-256) di lokasi lain, lalu membacanya ulang dari sana
 * dan mencocokkannya dengan aslinya. Folder asli tidak diubah.
 *
 *   node scripts/encrypt-backup.mjs <folder backup> <folder tujuan>
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readHidden } from './lib/read-hidden.mjs';

const [source, target] = process.argv.slice(2).map((p) => path.resolve(p));
if (!source || !target || !existsSync(source) || !existsSync(target)) {
  console.error(
    'Pemakaian: node scripts/encrypt-backup.mjs <folder backup> <folder tujuan yang sudah ada>'
  );
  process.exit(2);
}
const windows = process.platform === 'win32';
const gitGpg = 'C:\\Program Files\\Git\\usr\\bin\\gpg.exe';
const gpg = windows && existsSync(gitGpg) ? gitGpg : 'gpg';
const tar = windows ? 'C:\\Windows\\System32\\tar.exe' : 'tar';
const output = path.join(target, `evoting-${path.basename(source)}.tar.gpg`);
const partial = `${output}.belum-diperiksa`;
if (existsSync(output)) {
  console.error(`Sudah ada, tidak ditimpa: ${output}`);
  process.exit(2);
}

const passphrase = await readHidden(
  'Kata sandi enkripsi, minimal 12 karakter (tidak ditampilkan): '
);
if (passphrase.length < 12) {
  console.error('Kata sandi terlalu pendek.');
  process.exit(2);
}
if ((await readHidden('Ulangi kata sandi: ')) !== passphrase) {
  console.error('Kata sandi tidak sama.');
  process.exit(2);
}

// gpg bawaan Git memakai path gaya Unix; dengan C:\ agennya gagal menyala.
const gpgPath = (p) =>
  gpg === gitGpg
    ? p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)
    : p;
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const home = mkdtempSync(path.join(tmpdir(), 'gpg-'));
// Baris pertama stdin adalah kata sandi, sisanya data, jadi kata sandi tidak muncul di daftar proses.
const runGpg = (args, data = Buffer.alloc(0)) =>
  execFileSync(
    gpg,
    [
      '--homedir',
      gpgPath(home),
      '--batch',
      '--quiet',
      '--no-symkey-cache',
      '--pinentry-mode',
      'loopback',
      '--passphrase-fd',
      '0',
      ...args,
    ],
    {
      input: Buffer.concat([Buffer.from(`${passphrase}\n`), data]),
      maxBuffer: 1024 ** 3,
      stdio: ['pipe', 'pipe', 'pipe'],
    }
  );
try {
  const plain = execFileSync(tar, ['-cf', '-', '-C', path.dirname(source), path.basename(source)], {
    maxBuffer: 1024 ** 3,
  });
  runGpg(['--symmetric', '--cipher-algo', 'AES256', '--output', gpgPath(partial)], plain);
  const restored = runGpg(['--decrypt', gpgPath(partial)]);
  if (sha256(restored) !== sha256(plain)) throw new Error('isi salinan berbeda');
  renameSync(partial, output);
  console.log(`COCOK: ${output}`);
  console.log(`SHA-256 isi ${sha256(plain)}`);
} catch (error) {
  console.error(
    'GAGAL:',
    String(error.stderr || error.message)
      .trim()
      .slice(0, 400)
  );
  process.exitCode = 1;
  rmSync(partial, { force: true });
} finally {
  try {
    execFileSync(
      gpg.replace(/gpg(\.exe)?$/, 'gpgconf$1'),
      ['--homedir', gpgPath(home), '--kill', 'all'],
      { stdio: 'ignore' }
    );
  } catch {
    // Agen gpg mungkin tidak pernah menyala.
  }
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
