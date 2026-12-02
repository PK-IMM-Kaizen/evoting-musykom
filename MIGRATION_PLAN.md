# Rencana Migrasi Data Historis (`MIGRATION_PLAN.md`)

> **Status Dokumen:** `RECOMMENDATION` — **Menunggu persetujuan pemilik proyek sebelum eksekusi.**  
> **Batasan Saat Ini:** Belum ada migrasi data yang dijalankan. Database PostgreSQL lama tidak diubah sama sekali.

---

## 1. Tujuan & Prinsip Utama

Memindahkan data historis pemilihan yang valid dari database PostgreSQL lokal lama (`go-voting`) ke struktur arsip Supabase PostgreSQL pada aplikasi baru secara aman, tervalidasi, *read-only*, dan bebas dari pelanggaran privasi pemilih.

---

## 2. Keputusan yang Harus Disepakati Sebelum Eksekusi (`PENDING DECISION`)

| Kode | Pertanyaan Keputusan | Rekomendasi |
|---|---|---|
| **M-01** | **Cakupan Data Pemilihan:** Apakah hanya **Poll ID 9** (`PEMILIHAN FORMATUR PK IMM KAIZEN 2026`) yang dimigrasikan, atau Poll ID 13 (`test`) juga ikut? | **Hanya Poll ID 9**; Poll ID 13 adalah data uji coba (`expires_at = 0001-01-01`). |
| **M-02** | **Metode Migrasi:** Apakah menggunakan skrip ETL TypeScript/Node sekali jalan (terkoneksi read-only ke PostgreSQL lokal + Supabase Service Role) atau ekspor JSON tervalidasi terlebih dahulu? | **Ekspor JSON tervalidasi** dari PostgreSQL lokal ke file lokal terisolasi, lalu impor ke Supabase Staging/Production agar proses terpisah dan mudah diaudit. |
| **M-03** | **Optimasi Foto Kandidat:** 24 foto Poll 9 di `backend/public/uploads/` berukuran 4,7 MB – 11,7 MB per file (total ~180+ MB). Apakah diunggah asli atau dikompresi (misal WebP/JPEG maks 1 MB) saat masuk Supabase Storage? | **Kompresi ringan (maks ~1 MB)** sambil menyimpan salinan asli di backup arsip lokal. |
| **M-04** | **Kebijakan Visibilitas Arsip Historis:** Apakah hasil Poll ID 9 pada arsip boleh dilihat publik (`/results/pemilihan-1782461194`) atau hanya Admin/Auditor? | Sesuai kebijakan organisasi (`after_close` untuk publik atau `hidden` untuk internal panitia). |
| **M-05** | **Kebijakan Retensi Backup Database Lama:** Berapa lama dump PostgreSQL lama & folder `backend/public/uploads/` wajib disimpan setelah migrasi terverifikasi? | Minimal **1 tahun** atau 1 periode kepengurusan dalam penyimpanan terenkripsi offline. |

---

## 3. Sepuluh Tahapan Eksekusi Migrasi (Jika Disetujui)

| Tahap | Aktivitas | Kriteria Lolos / Verifikasi |
|---|---|---|
| **1. Audit Database Lama** | *(Selesai pada `DATABASE_AUDIT.md`)* | Terverifikasi 6 tabel, Poll 9 (24 kandidat, 75 token, 43 terpakai, 559 suara), Poll 13 (`test`), `votes` = 0 baris. |
| **2. Backup Sumber Asli** | Buat dump lengkap PostgreSQL lama (`pg_dump` format custom `.dump`) dan arsip ZIP folder `backend/public/uploads/` sebelum langkah apa pun. | File backup terverifikasi dapat di-restore di mesin lokal terpisah. |
| **3. Klasifikasi & Filtering** | Terapkan filter cakupan (misal hanya `polls.id = 9`), kecualikan `admins`, `voter_tokens.token_string`, `votes`, dan 26 file foto yatim. | Daftar record & 24 file foto kandidat tervalidasi. |
| **4. Persiapan Skema Arsip Supabase** | Terapkan skema `elections`, `positions`, `candidates`, `archive_result_snapshots`, trigger imutabilitas, dan kebijakan RLS pada Supabase **Staging**. | RLS aktif dan menolak `UPDATE`/`DELETE` pada baris `status = 'archived'`. |
| **5. Penyusunan Skrip Transformasi** | Buat skrip mapping idempoten (berdasarkan `legacy_source_id`) yang mengonversi tipe data, membuang kolom sensitif, dan mengunggah 24 foto ke Supabase Storage. | Skrip hanya membaca sumber (*read-only*) dan menulis ke Supabase dalam transaksi. |
| **6. Migrasi Percobaan (*Dry Run*)** | Jalankan migrasi pada Supabase **Staging**. | Tidak ada error constraint, foreign key, maupun upload Storage. |
| **7. Validasi Jumlah & Konsistensi** | Jalankan query rekonsiliasi di Staging: cek jumlah pemilihan (`1`), jabatan (`1`), kandidat (`24`), total token (`75`), terpakai (`43`), dan total `final_vote_count` (`559`). | Seluruh angka cocok 100% dengan `DATABASE_AUDIT.md`. |
| **8. Verifikasi Privasi & Keamanan** | Pastikan tidak ada `token_string` maupun `token_id` di Supabase; uji akses RLS dengan akun `anon`, `voter`, `election_admin`, dan `super_admin`. | 0% data sensitif terbawa; upaya `UPDATE`/`DELETE` arsip dari aplikasi ditolak database. |
| **9. Migrasi Produksi & Aktivasi Arsip** | Jalankan migrasi ke Supabase **Production**, verifikasi ulang langkah 7–8, lalu aktifkan tampilan arsip di aplikasi Next.js. | Halaman arsip menampilkan pemilihan historis dengan status *Read-Only*. |
| **10. Retensi Backup Sumber** | Simpan dump PostgreSQL lama & backup foto asli pada penyimpanan aman sesuai keputusan **M-05**. | Backup tercatat lokasi & penanggung jawabnya. |

