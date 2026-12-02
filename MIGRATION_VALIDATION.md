# Validasi Staging & Audit Foto Migrasi Historis (`MIGRATION_VALIDATION.md`)

> **Status:** `PASSED` (Staging Extraction & Validation — *Belum di-import ke Supabase*)  
> **Status Keputusan:** `RECOMMENDATION` (Menunggu persetujuan final M-01 s.d. M-05)  
> **Tanggal Ekstraksi:** 2 Desember 2026 (`2026-12-02T13:24:53Z`)

---

## 1. Lokasi Skrip ETL & File Staging

| Artefak | Path Relatif | Deskripsi |
|---|---|---|
| **Skrip ETL Read-Only** | `migration-staging/scripts/extract_legacy_poll.ps1` | Skrip PowerShell + PostgreSQL (`default_transaction_read_only=on`) untuk mengekstrak Poll ID 9 tanpa mengubah DB lama. |
| **Staging Election** | `migration-staging/staging/election.json` | Data pemilihan Poll ID 9 (`PEMILIHAN FORMATUR PK IMM KAIZEN 2026`). |
| **Staging Positions** | `migration-staging/staging/positions.json` | 1 jabatan (`Formatur PK IMM KAIZEN`, `min_choices=13`, `max_choices=13`). |
| **Staging Candidates** | `migration-staging/staging/candidates.json` | 24 kandidat beserta hasil audit file foto masing-masing. |
| **Staging Results** | `migration-staging/staging/results.json` | Statistik partisipasi token (`75` terbit, `43` terpakai, `32` sisa) & rekap suara per kandidat (`559` suara). |
| **Manifest Migrasi** | `migration-staging/staging/migration_manifest.json` | Ringkasan sumber, waktu ekstraksi, hitungan record, dan hasil validasi otomatis. |

---

## 2. Hasil Validasi Integritas & Privasi Staging

Seluruh pemeriksaan otomatis pada `migration_manifest.json` berstatus **`PASSED`**:

| Pemeriksaan | Hasil Aktual | Target | Status |
|---|---|---|---|
| **Jumlah Pemilihan (`elections`)** | `1` (Poll ID `9`) | `1` | `PASSED` |
| **Jumlah Jabatan (`positions`)** | `1` (Position ID `9`) | `1` | `PASSED` |
| **Jumlah Kandidat (`candidates`)** | `24` | `24` | `PASSED` |
| **Kandidat Tanpa Relasi Posisi** | `0` | `0` | `PASSED` |
| **Duplikasi `legacy_option_id`** | `0` | `0` | `PASSED` |
| **Duplikasi Nama Kandidat per Posisi** | `0` | `0` | `PASSED` |
| **Konsistensi Partisipasi & Total Suara** | `43 token terpakai × 13 = 559` (`SUM(vote_count) = 559`) | Konsisten 100% | `PASSED` |
| **Kebocoran Token Plaintext (`VOTE-...`)** | `false` (`0` ditemukan) | `false` | `PASSED` |
| **Kebocoran Hash Kredensial (`bcrypt`)** | `false` (`0` ditemukan) | `false` | `PASSED` |
| **Referensi ID Sumber** | Seluruh record memiliki `legacy_poll_id` / `legacy_position_id` / `legacy_option_id` | 100% | `PASSED` |

---

## 3. Hasil Audit Foto Kandidat (Poll ID 9)

- **Ketersediaan File:** Seluruh **24 dari 24 kandidat** memiliki `photo_url` yang cocok dengan file fisik di `backend/public/uploads/` (`missing_photo_files = 0`).
- **Total Ukuran Asli:** **`172,2 MB`** (rata-rata ~7,18 MB/file; berkisar antara ~4,56 MB hingga ~11,19 MB).
- **Temuan Format Sebenarnya (*Magic Bytes*):**
  - Seluruh **24 file** memiliki ekstensi `.jpg` pada nama filenya (karena backend Go lama menyimpan seluruh unggahan dengan ekstensi `.jpg`), namun pemeriksaan *magic bytes* membuktikan **24 dari 24 file sebenarnya berformat `PNG`** (`89 50 4E 47`).
- **Rekomendasi Optimasi (`RECOMMENDATION` — M-03):**
  - Konversi ke format **`WEBP`** (lebar maks `1024 px`, target ukuran `<= 250 KB` per file) sebelum diunggah ke Supabase Storage.
  - Estimasi ukuran total setelah optimasi: **~4–6 MB** (penghematan >95% dari `172,2 MB`), sementara **24 file PNG asli tetap dipertahankan utuh** pada backup lokal tanpa dihapus atau ditimpa.
