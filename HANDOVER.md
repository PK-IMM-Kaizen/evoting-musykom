# Serah terima E-Voting

Panduan untuk kepengurusan berikutnya. Repository ini **publik**: jangan menulis kata sandi, token, key, isi `.env.local`, private key, nama pemegang akses, atau lokasi backup di sini. Catat semua itu di pengelola kata sandi milik organisasi.

## 1. Prinsip

- Akun, laptop server, domain, dan penyimpanan backup dimiliki organisasi, bukan perorangan.
- Setiap akses penting dipegang **minimal dua orang**, masing-masing dengan akun sendiri dan MFA. Jangan berbagi satu kata sandi.
- Serah terima baru selesai setelah pengurus baru berhasil menjalankan sistem sendiri dan akses pengurus lama dicabut.

## 2. Daftar akses

Isi salinan tabel ini di pengelola kata sandi organisasi.

| Akses | Kegunaan | Minimal |
|---|---|---|
| Email organisasi | pemulihan semua akun lain | 2 pemegang, MFA |
| Organisasi Supabase | database, akun, key | 2 Owner, MFA |
| Organisasi GitHub | kode dan dokumentasi | 2 Owner, MFA |
| Akun `super_admin` aplikasi | panel panitia | 2 akun terpisah |
| Isi `.env.local` | menjalankan server | 1 salinan di pengelola kata sandi |
| Kata sandi database | backup | 1 salinan di pengelola kata sandi |
| Kata sandi backup terenkripsi | pemulihan | 1 salinan, terpisah dari file backup |
| Akun Windows server, router, dan Wi-Fi | operasional | 2 pemegang |
| Domain dan DNS (hanya sertifikat opsi B) | HTTPS | 2 pemegang |

### MFA dan Owner kedua di Supabase

Dilakukan oleh pemilik akun masing-masing. Di paket gratis, akun Owner yang hilang mungkin tidak bisa dipulihkan lewat dukungan Supabase, karena tidak ada catatan pembayaran sebagai bukti kepemilikan.

**A. MFA Owner pertama**
- [ ] Buka **Account → Security → Multi-factor authentication**, lalu tambahkan aplikasi autentikator. Sesi di perangkat lain akan keluar.
- [ ] Daftarkan autentikator kedua di perangkat lain.
- [ ] Keluar, lalu masuk lagi memakai kode MFA.

**B. Kode pemulihan**
- [ ] Simpan 10 kode di pengelola kata sandi organisasi sebelum menutup dialog. Kode hanya tampil sekali, dan setiap kode hanya berlaku sekali.
- [ ] Jangan menyimpannya di chat, email, tangkapan layar, repository, atau perangkat yang sama dengan autentikator.
- [ ] Bila kode terpakai atau bocor, tekan **Regenerate**. Kode lama langsung tidak berlaku.

**C. Owner kedua**
- [ ] Pastikan orangnya disetujui organisasi, dan emailnya dikonfirmasi langsung kepada orang itu.
- [ ] Orang itu mengaktifkan MFA di akunnya sendiri **sebelum** diundang. Paket gratis tidak bisa mewajibkannya.
- [ ] Periksa kuotanya: setiap Owner atau Administrator dibatasi dua project gratis aktif dari semua organisasi yang mereka kelola. Jangan memakai akun pemilik project staging.
- [ ] Undang lewat **Organization → Team → Invite members** dengan role **Owner**. Undangan berlaku 24 jam.

**D. Memeriksa akses Owner kedua**
- [ ] Halaman **Team** menampilkan dua Owner, dan kolom MFA aktif untuk keduanya. Tidak ada anggota atau undangan yang tidak dikenal.
- [ ] Owner kedua masuk dengan akunnya sendiri dan melihat **semua** project di organisasi.
- [ ] Owner kedua bisa membuka pengaturan setiap project tanpa mengubah apa pun.
- [ ] Organisasi menerima bahwa Owner kedua juga bisa mengubah atau menghapus project lain di organisasi itu. Akses per project tidak tersedia di paket gratis.

