# Database Architecture — Desain Supabase PostgreSQL & Migrasi Historis

---

## 1. Prinsip Desain Database

1. **Pemisahan Identitas dan Surat Suara (*Strict Ballot Secrecy*):** Tabel `votes` **tidak boleh** memiliki kolom `user_id`, `voter_id`, maupun `token_id`. Keterkaitan hanya sampai ke `election_id`, `position_id`, dan `candidate_id`.
2. **Integritas Referensial & Transaksional:** Menggunakan *Foreign Key* yang tepat, *Constraint* di level database, dan fungsi PL/pgSQL atomik (`cast_vote`) untuk mencegah *race condition*.
3. **Mendukung Siklus Hidup Arsip & Imutabilitas:** Memisahkan status operasional (`status`), penanda arsip (`archived_at`, `is_legacy_archive`), penghapusan sementara (`deleted_at`), dan anonimisasi (`anonymized_at`).
4. **Pertahanan Berlapis dengan RLS:** Seluruh tabel mengaktifkan **Row Level Security (RLS)**.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    profiles {
        uuid id PK
        text full_name
        text role
        timestamptz created_at
    }

    elections {
        uuid id PK
        text title
        text slug UK
        text description
        text status
        text result_visibility
        boolean is_legacy_archive
        timestamptz starts_at
        timestamptz ends_at
        uuid created_by FK
        timestamptz archived_at
        timestamptz deleted_at
        timestamptz created_at
    }

    positions {
        uuid id PK
        uuid election_id FK
        text title
        int min_choices
        int max_choices
        int sort_order
    }

    candidates {
        uuid id PK
        uuid position_id FK
        int candidate_number
        text name
        text photo_path
        text vision
        text mission
        timestamptz deleted_at
    }

    voter_tokens {
        uuid id PK
        uuid election_id FK
        text token_hash UK
        text token_hint
        boolean is_used
        boolean is_revoked
        timestamptz used_at
        timestamptz anonymized_at
        timestamptz created_at
    }

    voter_eligibility {
        uuid id PK
        uuid election_id FK
        uuid user_id FK
        text voter_identifier
        boolean has_voted
        timestamptz voted_at
        timestamptz anonymized_at
    }

    votes {
        uuid id PK
        uuid election_id FK
        uuid position_id FK
        uuid candidate_id FK
        timestamptz created_at
    }

    archive_result_snapshots {
        uuid id PK
        uuid election_id FK
        uuid position_id FK
        uuid candidate_id FK
        int final_vote_count
        int total_tokens_issued
        int total_tokens_used
        timestamptz snapshotted_at
    }

    announcements {
        uuid id PK
        uuid election_id FK
        text title
        text content
        boolean is_published
        timestamptz archived_at
        timestamptz deleted_at
        uuid created_by FK
        timestamptz created_at
    }

    election_documents {
        uuid id PK
        uuid election_id FK
        text title
        text file_path
        text doc_type
        timestamptz archived_at
        uuid uploaded_by FK
        timestamptz created_at
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK
        text actor_role
        text action
        text entity_type
        uuid entity_id
        jsonb metadata
        timestamptz created_at
    }

    profiles ||--o{ elections : creates
    elections ||--o{ positions : has
    positions ||--o{ candidates : contains
    elections ||--o{ voter_tokens : issues
    elections ||--o{ voter_eligibility : registers
    profiles ||--o{ voter_eligibility : maps
    elections ||--o{ votes : collects
    positions ||--o{ votes : receives
    candidates ||--o{ votes : chosen_in
    elections ||--o{ archive_result_snapshots : summarizes
    positions ||--o{ archive_result_snapshots : summarizes
    candidates ||--o{ archive_result_snapshots : summarizes
    elections ||--o{ announcements : publishes
    elections ||--o{ election_documents : stores
    profiles ||--o{ audit_logs : triggers
```

> **Catatan:** Tabel `voter_tokens` digunakan untuk mode token bilik suara, sedangkan `voter_eligibility` digunakan untuk mode pemilih terdaftar (DPT). Implementasi akhir mengikuti keputusan pada `PENDING DECISION` metode autentikasi pemilih.

---

## 3. Struktur Tabel Detail

### 3.1 `profiles`
Menyimpan peran dan profil pengguna yang terautentikasi di `auth.users`.
- `id` (`uuid`, **PK**, **FK** → `auth.users.id` `ON DELETE CASCADE`)
- `full_name` (`text`, `NOT NULL`)
- `role` (`text`, `NOT NULL`, `CHECK (role IN ('super_admin', 'election_admin', 'auditor', 'voter'))`, default `'voter'`)
- `created_at` (`timestamptz`, `NOT NULL`, default `now()`)
- `updated_at` (`timestamptz`, `NOT NULL`, default `now()`)

### 3.2 `elections`
Menyimpan data utama acara pemilihan (aktif maupun arsip).
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `title` (`text`, `NOT NULL`)
- `slug` (`text`, **UNIQUE**, `NOT NULL`)
- `description` (`text`)
- `status` (`text`, `NOT NULL`, `CHECK (status IN ('draft', 'scheduled', 'active', 'closed', 'archived'))`, default `'draft'`)
- `result_visibility` (`text`, `NOT NULL`, `CHECK (result_visibility IN ('hidden', 'live', 'after_close'))`, default `'after_close'`)
- `is_legacy_archive` (`boolean`, `NOT NULL`, default `false` — menandai data hasil migrasi historis dari DB lama)
- `legacy_source_id` (`bigint`, `NULL` — referensi ID `polls` lama untuk validasi migrasi)
- `starts_at` (`timestamptz`)
- `ends_at` (`timestamptz`)
- `created_by` (`uuid`, **FK** → `profiles.id`)
- `archived_at` (`timestamptz`, `NULL`)
- `deleted_at` (`timestamptz`, `NULL`)
- `created_at` (`timestamptz`, `NOT NULL`, default `now()`)
- `updated_at` (`timestamptz`, `NOT NULL`, default `now()`)
- **Constraint:** `CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)`

### 3.3 `positions`
Menyimpan daftar jabatan dalam suatu pemilihan beserta aturan jumlah pilihan.
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `election_id` (`uuid`, **FK** → `elections.id` `ON DELETE CASCADE`, `NOT NULL`)
- `title` (`text`, `NOT NULL`)
- `min_choices` (`integer`, `NOT NULL`, default `1`, `CHECK (min_choices >= 1)`)
- `max_choices` (`integer`, `NOT NULL`, default `1`, `CHECK (max_choices >= min_choices)`)
- `sort_order` (`integer`, `NOT NULL`, default `0`)

### 3.4 `candidates`
Menyimpan data kandidat untuk tiap jabatan.
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `position_id` (`uuid`, **FK** → `positions.id` `ON DELETE CASCADE`, `NOT NULL`)
- `candidate_number` (`integer`, `NOT NULL`)
- `name` (`text`, `NOT NULL`)
- `photo_path` (`text`, `NULL` — path objek di Supabase Storage, bukan Base64)
- `vision` (`text`)
- `mission` (`text`)
- `deleted_at` (`timestamptz`, `NULL`)
- `created_at` (`timestamptz`, `NOT NULL`, default `now()`)
- **Constraint:** `UNIQUE (position_id, candidate_number)` (untuk baris dengan `deleted_at IS NULL`)

### 3.5 `voter_tokens`
Menyimpan token hak pilih sekali pakai dalam bentuk hash (untuk mode bilik suara).
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `election_id` (`uuid`, **FK** → `elections.id` `ON DELETE CASCADE`, `NOT NULL`)
- `token_hash` (`text`, **UNIQUE**, `NOT NULL` — SHA-256 dari token + pepper)
- `token_hint` (`text`, `NOT NULL` — misal 4 karakter terakhir untuk referensi cetak/pencabutan)
- `is_used` (`boolean`, `NOT NULL`, default `false`)
- `is_revoked` (`boolean`, `NOT NULL`, default `false`)
- `used_at` (`timestamptz`, `NULL`)
- `anonymized_at` (`timestamptz`, `NULL`)
- `created_at` (`timestamptz`, `NOT NULL`, default `now()`)

### 3.6 `voter_eligibility`
Menyimpan daftar pemilih terdaftar (jika menggunakan mode akun/DPT).
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `election_id` (`uuid`, **FK** → `elections.id` `ON DELETE CASCADE`, `NOT NULL`)
- `user_id` (`uuid`, **FK** → `profiles.id`, `NULL`)
- `voter_identifier` (`text`, `NULL` — misal NIM/email terenkripsi/terindeks sebelum anonimisasi)
- `has_voted` (`boolean`, `NOT NULL`, default `false`)
- `voted_at` (`timestamptz`, `NULL`)
- `anonymized_at` (`timestamptz`, `NULL`)
- **Constraint:** `UNIQUE (election_id, user_id)`

### 3.7 `votes` (Kotak Suara Anonim)
Menyimpan surat suara sah. **Dilarang keras menyimpan identitas pemilih/token di tabel ini.**
- `id` (`uuid`, **PK**, default `gen_random_uuid()`)
- `election_id` (`uuid`, **FK** → `elections.id` `ON DELETE RESTRICT`, `NOT NULL`)
- `position_id` (`uuid`, **FK** → `positions.id` `ON DELETE RESTRICT`, `NOT NULL`)
- `candidate_id` (`uuid`, **FK** → `candidates.id` `ON DELETE RESTRICT`, `NOT NULL`)
- `created_at` (`timestamptz`, `NOT NULL`, default `date_trunc('minute', now())`)

### 3.8 `archive_result_snapshots` (`RECOMMENDATION`)
Menyimpan rekapitulasi hasil akhir resmi yang bersifat **read-only**, digunakan untuk:
- Menyimpan hasil akhir pemilihan historis yang dimigrasikan dari database lama (di mana tabel `votes` lama mungkin kosong akibat `DropTable(&models.Vote{})`, sedangkan rekapitulasi tersimpan di `options.vote_count` dan statistik `voter_tokens`).
- Menjaga konsistensi arsip hasil pemilihan baru setelah data pemilih/token dianonimisasi.
- Kolom: `id` (`uuid`, PK), `election_id` (FK), `position_id` (FK), `candidate_id` (FK), `final_vote_count` (`int`), `total_tokens_issued` (`int`), `total_tokens_used` (`int`), `snapshotted_at` (`timestamptz`).

### 3.9 `announcements`, `election_documents`, & `audit_logs`
- `announcements`: `id`, `election_id` (FK nullable), `title`, `content`, `is_published`, `archived_at`, `deleted_at`, `created_by`, `created_at`.
- `election_documents`: `id`, `election_id` (FK), `title`, `file_path`, `doc_type` (`sk`, `berita_acara`, `laporan`, `lainnya`), `archived_at`, `uploaded_by`, `created_at`.
- `audit_logs`: `id`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `metadata` (`jsonb`), `created_at`.

---

## 4. Strategi Indexing

| Tabel | Index | Tujuan |
|---|---|---|
| `elections` | `idx_elections_slug` (`slug`), `idx_elections_status_active` (`status`) WHERE `deleted_at IS NULL` | Lookup cepat halaman publik & filter dashboard/arsip. |
| `positions` | `idx_positions_election_order` (`election_id`, `sort_order`) | Memuat daftar jabatan terurut. |
| `candidates` | `idx_candidates_position` (`position_id`) WHERE `deleted_at IS NULL` | Memuat kandidat per jabatan. |
| `voter_tokens` | `idx_voter_tokens_lookup` (`election_id`, `token_hash`), `idx_voter_tokens_stats` (`election_id`, `is_used`, `is_revoked`) | Verifikasi token cepat & hitung statistik partisipasi. |
| `votes` | `idx_votes_tally` (`election_id`, `position_id`, `candidate_id`) | Agregasi hasil penghitungan suara (*covering index*). |
| `archive_result_snapshots` | `idx_snapshots_election` (`election_id`, `position_id`) | Pembacaan cepat hasil arsip historis. |
| `audit_logs` | `idx_audit_logs_created` (`created_at DESC`), `idx_audit_logs_entity` (`entity_type`, `entity_id`) | Penelusuran riwayat audit kronologis. |

---

## 5. Kebijakan Row Level Security (RLS)

Seluruh tabel wajib mengaktifkan `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`.

| Tabel | `SELECT` | `INSERT` / `UPDATE` / `DELETE` |
|---|---|---|
| `profiles` | Pengguna membaca profil sendiri; `super_admin` membaca semua. | Hanya `super_admin` ubah `role`; pengguna ubah `full_name` sendiri. |
| `elections`, `positions`, `candidates` | Publik baca pemilihan non-`draft` & `deleted_at IS NULL`; Admin baca semua. | Hanya `super_admin` & `election_admin`, **dengan blokir `UPDATE`/`DELETE` jika `status = 'archived'`**. |
| `voter_tokens`, `voter_eligibility` | **Ditolak** untuk publik/anonim; Admin & Auditor hanya melihat statistik/status tanpa token mentah. | Hanya Admin berwenang; perubahan `is_used`/`has_voted` hanya via RPC `cast_vote`. |
| `votes` | **Ditolak untuk akses langsung klien.** Hasil dibaca melalui RPC `get_election_results`. | **Ditolak langsung** untuk semua user termasuk Admin; insert hanya via RPC `cast_vote`. |
| `archive_result_snapshots` | Mengikuti `result_visibility` pemilihan terkait (publik jika diizinkan, atau Admin/Auditor). | **Ditolak** untuk semua fitur operasional aplikasi (hanya diisi oleh proses penutupan/arsip atau skrip migrasi terotorisasi). |
| `announcements` | Publik baca `is_published = true` & `deleted_at IS NULL`; Admin baca semua. | Hanya `super_admin` & `election_admin` (blokir ubah jika `archived_at IS NOT NULL`). |
| `audit_logs` | Hanya `super_admin` & `auditor`. | Insert hanya dari server (`service_role` / trigger); **`UPDATE` dan `DELETE` ditolak untuk semua pihak**. |

---

## 6. Database Functions & Triggers

### 6.1 Fungsi Atomik `cast_vote(...)` (`SECURITY DEFINER`)
1. Mengunci baris `elections` dan memastikan `status = 'active'`, `deleted_at IS NULL`, serta `now()` berada di antara `starts_at` dan `ends_at`.
2. Mengunci baris `voter_tokens` atau `voter_eligibility` dengan `SELECT ... FOR UPDATE`.
3. Memastikan hak pilih belum digunakan dan tidak dicabut (`is_used = false`, `is_revoked = false`).
4. Memvalidasi seluruh input pilihan (`min_choices <= jumlah <= max_choices`, tidak ada duplikasi `candidate_id`, dan kepemilikan `candidate -> position -> election` valid).
5. Menandai hak pilih telah digunakan (`is_used = true`, `used_at = now()`).
6. Menyisipkan baris ke `votes` **tanpa** menyertakan identitas pemilih/token.

### 6.2 Fungsi Agregasi `get_election_results(p_election_id uuid)` (`SECURITY DEFINER`)
Mengambil hasil dari `archive_result_snapshots` apabila pemilihan berstatus `archived` dan memiliki snapshot (termasuk arsip historis migrasi), atau menghitung langsung `COUNT(*) FROM votes` untuk pemilihan aktif/baru—setelah memverifikasi `result_visibility` dan peran pemanggil.

### 6.3 Trigger Imutabilitas Arsip & Audit Log
- **Trigger `audit_logs`:** `BEFORE UPDATE OR DELETE` selalu membangkitkan exception (`Audit logs are immutable`).
- **Trigger `elections` / `archive_result_snapshots`:** Mencegah modifikasi baris yang sudah berstatus `archived` (`is_legacy_archive = true` atau `archived_at IS NOT NULL`) melalui operasi aplikasi normal.

---

## 7. Migrasi Database & Arsip Historis (`RECOMMENDATION`)

Bagian ini mengatur pemanfaatan database PostgreSQL dari aplikasi lama sebagai **sumber data historis** ke database Supabase baru.

### A. Klasifikasi & Pemetaan Tabel Lama ke Struktur Baru

Berdasarkan audit terhadap `backend/internal/models/poll.go`:

| Tabel Lama (PostgreSQL) | Klasifikasi Data | Keputusan Migrasi & Pemetaan ke Supabase | Perlindungan Privasi & Integritas |
|---|---|---|---|
| `admins` | Kredensial Operasional Lama | **TIDAK DIMIGRASIKAN.** Akun pengelola baru dibuat ulang melalui Supabase Auth. | Menghindari terbawanya akun default lama (`superadmin`/`admin`). |
| `polls` | Data Historis Utama | Dipetakan ke `elections` dengan `status = 'archived'`, `is_legacy_archive = true`, `archived_at = now()`, dan `legacy_source_id = polls.id`. | Dikunci *read-only* oleh RLS & trigger. |
| `positions` | Data Historis Struktur | Dipetakan ke `positions` milik `election_id` terkait. `min_choices`/`max_choices` diisi sesuai metadata historis (misal 13 untuk formatur atau 1). | Tidak dapat diubah pasca-migrasi. |
| `options` (+ file `./public/uploads/`) | Data Historis Kandidat & Skor | Dipetakan ke `candidates` (`name <- value`, `vision`, `mission`). Foto yang masih ada di `./public/uploads/` diunggah ke **Supabase Storage** dan dicatat di `photo_path`. Skor `vote_count` dipetakan ke `archive_result_snapshots.final_vote_count`. | Validasi tipe file & sanitasi teks sebelum unggah. |
| `voter_tokens` | **Data Sensitif Pemilih** | **TIDAK DIMIGRASIKAN dalam bentuk token aktif.** Hanya diambil **angka agregat** (`COUNT(*)` total token & `COUNT(*) WHERE is_used = true`) ke `archive_result_snapshots`. | Mencegah token lama dipakai ulang atau dihubungkan ke suara. |
| `votes` | **Data Sensitif Pilihan** | **Terverifikasi 0 baris** pada audit database lokal (`DATABASE_AUDIT.md`). Tidak perlu dimigrasikan; hasil akhir yang terverifikasi konsisten diambil dari `options.vote_count` ke `archive_result_snapshots`. | **Menjamin 0% relasi antara identitas/token pemilih dan pilihan individual.** |

> **Referensi Audit Terverifikasi:** Rincian struktur aktual database lama, konsistensi angka suara (`559` suara = `43 × 13` untuk Poll ID 9), tabel pemetaan kolom, dan rencana 10 tahapan eksekusi tersedia pada [DATABASE_AUDIT.md](./DATABASE_AUDIT.md), [DATABASE_MAPPING.md](./DATABASE_MAPPING.md), dan [MIGRATION_PLAN.md](./MIGRATION_PLAN.md).

### B. Sepuluh Tahapan Migrasi Data Historis

1. **Audit Database PostgreSQL Lama:** Inspeksi kondisi aktual tabel, jumlah baris, data *soft-deleted* GORM (`deleted_at IS NOT NULL`), dan ketersediaan file foto di `./public/uploads/`.
2. **Identifikasi Tabel & Relasi:** Verifikasi konsistensi relasi `polls -> positions -> options` dan deteksi record yatim (*orphan records*, misalnya akibat bug `ResetDatabase` lama).
3. **Klasifikasikan Data Historis & Sensitif:** Pisahkan data publik/historis (`polls`, `positions`, `options`, foto) dari data sensitif (`admins`, `voter_tokens`, kolom `token_id` di `votes`).
4. **Tentukan Struktur Tabel Arsip Baru:** Siapkan tabel `elections` (`is_legacy_archive`), `positions`, `candidates`, dan `archive_result_snapshots` beserta kebijakan RLS-nya di Supabase.
5. **Buat Pemetaan Data Lama ke Struktur Baru:** Definisikan skrip transformasi & validasi tipe data (termasuk konversi `uint` ID lama ke `uuid` baru dengan tabel pemetaan sementara saat migrasi).
6. **Lakukan Migrasi Percobaan (*Dry Run*):** Jalankan migrasi pada proyek/environment *staging* Supabase menggunakan salinan dump database lama.
7. **Validasi Jumlah Record & Konsistensi Data:** Bandingkan jumlah pemilihan, jabatan, kandidat, serta pastikan total `final_vote_count` konsisten dengan agregat partisipasi historis.
8. **Verifikasi Integritas serta Privasi Data:** Pastikan tidak ada satu pun kolom `token_id`, `token_string`, maupun hash token lama yang terhubung ke pilihan kandidat; uji bahwa RLS menolak modifikasi arsip.
9. **Aktifkan Akses Arsip:** Buka tampilan arsip historis di aplikasi baru sesuai kebijakan visibilitas dan hak akses peran.
10. **Simpan Backup Database Lama:** Simpan dump PostgreSQL lama dan arsip file lokal secara terenkripsi sebagai sumber pemulihan hingga seluruh verifikasi tuntas dan masa retensi berakhir.

> **`PENDING DECISION`**: Metode migrasi (skrip ETL sekali jalan vs impor JSON tervalidasi), cakupan pemilihan lama yang dimigrasikan (semua atau hanya yang berstatus selesai/non-uji-coba), serta durasi retensi backup database lama menunggu persetujuan pemilik proyek.
