# Deployment LAN E-Voting

Aplikasi berjalan di satu komputer server milik organisasi dan hanya dibuka dari jaringan lokal. Database tetap di Supabase (cloud). Jangan membuat port forwarding, tunnel, atau deployment publik.

```text
Perangkat bilik / panitia ──HTTPS 443──> Caddy ──127.0.0.1:3210──> Next.js ──HTTPS, internet──> Supabase
```

- Aplikasi hanya mendengar di `127.0.0.1`, jadi tidak bisa dibuka lewat HTTP dari perangkat lain.
- Perangkat bilik tidak membutuhkan internet. Foto kandidat diambil lewat server.
- **Server wajib punya internet.** Bila internet putus, login dan pengiriman suara berhenti. Lihat [§11](#11-internet-atau-supabase-terputus).

## 1. Persiapan server

1. Gunakan komputer atau laptop milik organisasi: Windows terbaru, disk terenkripsi (BitLocker), kunci layar, dan satu akun pengguna yang dipegang maintainer. Laptop pribadi hanya untuk sementara ([HANDOVER.md](HANDOVER.md)).
2. Pasang Node.js 24 dan [Caddy](https://caddyserver.com/download). Cocokkan checksum unduhan Caddy dengan halaman rilisnya, lalu simpan sebagai `deploy\caddy.exe`.
3. Untuk laptop: sambungkan pengisi daya, dan atur supaya tetap menyala saat layar ditutup. Matikan mode tidur dan jadwal restart Windows Update selama pemilihan. Siapkan UPS atau baterai, serta internet cadangan.
4. Pastikan jam komputer tersinkron. Sertifikat HTTPS gagal bila jam meleset.
5. Beri alamat IP tetap lewat DHCP reservation di router.

## 2. Nama alamat

Contoh di panduan ini memakai `evoting.internal`. Tambahkan nama itu di DNS lokal router dan arahkan ke IP server. Bila router tidak mendukungnya, isi file `hosts` di setiap perangkat bilik. HP umumnya tidak bisa memakai cara `hosts`.

Bila DNS router tidak tersedia, alamat IP tetap server juga bisa dipakai sebagai `EVOTING_HOST` dengan opsi sertifikat A. `localhost` hanya berlaku di server sendiri. Tautan dan QR memakai alamat yang sedang dibuka, jadi buka panel lewat alamat LAN saat menyalinnya, bukan lewat `localhost`.

Alamat ini masuk ke QR, jadi tentukan sebelum mencetak.

## 3. Sertifikat HTTPS

| | A. CA internal Caddy | B. Sertifikat publik untuk domain organisasi |
|---|---|---|
| Cocok untuk | perangkat bilik milik organisasi | HP pribadi pemilih |
| Pemasangan | root CA dipasang di setiap perangkat | tidak ada pemasangan di perangkat |
| Kebutuhan | konfigurasi bawaan repository | domain dan validasi DNS; server tetap tidak dibuka ke internet |
| Bila server diganti | root CA baru dipasang ulang di setiap perangkat | pindahkan file sertifikat, perangkat tidak berubah |
| Status | sudah diuji di satu komputer | pemuatan file sertifikat sudah diuji; domain publik dan HP belum |

**Jangan meminta pemilih memasang root CA di HP pribadi atau mengabaikan peringatan sertifikat.** Untuk HP pribadi, gunakan opsi B.

Opsi A, setelah Caddy pertama kali dijalankan:

1. Ambil `%AppData%\Caddy\pki\authorities\local\root.crt`. File ini boleh disalin ke perangkat bilik.
2. **Jangan pernah menyalin `root.key`** dari folder yang sama. Pemegangnya bisa memalsukan situs apa pun di perangkat yang memercayai CA ini.
3. Di Windows, pasang di setiap perangkat bilik (PowerShell sebagai Administrator):
   ```powershell
   Import-Certificate -FilePath .\root.crt -CertStoreLocation Cert:\LocalMachine\Root
   ```
4. Setelah pemilihan selesai, hapus CA itu dari perangkat yang dipinjam.

Opsi B:

1. Siapkan subdomain milik organisasi, misalnya `evoting.<domain>`, yang mengarah ke IP LAN server. Sebagian router menolak nama publik yang mengarah ke IP lokal. Bila begitu, isi nama itu di DNS router.
2. Terbitkan sertifikat dengan klien ACME lewat validasi **DNS-01**. Cara ini tidak membutuhkan server terbuka ke internet.
3. Isi `deploy/.env.caddy`, dengan path tanpa spasi:
   ```text
   EVOTING_HOST=evoting.<domain>
   EVOTING_TLS="C:/evoting-tls/fullchain.pem C:/evoting-tls/privkey.pem"
   ```
4. Batasi izin baca `privkey.pem` untuk akun server. Jangan menyalinnya ke perangkat lain atau ke Git.
5. Perbarui sertifikat sebelum habis, lalu jalankan `npm run server restart`. `npm run check:server` menampilkan sisa harinya.

## 4. Konfigurasi

`.env.local` di server (tidak masuk Git):

| Variabel | Isi |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | dari project Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | rahasia, hanya di server |
| `VOTE_TOKEN_PEPPER` | rahasia, sama dengan saat token dibuat |
| `TRUST_PROXY_IP` | `1`, supaya batas percobaan login dihitung per perangkat |

Isi `TRUST_PROXY_IP=1` hanya bila aplikasi dijalankan di belakang `deploy/Caddyfile`. Tanpa itu, alamat IP bisa dipalsukan.

`deploy/.env.caddy` (tidak masuk Git):

```text
EVOTING_HOST=evoting.internal
PANEL_IPS=192.168.10.10 192.168.10.11
```

`PANEL_IPS` berisi IP komputer panitia. Ini hanya lapisan tambahan: IP bisa ditiru, dan role tetap diperiksa aplikasi. Bila panel dibuka di server sendiri, tambahkan IP server dan `127.0.0.1`.

Batasi izin baca `.env.local` untuk akun yang menjalankan aplikasi. `DATABASE_URL` tidak dipakai aplikasi, jadi jangan menyimpannya di server.

### Lembar konfigurasi server

Isi dari atas ke bawah. Jangan melanjutkan ke firewall sebelum IP server tetap.

| Urutan | Yang ditentukan | Nilai | Pelaksana | Bukti |
|---|---|---|---|---|
| 1 | IP server | DHCP reservation dari router | admin jaringan | IP sama setelah Wi-Fi disambung ulang |
| 2 | Nama alamat | `evoting.internal` di DNS router, atau IP server | admin jaringan | `nslookup evoting.internal` di perangkat bilik menampilkan IP server |
| 3 | `EVOTING_HOST` | sama persis dengan urutan 2, tanpa `https://` | maintainer | `check:server`: `EVOTING_HOST mengarah ke server ini` |
| 4 | `PANEL_IPS` | IP komputer panitia, juga DHCP reservation | maintainer | `/login` ditolak dari perangkat bilik |
| 5 | `TRUST_PROXY_IP` | `1` di `.env.local` | maintainer | `check:server`: `TRUST_PROXY_IP=1` |
| 6 | Caddy | `deploy\caddy.exe`, checksum cocok | maintainer | `npm run server start` berhasil |
| 7 | Firewall 80 dan 443 | [§5](#5-firewall-dan-wi-fi) | Administrator Windows | perangkat bilik bisa membuka alamat HTTPS |
| 8 | Sertifikat di perangkat bilik | `root.crt`, [§3](#3-sertifikat-https) | Administrator perangkat | halaman terbuka tanpa peringatan |
| 9 | Mulai otomatis | [§8](#8-menyalakan-dan-mematikan) | Administrator Windows | server menyala setelah reboot dan masuk ke Windows |

Uji dari satu perangkat bilik Windows, setelah semua terisi:

```powershell
$server = "evoting.internal"
Test-NetConnection $server -Port 443    # TcpTestSucceeded harus True
Test-NetConnection $server -Port 3210   # harus False
Test-NetConnection $server -Port 3000   # harus False
curl.exe -s --ssl-revoke-best-effort -o NUL -w "%{http_code}" "https://$server/"        # 200
curl.exe -s --ssl-revoke-best-effort -o NUL -w "%{http_code}" "https://$server/login"   # 403 dari bilik, 200 dari komputer panitia
```

Bila perintah 443 gagal di semua perangkat, sedangkan `check:server` lulus, periksa firewall. Periksa juga fitur *client isolation* (*AP isolation*) di Wi-Fi: fitur itu memblokir sambungan antarperangkat.

## 5. Firewall dan Wi-Fi

PowerShell sebagai Administrator:

```powershell
New-NetFirewallRule -DisplayName "E-Voting HTTPS" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 80,443 -RemoteAddress LocalSubnet -Profile Any
```

Aturan ini hanya menambah izin, jadi tidak memutus koneksi komputer. Untuk membatalkannya: `Remove-NetFirewallRule -DisplayName "E-Voting HTTPS"`.

- Biarkan profil Wi-Fi tetap **Public**. Profil Private ikut mengaktifkan izin lain, misalnya penemuan jaringan, yang tidak dibutuhkan aplikasi.
- `LocalSubnet` berarti jaringan apa pun yang sedang dipakai. Sebelum membawa laptop ke jaringan lain, jalankan `npm run server stop` dan `Disable-NetFirewallRule -DisplayName "E-Voting HTTPS"`. Aktifkan lagi dengan `Enable-NetFirewallRule`.
- Port 80 hanya mengalihkan ke HTTPS.
- Ganti `LocalSubnet` dengan daftar IP bila perangkat biliknya tetap.
- Periksa aturan umum Node.js yang mengizinkan semua alamat. Aplikasi ini tidak membutuhkannya. Nonaktifkan bila tidak dipakai proyek lain di komputer yang sama:
  ```powershell
  Get-NetFirewallRule -Direction Inbound -Action Allow -Enabled True | Where-Object DisplayName -match 'node'
  ```
- Gunakan Wi-Fi khusus pemilihan (WPA2/WPA3) dengan kata sandi yang tidak dibagikan ke umum. Matikan UPnP dan port forwarding di router.

## 6. Supabase

- Matikan pendaftaran mandiri di **Authentication**. MFA dan Owner kedua: [HANDOVER.md §2](HANDOVER.md#2-daftar-akses).
- Koneksi aplikasi memakai API HTTPS. Untuk koneksi Postgres langsung (backup), gunakan `sslmode=verify-full` dengan sertifikat CA dari **Database Settings → SSL Configuration**.
- Project gratis dihentikan sementara setelah sekitar satu minggu tanpa aktivitas. Buka project paling lambat seminggu sebelum pemilihan dan periksa lagi pada H-1, atau gunakan paket berbayar selama masa pemilihan.

## 7. Migrasi 0005

Butuh persetujuan pemilik proyek. Aplikasi versi ini tidak bisa login tanpa migrasi 0005.

1. Pastikan project yang terbuka benar, dan tidak ada pemilihan aktif.
2. Jalankan `supabase/checks/before_0005.sql` di SQL Editor. Skrip ini hanya membaca. Hentikan bila ada hasil di luar nilai yang tertulis.
3. Buat backup ([§9](#9-backup-dan-pemulihan)) dan uji pemulihannya.
4. Jalankan `0005_security_hardening.sql`. Seluruh isinya satu transaksi: bila gagal, tidak ada yang berubah.
5. Jalankan lagi skrip pemeriksaan. Baris 1 harus `SUDAH`, dan jumlah token, suara, dan arsip harus sama.

### Memastikan pepper cocok dengan token lama

Jalankan di server, lalu ketik satu token yang belum dipakai:

```powershell
node scripts/check-token-pepper.mjs
```

Skrip ini hanya membaca. Token tidak tampil saat diketik, tidak dicetak, dan tidak menjadi terpakai. `COCOK` berarti pepper benar. `TIDAK COCOK` berarti pepper berbeda, token salah ketik, atau project Supabase berbeda: jangan mengganti apa pun, dan cari nilai pepper lama. Bila tidak ditemukan, cabut token lama dan terbitkan token baru dengan persetujuan panitia.

## 8. Menyalakan dan mematikan

Sekali setiap ada versi baru atau perubahan `NEXT_PUBLIC_*`:

```powershell
npm ci
npm run build
```

| Perintah | Kegunaan |
|---|---|
| `npm run server start` | menyalakan aplikasi (`127.0.0.1:3210`) dan Caddy (443) di latar belakang |
| `npm run server status` | memeriksa kedua proses |
| `npm run server restart` | setelah mengubah `.env.local`, `deploy/.env.caddy`, atau sertifikat |
| `npm run server stop` | mematikan keduanya |
| `npm run check:server` | memeriksa environment, Supabase, migrasi, port, alamat, dan sertifikat |

Terminal boleh ditutup setelah server menyala. Bila gagal, baca `deploy\.run\*.err.log`.

### Menyala lagi setelah reboot

Sekali saja, PowerShell sebagai Administrator di folder aplikasi:

```powershell
$arg = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PWD\deploy\evoting.ps1`" start"
Register-ScheduledTask -TaskName "E-Voting" `
  -Action (New-ScheduledTaskAction -Execute powershell.exe -Argument $arg) `
  -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
  -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
```

Server menyala setelah pengguna itu masuk ke Windows, bukan di layar login. Uji dengan reboot sebelum gladi. Untuk membatalkannya: `Unregister-ScheduledTask -TaskName "E-Voting"`.

Pemeriksaan sebelum bilik dibuka. Jalankan `npm run check:server` di server, lalu:

1. Dari perangkat bilik, `https://evoting.internal` terbuka tanpa peringatan sertifikat.
2. `http://<IP server>:3210` **tidak** bisa dibuka dari perangkat bilik.
3. `/login` ditolak (403) dari perangkat bilik dan terbuka dari komputer panitia.
4. Beranda menampilkan data, bukan pesan error. `/api/health` tidak menguji koneksi database.
5. Gladi di project staging sudah lulus ([STAGING.md](STAGING.md)).

Mematikan: ubah status pemilihan ke **Selesai**, lalu jalankan `npm run server stop`. Suara tersimpan di Supabase, jadi mematikan server tidak menghapusnya.

Jangan menjalankan `npm run dev` atau `dev:lan` untuk pemilihan. Jangan mengaktifkan access log Caddy.

## 9. Backup dan pemulihan

Waktu backup: sebelum migrasi, setelah persiapan selesai, dan setelah pemilihan ditutup.

```powershell
$env:PGPASSWORD = Read-Host "Kata sandi database"
pg_dump "host=<host pooler> port=5432 user=postgres.<ref> dbname=postgres sslmode=verify-full sslrootcert=supabase-ca.crt" -Fc -n public -f evoting.dump
Remove-Item Env:PGPASSWORD
```

- Bila pooler menjawab `tenant/user ... not found`, gunakan koneksi langsung: `host=db.<ref>.supabase.co user=postgres`. Koneksi ini membutuhkan IPv6.
- Versi `pg_dump` tidak boleh lebih lama dari versi Postgres di Supabase.
- Cadangan ini tidak memuat akun Auth dan file foto. Simpan salinan foto secara terpisah.
- File backup memuat isi kotak suara. Jangan simpan di Git. Buat salinan terenkripsi di luar komputer ini, lalu simpan kata sandinya di pengelola kata sandi:

  ```powershell
  node scripts/encrypt-backup.mjs <folder backup> <folder tujuan>
  ```

  Skrip membaca ulang salinan dari tujuan dan mencocokkannya dengan aslinya. Backup asli tidak diubah. Membuka salinan di Git Bash: `gpg --output backup.tar --decrypt <file>.tar.gpg`, lalu `tar -xf backup.tar`. Jangan memakai `>` di PowerShell, karena merusak file.
- Simpan pepper di tempat **terpisah**.
- Uji pemulihan di Postgres lokal, bukan di project yang dipakai:

  ```powershell
  $env:TEST_DATABASE_URL = "postgres://postgres@127.0.0.1:5432/postgres"
  $env:PG_BIN = "C:\Program Files\PostgreSQL\18\bin"
  node scripts/verify-backup.mjs evoting.dump
  ```

  Skrip memulihkan backup ke database sementara, mencetak ukuran, SHA-256, jumlah data, dan sidik jari isi tabel, mencoba migrasi 0005 di salinan itu, lalu menghapus database sementaranya. Lanjutkan migrasi hanya bila hasilnya `LULUS`. Cocokkan jumlahnya dengan hasil `before_0005.sql`, dan sidik jarinya dengan hasil `fingerprint.sql` dari Supabase (jalankan `set timezone = 'UTC';` lebih dulu).
- Bila memulihkan ke project baru, error `profiles_id_fkey` wajar selama akun Auth belum ada di tujuan. Suara, token, dan hasil tetap pulih.
- Jangan memulihkan backup saat pemilihan berjalan: suara setelah backup hilang, dan token terpakai bisa dipakai lagi.

### Memulihkan akun super_admin

Akun Auth (email dan kata sandi) tidak ada di backup. Catat email akun panel secara terpisah.

- **Lupa kata sandi di project yang sama:** jalankan `node scripts/create-superadmin.mjs <email> "<kata sandi baru>" "<Nama Lengkap>"` dengan email yang sama. Kata sandinya diganti.
- **Backup dipulihkan ke project baru:**
  1. Cari ID lama di SQL Editor: `select id, full_name from profiles where role = 'super_admin';`
  2. Isi `.env.local` dengan nilai project baru, lalu jalankan `node scripts/create-superadmin.mjs <email> "<kata sandi baru>" "<Nama Lengkap>" <id-lama>`. ID yang sama menjaga riwayat audit log.
  3. Buat ulang akun panel lain dengan ID lamanya, atau hapus baris `profiles` yang tidak dipakai dan tidak dirujuk data lain.
  4. Pasang kembali relasinya: `alter table public.profiles add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;`

Bila komputer server rusak, ikuti [HANDOVER.md §5](HANDOVER.md#5-laptop-server-rusak-atau-hilang).

## 10. Troubleshooting

| Gejala | Penyebab dan tindakan |
|---|---|
| Peringatan sertifikat | Root CA belum dipasang, atau jam perangkat salah |
| Nama tidak ditemukan | DNS router belum diisi, atau perangkat memakai data seluler |
| 502 dari Caddy | Aplikasi belum menyala di port 3210 |
| Login berhasil tetapi kembali ke `/login` | Dibuka lewat HTTP. Gunakan alamat HTTPS |
| "Panel hanya dapat dibuka dari komputer panitia." | IP komputer belum ada di `PANEL_IPS` |
| "Layanan masuk sedang bermasalah." | Internet putus, project Supabase berhenti, atau migrasi 0005 belum diterapkan |
| "Terlalu banyak percobaan masuk." | Tunggu 15 menit |
| Semua token "tidak ditemukan" | `VOTE_TOKEN_PEPPER` berbeda dari saat token dibuat |
| Server tidak mau menyala dan menyebut `VOTE_TOKEN_PEPPER` | Pepper kosong, terlalu pendek, atau memakai nilai contoh |

## 11. Internet atau Supabase terputus

| Yang terlihat | Keadaan data |
|---|---|
| "Layanan sedang terganggu" di halaman | Tidak ada yang berubah. Token yang belum dipakai tetap berlaku |
| "Koneksi terputus sebelum jawaban server diterima" setelah mengirim suara | Belum pasti. Suara mungkin sudah tersimpan |

1. Minta pemilih tetap di bilik dan tidak menutup halaman. Pilihannya masih ada di layar.
2. Pindahkan server ke internet cadangan. Aplikasi tidak perlu dinyalakan ulang.
3. Tekan **Kirim Suara Final** sekali lagi. Suara dan status token disimpan dalam satu transaksi, jadi token yang sama tidak bisa menghasilkan dua suara.
4. Bila muncul "kemungkinan besar sudah tersimpan", periksa token itu di panel dengan 4 karakter terakhirnya. Status **Terpakai** berarti suara sudah masuk.

Bila gangguan lama, hentikan antrean. Setelah pulih, perpanjang waktu selesai di panel bila perlu, dan catat kejadiannya di berita acara.

Server berhenti menunggu Supabase setelah 10 detik.

## 12. Gladi dan daftar periksa

Lakukan di project **staging** ([STAGING.md](STAGING.md)) dengan kandidat dan token fiktif, dari perangkat bilik yang sebenarnya. Jangan di project yang berisi data asli: suara dan audit log di sana tidak bisa dihapus.

- [ ] Login administrator dan panitia berhasil. Akun tanpa role panel ditolak.
- [ ] Pemilihan, kandidat dengan foto, dan token dibuat. Token dibagikan.
- [ ] Suara berhasil. Token yang sama, token salah, dan token dicabut ditolak.
- [ ] Beberapa bilik mengirim bersamaan. Jumlah suara sama dengan jumlah token terpakai.
- [ ] Hasil tidak terbuka sebelum waktunya sesuai pengaturan.
- [ ] Internet server dicabut saat pemilih mengirim suara, lalu dipasang lagi ([§11](#11-internet-atau-supabase-terputus)).
- [ ] Laptop server di-reboot, dan server menyala lagi setelah masuk ke Windows. Pemungutan suara bisa dilanjutkan.
- [ ] Pemeriksaan [§8](#8-menyalakan-dan-mematikan) lulus dari perangkat bilik.
- [ ] Pemilihan ditutup, hasil cocok dengan pilihan yang dicatat saat gladi, dan audit log berisi tindakan panitia.
- [ ] Backup dibuat dan `verify-backup.mjs` menghasilkan `LULUS`.

Sebelum pemilihan nyata: project Supabase aktif, backup terbaru lulus uji, pepper cocok, jam server benar, internet cadangan dan UPS siap.
