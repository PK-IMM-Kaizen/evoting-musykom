/**
 * Memeriksa server LAN dari komputer server. Hanya membaca, dan tidak mencetak secret.
 *
 *   npm run check:server
 */
import { existsSync, readFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { parseEnv } from 'node:util';

let failed = 0;
const report = (ok, name, hint = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK   ' : 'GAGAL'} ${name}${!ok && hint ? ` -> ${hint}` : ''}`);
};
const readEnv = (file) => (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {});
const env = { ...readEnv('.env.local'), ...process.env };
const caddy = { ...readEnv('deploy/.env.caddy'), ...process.env };
const get = (url, headers = {}) =>
  fetch(url, { headers, signal: AbortSignal.timeout(10_000) }).catch(() => null);
const reachable = (host, port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 2000 });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket
      .on('connect', () => done(true))
      .on('error', () => done(false))
      .on('timeout', () => done(false));
  });

const required = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'VOTE_TOKEN_PEPPER',
];
const missing = required.filter((key) => !env[key]);
report(!missing.length, 'Environment lengkap', `isi ${missing.join(', ')} di .env.local`);
report(
  env.TRUST_PROXY_IP === '1',
  'TRUST_PROXY_IP=1',
  'batas login dihitung bersama, bukan per perangkat'
);
report(
  !env.DATABASE_URL,
  'DATABASE_URL tidak disimpan di server',
  'hapus dari .env.local, aplikasi tidak memakainya'
);

report(
  (await get('http://127.0.0.1:3210/api/health'))?.ok,
  'Aplikasi menjawab di 127.0.0.1:3210',
  'npm run server start'
);

if (!missing.length) {
  const base = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '');
  console.log(
    `      Project Supabase: ${new URL(base).hostname.slice(0, 4)}... (pastikan bukan project yang salah)`
  );
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: key,
    ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }),
  };
  const schema = await get(`${base}/rest/v1/`, headers);
  report(
    schema?.ok,
    'Supabase terjangkau dan key diterima',
    'periksa internet, status project di dashboard, dan key'
  );
  if (schema?.ok) {
    const { paths = {} } = await schema.json();
    report(
      '/rpc/rate_limit_hit' in paths,
      'Migrasi 0005 terpasang',
      'lihat DEPLOYMENT_LAN.md bagian 7'
    );
    const settings = await (await get(`${base}/auth/v1/settings`, headers))?.json();
    report(
      settings?.disable_signup === true,
      'Pendaftaran publik mati',
      'matikan di dashboard Supabase, Authentication'
    );
  }
}

const lanAddresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i.family === 'IPv4' && !i.internal)
  .map((i) => i.address);
report(lanAddresses.length > 0, 'Server tersambung ke jaringan');
for (const port of [3000, 3210]) {
  const open = (await Promise.all(lanAddresses.map((host) => reachable(host, port)))).some(Boolean);
  report(
    !open,
    `Port ${port} tertutup dari jaringan`,
    'ada aplikasi yang terbuka tanpa HTTPS, matikan'
  );
}

const [host, port = '443'] = (caddy.EVOTING_HOST ?? '').split(':');
report(Boolean(host), 'EVOTING_HOST terisi', 'isi deploy/.env.caddy');
if (host) {
  const address = await lookup(host).catch(() => null);
  report(
    lanAddresses.includes(address?.address),
    'EVOTING_HOST mengarah ke server ini',
    'periksa DNS router atau IP server'
  );

  const root = path.join(
    env.XDG_DATA_HOME ?? env.APPDATA ?? '',
    'Caddy',
    'pki',
    'authorities',
    'local',
    'root.crt'
  );
  const ca = [...tls.getCACertificates('default'), ...tls.getCACertificates('system')];
  if (existsSync(root)) ca.push(readFileSync(root, 'utf8'));
  const byIp = net.isIP(host) > 0;
  const cert = await new Promise((resolve) => {
    const socket = tls.connect({
      host: byIp ? host : '127.0.0.1',
      port: Number(port),
      servername: byIp ? undefined : host,
      ca,
      checkServerIdentity: (_, peer) => tls.checkServerIdentity(host, peer),
      timeout: 5000,
    });
    socket.on('secureConnect', () => {
      resolve({ valid: true, until: new Date(socket.getPeerCertificate().valid_to) });
      socket.destroy();
    });
    // Tanpa jawaban sama sekali berarti server mati. Error lain berasal dari sertifikat.
    socket.on('error', (error) =>
      resolve(
        ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'].includes(error.code) ? null : { valid: false }
      )
    );
    socket.on('timeout', () => socket.destroy(Object.assign(new Error(), { code: 'ETIMEDOUT' })));
  });
  report(cert, 'HTTPS menjawab', 'npm run server start');
  if (cert) {
    report(
      cert.valid,
      'Sertifikat cocok dengan alamat dan CA',
      'periksa EVOTING_HOST, EVOTING_TLS, dan jam komputer'
    );
    // Sertifikat CA internal hanya berlaku 12 jam dan diperbarui Caddy sendiri.
    if (cert.valid && caddy.EVOTING_TLS) {
      const days = Math.floor((cert.until - Date.now()) / 86_400_000);
      report(days >= 14, `Sertifikat berlaku ${days} hari lagi`, 'perbarui sebelum pemilihan');
    }
  }
}

console.log(failed ? `\n${failed} pemeriksaan gagal.` : '\nSemua pemeriksaan lulus.');
process.exitCode = failed ? 1 : 0;