---

## 4. Strategi Backup, Export, Import, Validasi, Rollback, & Kriteria Keberhasilan

### A. Strategi Backup (Sumber Lama)
- Sebelum ekspor atau migrasi apa pun, buat backup penuh database PostgreSQL lama (`pg_dump -Fc` format `.dump`) serta arsip terkompresi (`.zip`) dari folder `backend/public/uploads/`.
- Simpan backup secara lokal/offline dalam kondisi terenkripsi sebagai sumber pemulihan hingga migrasi diverifikasi dan masa retensi berakhir (**M-05**).

### B. Strategi Export (Read-Only dari PostgreSQL Lama)
- Ekstraksi telah dirancang dan diuji secara *read-only* menggunakan `migration-staging/scripts/extract_legacy_poll.ps1` (`default_transaction_read_only=on`) menghasilkan 5 file JSON staging di `migration-staging/staging/` (`election.json`, `positions.json`, `candidates.json`, `results.json`, `migration_manifest.json`).
- Kueri ekspor mengecualikan `admins`, `voter_tokens.token_string`, `options.poll_id`, dan `votes`. Dari `voter_tokens`, hanya diekspor agregat jumlah token diterbitkan (`75`), terpakai (`43`), dan sisa (`32`).
- File foto yang diekspor hanya **24 file** milik Poll ID 9 (total `172,2 MB`, seluruhnya terdeteksi berformat `PNG` meski berekstensi `.jpg`; detail pada [MIGRATION_VALIDATION.md](./MIGRATION_VALIDATION.md)).

### C. Strategi Import (Ke Supabase PostgreSQL & Storage)
- Jalankan skrip import idempoten (berbasis `legacy_source_id`) pertama kali di environment **Supabase Staging**, baru kemudian **Supabase Production** setelah lolos validasi.
- Unggah 24 foto kandidat ke bucket Supabase Storage `candidate-photos/legacy/<election_id>/` (dengan kompresi ringan bila disetujui pada **M-03**).
- Masukkan data pemilihan ke `elections` (`status = 'archived'`, `is_legacy_archive = true`), `positions`, `candidates`, dan hasil akhir ke `archive_result_snapshots` dalam satu transaksi.

### D. Validasi
- Rekonsiliasi jumlah record: `1` pemilihan, `1` jabatan, `24` kandidat, `75` total token, `43` token terpakai, dan total `final_vote_count = 559`.
- Validasi foto kandidat: seluruh `24` `photo_path` dapat diakses dari Supabase Storage.
- Validasi privasi & RLS: pastikan `0` baris `voter_tokens` atau `token_id` masuk ke Supabase, serta uji bahwa peran non-admin dan fitur operasional tidak dapat mengubah/menghapus baris `archived`.

### E. Rencana Rollback Jika Terjadi Kegagalan Migrasi
Karena migrasi bersifat satu arah ke data arsip baru (`is_legacy_archive = true`) dan tidak menyentuh database lama:
- **Database Lama:** Tidak pernah dimodifikasi, sehingga selalu utuh 100%.
- **Supabase Baru:** Jika ditemukan kesalahan pemetaan pada tahap *Staging* atau *Production* sebelum aktivasi, bersihkan hanya baris dengan `is_legacy_archive = true` (melalui skrip administrator terkontrol) beserta objek Storage pada prefix `legacy/`, perbaiki skrip pemetaan, lalu ulangi dari Tahap 6 (*Dry Run*).

### F. Kriteria Keberhasilan
1. Backup database lama dan foto asli tersimpan aman dan terverifikasi.
2. Seluruh angka rekapitulasi dan partisipasi di Supabase cocok 100% dengan hasil audit (`DATABASE_AUDIT.md`).
3. Tidak ada data sensitif (`admins`, `token_string`, relasi pemilih–pilihan) yang terbawa ke Supabase.
4. Data arsip historis tampil *read-only* dan terlindungi oleh Supabase RLS.
