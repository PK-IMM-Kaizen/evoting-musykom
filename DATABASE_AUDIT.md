# Audit Database PostgreSQL Lama (`go-voting`)

> **Status Dokumen:** Hasil Audit Read-Only Terverifikasi  
> **Tanggal Audit:** 2 Desember 2026  
> **Database Sumber:** PostgreSQL 18 Lokal (`go-voting`)  
> **Catatan Keamanan:** Seluruh pemeriksaan dilakukan secara *read-only*. Tidak ada operasi tulis (`INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`) dan tidak ada kredensial/rahasia yang ditampilkan.

---

## 1. Identifikasi Sumber Database

### A. File Database & Aset Lokal di Workspace
- **File Dump Database (`.sql`, `.dump`, `.backup`):** **Tidak ditemukan** di dalam repository workspace.
- **Konfigurasi Koneksi Aplikasi Lama:** Ditemukan pada `backend/internal/config/database.go` berupa DSN PostgreSQL lokal (`host=localhost`, `port=5432`, `dbname=go-voting`, `sslmode=disable`, `TimeZone=Asia/Jakarta`). Detail kredensial tidak ditampilkan.
- **Layanan Database Aktif:** PostgreSQL 18 lokal (`psql.exe` di `C:\Program Files\PostgreSQL\18\bin\psql.exe`) **berhasil diakses secara read-only**.
- **Aset File Pendukung:** Ditemukan **50 file foto kandidat** (`.jpg`) di direktori `backend/public/uploads/` dengan ukuran berkisar antara `11 KB` hingga `11,7 MB`.

---

## 2. Audit Struktur Database

### A. Schema, Extension, View, Function, & Trigger
- **Daftar Schema (`information_schema.schemata`):** `public` (1 schema pengguna yang berisi 6 tabel), serta 3 schema sistem PostgreSQL (`pg_catalog`, `information_schema`, `pg_toast`).
- **Extension:** `plpgsql` (`1.0`).
- **Views:** `0` (tidak ada).
- **Functions:** `0` (tidak ada).
- **Triggers:** `0` (tidak ada).

### B. Daftar Tabel, Ukuran, & Jumlah Baris

| No | Tabel | Ukuran Total | Total Baris | Soft Deleted (`deleted_at IS NOT NULL`) | Peran Bisnis |
|---|---|---|---|---|---|
| 1 | `admins` | 80 kB | 2 | 0 | Kredensial administrator aplikasi lama. |
| 2 | `polls` | 64 kB | 2 | 0 | Data acara pemilihan. |
| 3 | `positions` | 48 kB | 2 | 0 | Jabatan di dalam pemilihan. |
| 4 | `options` | 128 kB | 39 | 0 | Kandidat dan akumulasi `vote_count`. |
| 5 | `voter_tokens` | 104 kB | 125 | 0 | Token sekali pakai milik pemilih. |
| 6 | `votes` | 24 kB | **0** | 0 | Tabel suara individual (kosong akibat `DropTable` saat startup di `main.go`). |

### C. Struktur Kolom, Constraint, & Relasi Antartabel

1. **`admins`**
   - Kolom: `id` (`bigint`, PK), `username` (`text`, UNIQUE), `password` (`text`), `created_at`, `updated_at`, `deleted_at` (`timestamptz`).
   - Temuan Index: Terdapat **duplikasi unique index** pada kolom `username` (`idx_admins_username` dan `uni_admins_username`).
2. **`polls`**
   - Kolom: `id` (`bigint`, PK), `title` (`text`), `description` (`text`), `slug` (`text`, UNIQUE via `idx_polls_slug`), `is_active` (`boolean`), `expires_at` (`timestamptz`), `created_at`, `updated_at`, `deleted_at`.
3. **`positions`**
   - Kolom: `id` (`bigint`, PK), `poll_id` (`bigint`, FK `fk_polls_positions` → `polls.id`), `title` (`text`), `created_at`, `updated_at`, `deleted_at`.
4. **`options`**
   - Kolom: `id` (`bigint`, PK), `poll_id` (`bigint`, FK `fk_polls_options` → `polls.id` — **kolom warisan, seluruhnya `NULL`**), `position_id` (`bigint`, FK `fk_positions_options` → `positions.id`), `value` (`text`), `vote_count` (`bigint`, default `0`), `vision` (`text`), `mission` (`text`), `photo_url` (`text`), `created_at`, `updated_at`, `deleted_at`.
5. **`voter_tokens`**
   - Kolom: `id` (`bigint`, PK), `poll_id` (`bigint`, FK `fk_polls_tokens` → `polls.id`), `token_string` (`text`, UNIQUE via `idx_voter_tokens_token_string`), `is_used` (`boolean`), `created_at`, `updated_at`, `deleted_at`.
6. **`votes`**
   - Kolom: `id` (`bigint`, PK), `poll_id` (`bigint`), `position_id` (`bigint`), `option_id` (`bigint`), `token_id` (`bigint`, `NOT NULL`), `token` (`text`), `created_at`, `updated_at`, `deleted_at`.
   - **Temuan Kritis:** Secara skema, tabel `votes` memiliki `token_id` dan `token` yang dapat menghubungkan identitas token pemilih dengan pilihan kandidat (`option_id`), serta tidak memiliki *Foreign Key constraint*. Namun pada database aktual, tabel ini berisi **0 baris**.

