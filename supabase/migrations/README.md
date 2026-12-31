# Strategi Database Migrations (Supabase PostgreSQL)

Folder ini disiapkan sebagai pusat manajemen skema database menggunakan **Supabase CLI Migrations** (`supabase/migrations/<timestamp>_<name>.sql`).

## Prinsip & Aturan Eksekusi

1. **Source of Truth Terversi:** Seluruh perubahan skema (`CREATE TABLE`, `ALTER TABLE`, `RLS Policies`, `Triggers`, dan `RPC Functions`) wajib ditulis dalam file migrasi SQL bernomor urut di folder ini, bukan diubah manual melalui dashboard produksi.
2. **Pemisahan Environment:**
   - **Lokal / Staging:** Setiap migrasi diuji terlebih dahulu di proyek Supabase Staging atau lokal (`supabase start` / `supabase db reset`).
   - **Production:** Dilarang menjalankan migrasi ke Supabase Production sebelum:
     - Seluruh keputusan Gate 0 (`PD-01` s.d. `PD-07`) disetujui.
     - Rancangan keamanan & RLS ditinjau.
     - Mendapat persetujuan eksplisit pemilik proyek.
3. **Isolasi Database Lama:**
   - Database PostgreSQL lama (`go-voting`) **tidak pernah** dihubungkan ke skema migrasi ini.
   - Migrasi arsip historis (`is_legacy_archive = true`) merupakan tahap terpisah setelah skema inti dan sistem arsip siap.
4. **Type Generation:**
   - Setelah migrasi diterapkan di staging/lokal, jalankan `npx supabase gen types typescript --project-id <ref> > src/types/database.ts` untuk menyinkronkan tipe TypeScript.

## Urutan File Migrasi yang Direncanakan (Belum Dieksekusi)

1. `0001_core_schema.sql` — Tabel `profiles`, `elections`, `positions`, `candidates`, `announcements`, `election_documents`, `audit_logs`, beserta index.
2. `0002_voter_eligibility_and_votes.sql` — Tabel `voter_tokens` / `voter_eligibility` (sesuai keputusan `PD-01`), `votes` (tanpa identitas pemilih), dan `archive_result_snapshots`.
3. `0003_rls_and_immutability.sql` — Pengaktifan RLS seluruh tabel dan trigger imutabilitas `audit_logs` & arsip.
4. `0004_voting_rpc.sql` — Fungsi atomik `cast_vote()` (`SECURITY DEFINER` + `FOR UPDATE`) dan `get_election_results()`.
5. `0005_security_hardening.sql` — Hak akses minimum untuk role klien, penguncian suara/token/kandidat/arsip, visibilitas hasil di database, dan penghitung percobaan. Terapkan sebelum merilis aplikasi yang memakainya.
