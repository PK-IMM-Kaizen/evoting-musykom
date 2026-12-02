# Implementation Roadmap — Peta Jalan Pengembangan & Migrasi Historis

---

## 1. Prasyarat Sebelum Memulai Implementasi (*Gate 0*)

Sesuai prinsip **"Dokumentasi terlebih dahulu, keputusan disepakati, kemudian pembangunan aplikasi dimulai"**, item `PENDING DECISION` berikut wajib dikonfirmasi sebelum Fase 1 dan Fase Migrasi dieksekusi:

| ID | Keputusan yang Menunggu Persetujuan | Opsi yang Tersedia | Dampak Teknis |
|---|---|---|---|
| **PD-01** | **Metode Autentikasi Pemilih Utama** | (A) Token sekali pakai bilik suara; (B) Akun pemilih terdaftar (DPT); (C) Hibrida per pemilihan. | Menentukan tabel aktif (`voter_tokens` vs `voter_eligibility`) dan alur login pemilih. |
| **PD-02** | **Identitas Visual & Branding** | (A) Khusus organisasi/acara tertentu (seperti Musykom); (B) Netral / dapat dikonfigurasi. | Menentukan palet warna, logo, dan nama aplikasi di `UI-UX.md`. |
| **PD-03** | **Kebijakan Visibilitas Hasil Default** | `hidden`, `live`, atau `after_close` (atau dapat dipilih per pemilihan). | Menentukan akses default pada `/results/[slug]` dan `get_election_results`. |
| **PD-04** | **Aturan Pilihan per Jabatan** | Tetap wajib 13 kandidat (formatur) atau dinamis (`min_choices`–`max_choices`) per jabatan. | Menentukan skema tabel `positions` dan validasi `cast_vote()`. |
| **PD-05** | **Kebijakan Retensi & Anonimisasi** | Durasi tunggu *soft delete* (misal 30 hari) dan durasi retensi PII pemilih sebelum anonimisasi (misal 90 hari). | Menentukan jadwal/prosedur arsip dan retensi data. |
| **PD-06** | **Kebutuhan Peran Auditor & Pengumuman** | Termasuk di rilis awal (MVP) atau ditunda ke fase lanjutan. | Menentukan ruang lingkup Fase 2 & Fase 4. |
| **PD-07** | **Migrasi Database & Arsip Historis (`RECOMMENDATION`)** | Metode migrasi (ETL sekali jalan vs impor tervalidasi), cakupan data lama yang dipindahkan, dan durasi penyimpanan backup database lama. | Menentukan pelaksanaan Fase 4B (Migrasi Data Historis). |

---

## 2. Tahapan Pengembangan & Prioritas Fitur

### Fase 1 — Fondasi Proyek, Auth, & Database Core (`Prioritas: P0 / Kritis`)
- **Tujuan:** Menyiapkan proyek Next.js + TypeScript + Tailwind CSS, koneksi Supabase, skema database inti, dan sistem autentikasi yang aman.
- **Pekerjaan Utama:**
  1. Inisialisasi repository Next.js (App Router, TypeScript strict, Tailwind CSS) dan setup environment variables Vercel/Supabase.
  2. Migrasi SQL skema inti (`profiles`, `elections`, `positions`, `candidates`, `voter_tokens`/`voter_eligibility`, `votes`, `archive_result_snapshots`, `audit_logs`).
  3. Implementasi fungsi PostgreSQL `cast_vote()`, `get_election_results()`, trigger imutabilitas arsip & audit log, serta kebijakan RLS pada seluruh tabel.
  4. Konfigurasi Supabase Storage bucket untuk foto kandidat dan arsip dokumen.
  5. Implementasi halaman `/login`, middleware sesi `@supabase/ssr`, dan layout dasar Admin (`/dashboard`, `/settings`).
- **Milestone M1:** Admin dapat login aman via Supabase Auth, sesi terverifikasi server-side, dan skema database lolos uji isolasi RLS.

### Fase 2 — Manajemen Pemilihan, Kandidat, & Pemilih/Token (`Prioritas: P0 / Kritis`)
- **Tujuan:** Menyediakan seluruh alat persiapan pemilihan bagi panitia.
- **Pekerjaan Utama:**
  1. CRUD Pemilihan (`/elections`, `/elections/[id]`) dengan manajemen status (`draft` → `scheduled` → `active` → `closed`).
  2. CRUD Jabatan (konfigurasi `min_choices`, `max_choices`) dan Kandidat (upload foto ke Supabase Storage).
  3. Generasi batch token kriptografis (disimpan sebagai SHA-256 hash) atau manajemen DPT sesuai **PD-01**, fitur *revoke*, dan halaman cetak kupon (`/elections/[id]/print`).
  4. Pencatatan otomatis ke `audit_logs` untuk setiap mutasi admin.
- **Milestone M2:** Panitia dapat menyiapkan acara pemilihan lengkap dari `draft` hingga siap digunakan memilih, beserta kupon cetak.

### Fase 3 — Bilik Suara, Konfirmasi, & Hasil Pemilihan (`Prioritas: P0 / Kritis`)
- **Tujuan:** Menghadirkan alur pemungutan suara yang aman, transparan, dan nyaman bagi pemilih.
- **Pekerjaan Utama:**
  1. Halaman publik (`/`, `/elections/[slug]`) untuk informasi pemilihan dan profil kandidat.
  2. Halaman bilik suara (`/vote/[slug]`) lengkap dengan *rate limiting*, validasi jadwal/status, modal visi-misi responsif, dan **layar Konfirmasi Suara**.
  3. Integrasi pemanggilan RPC `cast_vote()` dan layar bukti selesai memilih.
  4. Halaman hasil (`/results/[slug]`) dengan kontrol `result_visibility` dan fitur ekspor CSV aman (anti-CSV injection).
