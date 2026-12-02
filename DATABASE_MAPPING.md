# Rencana Pemetaan Database (`DATABASE_MAPPING.md`)

> **Status Dokumen:** `RECOMMENDATION` (Menunggu persetujuan pemilik proyek sebelum eksekusi migrasi)  
> **Sumber:** PostgreSQL Lokal `go-voting`  
> **Tujuan:** Supabase PostgreSQL (Skema Arsip Aplikasi E-Voting Baru)

---

## 1. Prinsip Pemetaan

1. **Tidak Mempertahankan Struktur Lama Secara Mentah:** Kolom warisan seperti `options.poll_id`, duplikasi index `admins`, dan relasi `votes.token_id` dibuang.
2. **Konversi Identitas Primary Key:** `bigint` auto-increment pada database lama dikonversi menjadi `uuid` (`gen_random_uuid()`) pada Supabase, dengan menyimpan `legacy_source_id` (`bigint`) pada `elections` sebagai jejak validasi migrasi.
3. **Imutabilitas & Keamanan Arsip:** Seluruh baris hasil migrasi ditandai `status = 'archived'` dan `is_legacy_archive = true`, sehingga terkunci oleh RLS dan trigger database dari fitur operasional aplikasi baru.
4. **Zero Voter-Choice Linkage:** Tidak ada data `token_string`, `token_id`, maupun baris individual pemilih yang dipetakan ke pilihan kandidat.

---

## 2. Tabel Pemetaan Detail

### A. `polls` → `elections`

| Kolom Sumber (`polls`) | Kolom Tujuan (`elections`) | Transformasi yang Diperlukan | Risiko Kehilangan Informasi | Status Keputusan |
|---|---|---|---|---|
| `id` | `legacy_source_id` (+ generate `id` UUID baru) | Generate `uuid` baru untuk PK; simpan `polls.id` di `legacy_source_id` untuk rekonsiliasi. | Tidak ada. | `RECOMMENDATION` |
| `title` | `title` | Trim whitespace, validasi non-empty. | Tidak ada. | `RECOMMENDATION` |
| `description` | `description` | Salin apa adanya (`NULL` jika kosong). | Tidak ada. | `RECOMMENDATION` |
| `slug` | `slug` | Salin langsung (pastikan unik terhadap `elections.slug`). | Tidak ada. | `RECOMMENDATION` |
| `is_active` | `status` & `archived_at` | Paksa `status = 'archived'`, `is_legacy_archive = true`, `archived_at = now()`. | Status lama `is_active = true` diubah menjadi `archived` karena pemilihan sudah lampau. | `RECOMMENDATION` |
| `expires_at` | `ends_at` | Salin jika valid (`> '1970-01-01'`); jika `0001-01-01` (zero-value), ubah ke `NULL`. | Tidak ada (nilai `0001-01-01` tidak bermakna). | `RECOMMENDATION` |
| `created_at` | `created_at` & `starts_at` | Salin `created_at`; gunakan sebagai perkiraan `starts_at` bila dibutuhkan. | Waktu mulai asli tidak tercatat terpisah di DB lama. | `RECOMMENDATION` |
| — | `result_visibility` | Set default `'after_close'` (atau sesuai kebijakan publikasi arsip). | — | `PENDING DECISION` |
| `updated_at`, `deleted_at` | `updated_at`, `deleted_at` | Salin jika `deleted_at IS NULL` (baris soft-deleted tidak dimigrasikan kecuali diminta). | Tidak ada (saat ini `deleted_at` = 0 baris). | `RECOMMENDATION` |

---

### B. `positions` → `positions`

| Kolom Sumber (`positions`) | Kolom Tujuan (`positions`) | Transformasi yang Diperlukan | Risiko Kehilangan Informasi | Status Keputusan |
|---|---|---|---|---|
| `id` | `id` (UUID baru) | Mapping via `polls.id` → `elections.id`. | Tidak ada. | `RECOMMENDATION` |
| `poll_id` | `election_id` | Lookup UUID `elections` berdasarkan `legacy_source_id`. | Tidak ada. | `RECOMMENDATION` |
| `title` | `title` | Trim whitespace. | Tidak ada. | `RECOMMENDATION` |
| — | `min_choices`, `max_choices` | Untuk Poll ID 9 (Formatur): set `13` dan `13` (terverifikasi dari rasio `559 / 43 = 13`). | Aturan kuota tidak tersimpan di DB lama (sebelumnya hardcoded di kode). | `RECOMMENDATION` |
| — | `sort_order` | Isi berurutan berdasarkan `positions.id ASC`. | Tidak ada. | `RECOMMENDATION` |

---

### C. `options` + File Lokal → `candidates` & `archive_result_snapshots`