---

## 3. Audit Isi Data & Validasi Integritas (Tanpa Rahasia)

### A. Ringkasan Pemilihan yang Ditemukan (`polls`)

| Poll ID | Judul | Slug | Status `is_active` | `expires_at` | Jabatan (`positions`) | Kandidat (`options`) | Token Terpakai / Total | Total `vote_count` |
|---|---|---|---|---|---|---|---|---|
| **9** | `PEMILIHAN FORMATUR PK IMM KAIZEN 2026` | `pemilihan-1782461194` | `true` *(belum ditutup)* | `2026-06-28 19:00:00+07` | `Formatur PK IMM KAIZEN` (ID 9) | 24 (semua memiliki `photo_url`) | **43 / 75** (`32` sisa) | **559** |
| **13** | `test` | `pemilihan-1782502167` | `true` | `0001-01-01 06:42:04` *(zero-value)* | `Ketua Umum` (ID 13) | 15 (`0` foto) | **2 / 50** (`48` sisa) | **26** |

### B. Hasil Pemeriksaan Validasi & Keamanan

1. **Konsistensi Jumlah Suara vs Token Terpakai:**
   - Pada **Poll ID 9**: `43 token terpakai × 13 pilihan formatur = 559 suara`. Jumlah `SUM(options.vote_count)` adalah tepat **`559`**. Data hasil akhir pada `options.vote_count` **100% konsisten** dengan jumlah partisipasi token.
   - Pada **Poll ID 13 (`test`)**: `2 token terpakai × 13 = 26 suara`, sama dengan `SUM(options.vote_count) = 26`.
2. **Deteksi Data Uji Coba:**
   - **Poll ID 13** berjudul `test` dengan `expires_at` tahun `0001` adalah data pengujian, bukan pemilihan historis resmi.
3. **Deteksi Data Yatim (*Orphan Records*):**
   - `positions_without_poll`: `0`
   - `options_without_position`: `0`
   - `tokens_without_poll`: `0`
   - `votes_without_poll`: `0`
4. **Deteksi Duplikasi / File Sampah di Storage Lokal:**
   - Di `backend/public/uploads/` terdapat **50 file** `.jpg`, sedangkan di database hanya ada **24 kandidat** yang mereferensikan `photo_url`. Artinya terdapat **26 file sisa/yatim** (terlihat beberapa ukuran byte identik antara timestamp `1782461186` dan `1782461194`).
5. **Potensi Pengungkapan Pilihan Individual:**
   - Karena `votes` berisi **0 baris**, saat ini **tidak ada** data pilihan individual yang tersimpan maupun tertaut ke `token_id`.
   - Namun `voter_tokens` menyimpan 125 `token_string` dalam bentuk *plaintext*. Jika panitia masih menyimpan catatan pembagian kupon fisik ke pemilih tertentu, token mentah tersebut tetap sensitif dan **tidak boleh** dimigrasikan ke sistem baru sebagai token aktif.
6. **Status Pemilihan Belum Ditutup:**
   - Kedua pemilihan masih memiliki `is_active = true` di database lama meskipun waktu pemilihan (`2026-06-28`) telah terlewati pada waktu audit (`2026-12-02`).

---

## 4. Klasifikasi Data Hasil Audit

| Kategori | Sumber Data di Database Lama | Keterangan & Perlakuan yang Direkomendasikan |
|---|---|---|
| **Data Historis yang Perlu Diarsipkan** | `polls` (ID 9), `positions` (ID 9), `options` (24 baris milik Position 9) + 24 file foto terkait | Pemilihan resmi `PEMILIHAN FORMATUR PK IMM KAIZEN 2026`. Dipetakan ke struktur arsip *read-only* di Supabase. |
| **Data Pendukung Hasil Pemilihan** | `options.vote_count` (ID Position 9, total 559 suara) + agregat `voter_tokens` Poll 9 (`75` diterbitkan, `43` terpakai, `32` sisa) | Disimpan pada `archive_result_snapshots` agar hasil resmi dan tingkat partisipasi tetap akurat tanpa memerlukan tabel `votes` lama. |
| **Data Pribadi dan Sensitif** | `admins` (`username`, hash `password`), `voter_tokens.token_string` (125 token plaintext), kolom `votes.token_id` & `votes.token` | **Tidak dimigrasikan** ke tabel operasional maupun arsip. Hanya diambil angka agregat partisipasi dari `voter_tokens`. |
| **Data Operasional yang Tidak Perlu Dimigrasikan** | `votes` (0 baris), `options.poll_id` (`NULL`), 26 file foto yatim di `./public/uploads/` | Ditinggalkan di backup database lama; tidak dibawa ke Supabase. |
| **Data Membutuhkan Keputusan Pemilik Proyek** | **Poll ID 13 (`test`)** beserta 15 kandidat dan 50 tokennya | Direkomendasikan **tidak dimigrasikan** karena merupakan data uji coba (`PENDING DECISION`). |