- **Milestone M3:** Alur pemilihan *end-to-end* selesai dan teruji terhadap skenario *double voting* konkuren.

### Fase 4A — Sistem Arsip, Pengumuman, & Audit Viewer (`Prioritas: P1 / Tinggi`)
- **Tujuan:** Melengkapi tata kelola pasca-pemilihan, komunikasi publik, dan akuntabilitas.
- **Pekerjaan Utama:**
  1. Halaman Manajemen Arsip (`/archives`): fitur Archive/Unarchive, Soft Delete, Restore, Anonimisasi pasca-retensi, dan Hard Delete (khusus Super Admin dengan konfirmasi ganda), serta penegakan mode *read-only* pada arsip.
  2. Manajemen Pengumuman (`/admin/announcements` & `/announcements`) serta arsip dokumen pemilihan (`election_documents`).
  3. Halaman peninjauan Audit Log (`/audit-logs`) dengan filter dan pencarian.
- **Milestone M4A:** Siklus hidup data lengkap (aktif → tutup → arsip → anonimisasi/hapus aman) beroperasi sesuai kebijakan.

### Fase 4B — Migrasi Data Historis dari Database Lama (`Prioritas: P1 / Sesuai Persetujuan PD-07`)
- **Tujuan:** Memanfaatkan database PostgreSQL lama sebagai sumber data historis tervalidasi untuk fitur arsip aplikasi baru.
- **Urutan 10 Tahapan:**
  1. Audit database PostgreSQL lama (cek jumlah baris, soft delete, & file `./public/uploads/`).
  2. Identifikasi tabel, relasi, dan deteksi record yatim.
  3. Klasifikasikan data historis (`polls`, `positions`, `options`, foto) vs data sensitif (`admins`, `voter_tokens`, `votes.token_id`).
  4. Verifikasi kesiapan tabel arsip Supabase (`elections`, `positions`, `candidates`, `archive_result_snapshots`).
  5. Susun pemetaan data lama ke struktur baru (tanpa membawa `token_id`/token mentah ke pilihan suara).
  6. Jalankan migrasi percobaan (*dry run*) di environment staging.
  7. Validasi jumlah record dan konsistensi angka suara/partisipasi.
  8. Verifikasi integritas, imutabilitas RLS, dan privasi data (0% korelasi pemilih-pilihan).
  9. Aktifkan akses arsip historis di aplikasi baru.
  10. Simpan backup database lama sesuai kebijakan retensi sebagai sumber pemulihan.
- **Milestone M4B:** Data historis tampil di modul arsip secara *read-only*, tervalidasi, dan aman secara privasi.

### Fase 5 — Pengujian Keamanan, Uji Beban, & Persiapan Produksi (`Prioritas: P0 / Kritis Sebelum Rilis`)
- **Tujuan:** Memverifikasi keandalan sistem sebelum digunakan pada pemilihan nyata.
- **Pekerjaan Utama:**
  1. Uji *race condition* (pengiriman suara paralel dengan token yang sama).
  2. Verifikasi audit *ballot secrecy* (memastikan tidak ada jalur query/log yang menghubungkan pemilih ke kandidat, termasuk pada data arsip hasil migrasi).
  3. Uji responsivitas lintas perangkat dan uji cetak kupon.
  4. Pengaturan backup/PITR Supabase, konfigurasi domain & HTTPS Vercel, dan peninjauan keamanan independen (jika diperlukan organisasi).
- **Milestone M5:** Aplikasi siap rilis produksi (*Production Go-Live*).

---

## 3. Diagram Ketergantungan Pekerjaan

```mermaid
flowchart LR
    G0["Gate 0: Konfirmasi Pending Decisions (PD-01..PD-07)"] --> F1["Fase 1: Fondasi, Auth & DB/RLS"]
    F1 --> F2["Fase 2: Manajemen Pemilihan, Kandidat & Token/DPT"]
    F2 --> F3["Fase 3: Bilik Suara, Konfirmasi & Hasil"]
    F1 --> F4A["Fase 4A: Sistem Arsip, Pengumuman & Audit Viewer"]
    F4A --> F4B["Fase 4B: Migrasi Data Historis (10 Tahap)"]
    F3 --> F5["Fase 5: Uji Keamanan, Konkurensi & Go-Live"]
    F4B --> F5
```

---

## 4. Urutan Implementasi yang Disarankan untuk Tim / AI Coding Agent

1. Selesaikan **Gate 0** (konfirmasi seluruh `PENDING DECISION`, termasuk **PD-07** terkait migrasi historis).
2. Bangun **skema SQL, fungsi RPC (`cast_vote`), trigger imutabilitas arsip, dan RLS** terlebih dahulu di Supabase sebelum membuat UI formulir.
3. Generate **TypeScript types** langsung dari skema Supabase agar tidak ada ketidaksinkronan nama field seperti pada proyek lama.
4. Bangun modul admin inti (Auth → Pemilihan → Kandidat → Token/DPT) lalu modul pemilih (Bilik Suara → Konfirmasi → Hasil).
5. Lengkapi modul Arsip, Pengumuman, Audit Log, serta jalankan **10 tahapan migrasi data historis** (jika disetujui), lalu tutup dengan rangkaian pengujian keamanan dan konkurensi sebelum deployment final.
