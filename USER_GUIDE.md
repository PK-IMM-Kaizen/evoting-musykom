# Panduan Cara Pakai Aplikasi E-Voting (`USER_GUIDE.md`)

Panduan lengkap ini menjelaskan cara menyiapkan, mengoperasikan (untuk **Panitia Pemilihan / Superadmin**), dan menggunakan (untuk **Pemilih & Publik**) aplikasi E-Voting baru.

---

## 1. Persiapan Awal Sistem (Sekali Saja)

### A. Menjalankan Migrasi Database Supabase
Pastikan kelima skema SQL berikut telah dijalankan secara berurutan di **Supabase Dashboard → SQL Editor**:
1. [supabase/migrations/0001_core_schema.sql](./supabase/migrations/0001_core_schema.sql) — tabel inti (`profiles`, `elections`, `positions`, `candidates`, `archive_result_snapshots`, `announcements`, `election_documents`, `audit_logs`).
2. [supabase/migrations/0002_rls_and_immutability.sql](./supabase/migrations/0002_rls_and_immutability.sql) — kebijakan RLS & trigger imutabilitas arsip/audit log.
3. [supabase/migrations/0003_storage_buckets.sql](./supabase/migrations/0003_storage_buckets.sql) — bucket Supabase Storage (`candidate-photos`, `election-documents`).
4. [supabase/migrations/0004_voting_tokens_and_rpc.sql](./supabase/migrations/0004_voting_tokens_and_rpc.sql) — tabel `voter_tokens`, tabel anonim `votes`, fungsi `cast_vote()`, dan `get_election_results()`.
5. [supabase/migrations/0005_security_hardening.sql](./supabase/migrations/0005_security_hardening.sql) — pembatasan hak akses, penguncian data, dan penghitung percobaan. **Wajib dijalankan sebelum** menjalankan aplikasi versi ini, karena login membutuhkannya. Aplikasi versi sebelumnya tetap berjalan setelah migrasi ini.

### B. Membuat Akun Superadmin Pertama
Aplikasi tidak memiliki akun atau password bawaan yang di-*hardcode*. Buat akun `super_admin` pertama melalui terminal:

```bash
node scripts/create-superadmin.mjs superadmin@organisasi.org PasswordKuat123 "Super Admin Panlih"
```

### C. Menjalankan Aplikasi Secara Lokal & Multi-Perangkat (LAN)
- Untuk 1 perangkat:
  ```bash
  npm install
  npm run dev
  ```
- Untuk **beberapa perangkat bilik suara dalam 1 Wi-Fi / LAN** (tanpa hosting publik):
  ```bash
  npm run build
  npm run start:lan
  ```
  *(`npm run dev:lan` hanya untuk pengembangan dengan data fiktif, jangan untuk pemilihan sungguhan.)* Pastikan seluruh perangkat berada di jaringan Wi-Fi yang sama dan port `3000` diizinkan di Windows Firewall. Panel Panlih otomatis mendeteksi IP LAN komputer server untuk link & QR Code bilik suara.

---

## 2. Panduan Panitia Pemilihan (Panlih / Superadmin)

### Langkah 1 — Login ke Panel Panlih
1. Buka `/login` (atau klik tombol **Panel Panlih** di pojok kanan atas).
2. Masukkan email dan kata sandi akun `super_admin` / `election_admin`. Setelah beberapa kali gagal, percobaan masuk ditahan hingga 15 menit.
3. Setelah berhasil, Anda akan diarahkan ke `/dashboard`.

### Langkah 2 — Membuat Pemilihan Baru & Mengatur Waktu
1. Di `/dashboard`, klik tombol **Buat Pemilihan Baru** (`/admin/elections/new`).
2. Isi formulir:
   - **Judul Pemilihan** & **Slug URL** (otomatis terisi dari judul jika dikosongkan).
   - **Status Awal**: `draft` (persiapan), `scheduled` (terjadwal), atau `active` (langsung dibuka).
   - **Waktu Mulai (WIB)** & **Waktu Selesai (WIB)**: sistem akan otomatis menolak suara di luar rentang waktu ini.
   - **Visibilitas Hasil**: `Setelah Pemilihan Selesai` (`after_close`), `Live Quick Count` (`live`), atau `Tertutup` (`hidden`, tidak ditampilkan kepada siapa pun di aplikasi, termasuk panitia).
   - **Jabatan Pertama**: isi nama jabatan serta batas `Minimal Pilihan` dan `Maksimal Pilihan` (misal `1`–`1` untuk Ketua, atau `13`–`13` untuk Formatur).