| Kolom Sumber (`options`) | Kolom Tujuan | Transformasi yang Diperlukan | Risiko Kehilangan Informasi | Status Keputusan |
|---|---|---|---|---|
| `id` | `candidates.id` (UUID baru) | Generate UUID baru; gunakan mapping sementara untuk mengisi `archive_result_snapshots`. | Tidak ada. | `RECOMMENDATION` |
| `position_id` | `candidates.position_id` | Lookup UUID `positions` hasil mapping. | Tidak ada. | `RECOMMENDATION` |
| `poll_id` | *(Dibuang)* | Tidak dipetakan (seluruh nilai di DB lama `NULL`; sudah terwakili oleh `position_id`). | Tidak ada. | `RECOMMENDATION` |
| `value` | `candidates.name` | Trim whitespace. | Tidak ada. | `RECOMMENDATION` |
| `vision`, `mission` | `candidates.vision`, `candidates.mission` | Salin teks apa adanya. | Tidak ada. | `RECOMMENDATION` |
| `photo_url` + `./public/uploads/*` | `candidates.photo_path` + Supabase Storage | Ambil hanya file yang direferensikan `options.photo_url` (24 file untuk Poll 9; **terverifikasi berformat PNG bermuatan ~172,2 MB meski berekstensi `.jpg`**), validasi MIME, konversi ke **WEBP** (maks 1024px, ~250 KB) saat unggah ke Supabase Storage `candidate-photos/legacy/<election_id>/...`, lalu simpan path barunya tanpa menghapus file asli. | File asli tetap utuh di backup arsip lokal. | `RECOMMENDATION` |
| — | `candidates.candidate_number` | Generate nomor urut `1..N` berdasarkan `options.id ASC` per jabatan. | Nomor urut eksplisit tidak ada di DB lama. | `RECOMMENDATION` |
| `vote_count` | `archive_result_snapshots.final_vote_count` | Salin langsung nilai `vote_count` untuk tiap kandidat ke tabel snapshot arsip. | Tidak ada. | `RECOMMENDATION` |

---

### D. `voter_tokens` → Agregat pada `archive_result_snapshots`

| Kolom Sumber (`voter_tokens`) | Kolom Tujuan | Transformasi yang Diperlukan | Risiko Kehilangan Informasi | Status Keputusan |
|---|---|---|---|---|
| `token_string` | *(TIDAK DIMIGRASIKAN)* | **Dibuang.** Token plaintext lama tidak dibawa ke database baru. | Kode token individual tidak tersimpan di DB baru (tetap ada di backup DB lama). | `CONFIRMED` (Prinsip Privasi) |
| `COUNT(*)` per `poll_id` | `archive_result_snapshots.total_tokens_issued` | Hitung total token per `poll_id` (Poll 9 = `75`). | Tidak ada kehilangan nilai statistik. | `RECOMMENDATION` |
| `COUNT(*) FILTER (WHERE is_used)` | `archive_result_snapshots.total_tokens_used` | Hitung total token terpakai per `poll_id` (Poll 9 = `43`). | Tidak ada kehilangan nilai statistik. | `RECOMMENDATION` |

---

### E. Tabel yang Tidak Dimigrasikan (`admins`, `votes`)

| Tabel Sumber | Alasan Tidak Dimigrasikan | Risiko & Mitigasi | Status Keputusan |
|---|---|---|---|
| `admins` (2 baris) | Berisi kredensial default/lama (`superadmin`, `admin`). Aplikasi baru memakai **Supabase Auth** dengan akun & peran yang dibuat ulang secara aman. | Tidak ada; admin baru didaftarkan ulang di Supabase Auth. | `RECOMMENDATION` |
| `votes` (0 baris) | Tabel kosong karena `DropTable` saat startup di aplikasi lama; kolom `token_id` dan `token` pada skemanya juga melanggar kerahasiaan suara. | Tidak ada kehilangan data karena isi tabel `0` baris, dan hasil akhir sudah utuh di `options.vote_count`. | `CONFIRMED` |

---

## 3. Alasan Pemilihan Struktur Tujuan

1. **Menggunakan `archive_result_snapshots` alih-alih mengisi tabel `votes` secara sintetis:** Karena tabel `votes` lama berisi 0 baris, membuat baris dummy di `votes` hanya untuk menyamakan angka `vote_count` akan menciptakan stempel waktu palsu. Menggunakan `archive_result_snapshots` jauh lebih jujur secara audit (*data provenance*), akurat, dan langsung mendukung tampilan hasil arsip *read-only*.
2. **Menandai `is_legacy_archive = true`:** Membedakan secara tegas arsip yang berasal dari sistem lama dengan pemilihan yang berjalan di sistem baru, sehingga RLS dan UI dapat menampilkan status *Arsip Historis (Read-Only)* dengan jelas.