Ulangi bagian D setiap serah terima.

### Penyimpanan backup

- Simpan di Drive bersama atau akun penyimpanan **milik organisasi**, bukan Drive pribadi. Batasi akses untuk dua pemegang, tanpa tautan publik.
- Unggah hanya file `.tar.gpg` hasil `encrypt-backup.mjs`. Kata sandinya disimpan terpisah di pengelola kata sandi.
- Simpan salinan kedua yang juga terenkripsi di media lain milik organisasi, misalnya flashdisk yang dikunci.
- Backup dibuat pada waktu yang tertulis di [DEPLOYMENT_LAN.md §9](DEPLOYMENT_LAN.md#9-backup-dan-pemulihan), dan sebelum setiap serah terima.
- Saat memindahkan backup, buka dan uji salinan di tempat baru sebelum menghapus yang lama. Lama penyimpanan ditetapkan organisasi.

## 3. Memasang di laptop baru

1. Siapkan laptop organisasi dan jaringannya: [DEPLOYMENT_LAN.md §1–2](DEPLOYMENT_LAN.md#1-persiapan-server).
2. Pasang Node.js 24 dan Git, lalu periksa dengan `node -v`.
3. Ambil aplikasi:
   ```powershell
   git clone https://github.com/PK-IMM-Kaizen/evoting-musykom.git C:\evoting
   cd C:\evoting
   npm ci
   ```
4. Salin `.env.example` menjadi `.env.local`. Isi nilainya dari pengelola kata sandi: [DEPLOYMENT_LAN.md §4](DEPLOYMENT_LAN.md#4-konfigurasi). Nilai `VOTE_TOKEN_PEPPER` harus **sama** dengan server lama selama masih ada token yang belum dipakai.
5. Simpan Caddy sebagai `deploy\caddy.exe` dan isi `deploy\.env.caddy`.
6. `npm run build`, lalu `npm run server start`.
7. Pasang sertifikat, firewall, dan mulai otomatis: [DEPLOYMENT_LAN.md §3, §5, dan §8](DEPLOYMENT_LAN.md#3-sertifikat-https).
8. `npm run check:server` harus lulus semua. Setelah itu, uji dari perangkat bilik.

Pengoperasian harian, backup, dan troubleshooting ada di [DEPLOYMENT_LAN.md](DEPLOYMENT_LAN.md). Panduan panitia ada di [USER_GUIDE.md](USER_GUIDE.md).

## 4. Akun panel

Buat akun `super_admin` cadangan atau pengganti:

```powershell
node scripts/create-superadmin.mjs <email> - "<Nama Lengkap>"
```

Tanda `-` membuat kata sandi diketik tersembunyi. **Perhatian:** bila email sudah terdaftar, perintah ini mengganti kata sandinya dan menjadikannya `super_admin`.

Untuk `election_admin` atau `auditor`, buat akun di **Authentication → Users**, lalu isi profilnya di SQL Editor:

```sql
insert into public.profiles (id, full_name, role)
select id, 'Nama Panitia', 'election_admin' from auth.users where email = 'panitia@contoh.test';
```

Mencabut akses panel, tanpa menghapus akun yang tercatat di audit log:

```sql
update public.profiles set role = 'voter'
where id = (select id from auth.users where email = 'lama@contoh.test');
```

Pastikan minimal satu `super_admin` lain bisa masuk sebelum mencabut yang lama. Perubahan role tercatat di audit log dan berlaku pada permintaan berikutnya.

## 5. Laptop server rusak atau hilang

Suara dan token ada di Supabase, jadi tidak ikut hilang.

1. Hentikan antrean, dan minta pemilih menunggu.
2. Nyalakan laptop cadangan yang sudah dipasang dengan §3, memakai commit, `.env.local`, nama alamat, dan IP yang sama.
3. Sertifikat opsi A: pasang root CA dari laptop cadangan di setiap perangkat bilik. Lakukan ini **sebelum** hari pemilihan. Opsi B: salin file sertifikat dari penyimpanan aman.
4. `npm run check:server`, lalu lanjutkan pemilihan. Token yang sudah terpakai tetap ditolak.
5. Bila laptop **hilang atau dicuri**, rotasi service role key dan kata sandi database (§6). Hapus root CA lama dari perangkat bilik. Pepper hanya dirotasi bila tidak ada token yang masih menunggu dipakai.

Bila database juga harus dipulihkan, ikuti [DEPLOYMENT_LAN.md §9](DEPLOYMENT_LAN.md#9-backup-dan-pemulihan).

## 6. Rotasi secret

Jangan merotasi saat pemilihan berjalan, kecuali secret bocor.

| Secret | Cara | Dampak |
|---|---|---|
| Service role (secret key) | Buat key baru di dashboard Supabase, ganti di `.env.local`, `npm run server restart`, `npm run check:server`, lalu hapus key lama | tidak ada bila urutannya diikuti |
| Publishable key | Sama, tetapi jalankan `npm run build` sebelum restart | tidak ada bila urutannya diikuti |
| Kata sandi database | Reset di **Database Settings** | hanya backup; aplikasi tidak memakainya |
| `VOTE_TOKEN_PEPPER` | Ganti di `.env.local`, lalu restart | **semua token yang belum dipakai tidak berlaku**. Lakukan hanya di antara dua pemilihan |
| CA internal Caddy | Hapus folder `%AppData%\Caddy\pki` dan `certificates`, lalu restart | root CA baru harus dipasang di semua perangkat bilik |
| Kata sandi akun panel | §4, dengan email yang sama | akun itu masuk dengan kata sandi baru |
| Kata sandi backup | Buat salinan terenkripsi baru | salinan lama tetap memakai kata sandi lama |

Akses hilang: pemilik lain di organisasi Supabase atau GitHub mengundang kembali. Bila tidak ada pemilik lain, satu-satunya jalan adalah pemulihan lewat email akun itu. Karena itu dua Owner wajib ada.

## 7. Serah terima antarperiode

Lakukan bersama, saat tidak ada pemilihan yang berjalan.

**Sebelum**
- [ ] Semua pemilihan berstatus Selesai atau Diarsipkan.
- [ ] Backup terbaru lulus `verify-backup.mjs`, dan salinan terenkripsinya ada di penyimpanan organisasi.

**Saat serah terima**
- [ ] Pengurus baru menjadi Owner di Supabase dan GitHub dengan akun sendiri, MFA aktif, dan bisa masuk.
- [ ] Pengurus baru memegang pengelola kata sandi, email organisasi, laptop server, router, dan domain bila ada.
- [ ] Pengurus baru membuat akun `super_admin` sendiri dan berhasil masuk.
- [ ] Pengurus baru memasang aplikasi di laptop kedua dengan §3, tanpa bantuan pengurus lama.
- [ ] Pengurus baru membuka salinan backup dan menguji pemulihannya.
- [ ] Gladi di project staging lulus ([STAGING.md](STAGING.md)).

**Setelah**
- [ ] Akses pengurus lama dicabut dari Supabase, GitHub, panel, laptop, router, dan pengelola kata sandi.
- [ ] Service role key, kata sandi database, pepper, dan kata sandi Wi-Fi dirotasi (§6).
- [ ] Backup dan `.env.local` dihapus dari perangkat pribadi pengurus lama, setelah salinan organisasi terbukti bisa dibuka.
- [ ] Berita acara ditandatangani: tanggal, versi (commit), dan daftar akses yang berpindah, tanpa isi secret.

Project gratis Supabase berhenti setelah sekitar satu minggu tidak aktif. Tunjuk orang yang memeriksanya di luar masa pemilihan, dan simpan backup terbaru.