3. Klik **Simpan & Lanjut Kelola Kandidat/Token**.

### Langkah 3 — Menambah Kandidat & Mengunggah Foto
1. Pada halaman kelola pemilihan (`/admin/elections/[id]`), gulir ke bagian **Jabatan & Kandidat**.
2. Isi **No. Urut**, **Nama Kandidat**, pilih **Foto Kandidat** (`JPG`/`PNG`/`WEBP`, maks `4 MB`), serta isi **Visi** dan **Misi**.
3. Klik **Tambah Kandidat** — foto otomatis diunggah ke Supabase Storage bucket `candidate-photos` sebagai WebP maksimal 1024 piksel, tanpa data lokasi/kamera.
4. Lengkapi semua kandidat sebelum pemungutan suara. Setelah suara pertama masuk, kandidat dan jabatan terkunci.

### Langkah 4 — Generate & Cetak Token Sekali Pakai
1. Pada bagian **Token Pemilih Sekali Pakai**, masukkan jumlah token yang ingin dibuat (maks `500` per batch) lalu klik **Generate Batch Token**.
2. Kode token acak (format `XXXXX-XXXXX`) akan muncul **satu kali saja** di layar. Klik **Cetak Kupon** atau simpan sebelum meninggalkan halaman, karena database hanya menyimpan hash HMAC-SHA256.
3. Jika ada kupon yang salah distribusi atau hilang sebelum dipakai, klik **Cabut** (*Revoke*) pada baris *hint* token terkait. Bila token lebih dari 100, cari dengan 4 karakter terakhirnya.

### Langkah 5 — Mengubah Jadwal atau Menutup Pemilihan
- Di bagian **Pengaturan Jadwal & Status Pemilihan** pada `/admin/elections/[id]`, Anda dapat mengubah `Status Pemilihan` (`active` → `closed` → `archived`) dan `Waktu Mulai/Selesai (WIB)` kapan saja selama pemilihan belum berstatus `archived`.
- Setelah status diubah menjadi `archived`, pemilihan terkunci *read-only*.

---

## 3. Panduan Pemilih (Bilik Suara)

1. Buka beranda `/` dan klik **Masuk Bilik Suara** pada pemilihan yang sedang berstatus **Berlangsung**, atau langsung kunjungi `/vote/[slug]`.
2. **Tahap 1 — Verifikasi Token:** Masukkan kode token acak sekali pakai Anda (`XXXXX-XXXXX`) lalu klik **Masuk ke Bilik Suara**.
3. **Tahap 2 — Pilih Kandidat:** Pilih kandidat sesuai aturan minimal dan maksimal pilihan pada setiap jabatan. Klik **Tinjau & Konfirmasi Pilihan**.
4. **Tahap 3 — Konfirmasi Pilihan:** Periksa kembali seluruh kandidat yang Anda pilih. Jika ingin mengganti, klik **Ubah Pilihan**. Jika sudah yakin, klik **Kirim Suara Final**.
5. **Tahap 4 — Selesai:** Suara Anda masuk ke kotak suara secara anonim (tanpa keterkaitan ke token Anda) dan token langsung hangus secara atomik.

---

## 4. Panduan Publik & Arsip Historis

- **Beranda (`/`):** Menampilkan daftar pemilihan yang sedang aktif/terjadwal, ringkasan portal, dan pengumuman resmi.
- **Arsip & Riwayat (`/history`):** Menampilkan daftar pemilihan yang telah selesai (`closed`) atau diarsipkan (`archived`), lengkap dengan pratinjau foto kandidat dan ringkasan statistik token (`terpakai / diterbitkan`).
- **Detail Kandidat (`/elections/[slug]`):** Menampilkan jadwal pemilihan, daftar jabatan, foto kandidat, serta dialog **Visi & Misi**.
- **Hasil Akhir (`/results/[slug]`):** Menampilkan perolehan suara resmi, foto & peringkat kandidat, indikator kandidat terpilih sesuai kuota jabatan, serta statistik partisipasi token (*Diterbitkan*, *Terpakai*, *Sisa*, *Tingkat Partisipasi*).
