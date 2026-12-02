# Dokumentasi Pengembangan Aplikasi E-Voting Baru

> **Status Proyek:** Implementasi Inti & Arsip Historis Aktif (Next.js + Supabase)  
> **Referensi Sistem Lama:** Repository `go-voting` (Nuxt 4 + Go/Gin + PostgreSQL)  
> **Target Sistem Baru:** Full Stack Next.js (TypeScript) + Tailwind CSS + Supabase + Vercel

---

## 1. Ringkasan Proyek

Dokumen ini merupakan landasan analisis, perancangan produk, arsitektur sistem, desain database, keamanan, UI/UX, migrasi data historis, serta peta jalan pengembangan untuk membangun **aplikasi E-Voting versi baru dari nol**.

Aplikasi lama (`go-voting`) telah diaudit secara menyeluruh pada sisi backend, frontend, skema database, dan alur pengguna untuk memahami proses bisnis yang berjalan serta mengidentifikasi celah keamanan, bug fungsional, dan keterbatasan arsitektur. Hasil audit tersebut digunakan sebagai referensi—bukan untuk memigrasikan source code secara langsung—guna merancang sistem baru yang aman, terukur (*scalable*), mudah dipelihara, dan siap diaudit.

Database PostgreSQL dari aplikasi lama hanya dimanfaatkan sebagai **sumber data historis terkurasi** untuk mendukung fitur arsip pada database Supabase aplikasi baru (`RECOMMENDATION`, menunggu persetujuan metode, cakupan, dan retensi).

---

## 2. Tujuan Dokumentasi

1. Menyediakan **sumber kebenaran tunggal (*single source of truth*)** sebelum penulisan kode aplikasi baru dimulai.
2. Memisahkan secara tegas antara **fakta dari sistem lama**, **asumsi/kebutuhan yang belum diputuskan**, dan **rekomendasi teknis**.
3. Menjadi pedoman kerja yang jelas bagi **Product Owner, Developer, Security Reviewer, maupun AI Coding Agent**.
4. Memastikan aspek kritis E-Voting—khususnya **kerahasiaan suara (*ballot secrecy*), pencegahan suara ganda (*anti-double voting*), integritas hasil, tata kelola arsip, dan migrasi data historis yang aman**—dirancang sejak awal.

---

## 3. Daftar Dokumentasi

| No | Dokumen | Deskripsi Singkat |
|---|---|---|
| 1 | [README.md](./README.md) | Ringkasan proyek, tujuan dokumentasi, indeks dokumen, dan panduan membaca. |
| 2 | [PROJECT.md](./PROJECT.md) | Latar belakang, hasil audit ringkas sistem lama, visi, target pengguna, pemangku kepentingan, ruang lingkup, dan batasan proyek. |
| 3 | [REQUIREMENTS.md](./REQUIREMENTS.md) | Kebutuhan fungsional, kebutuhan nonfungsional, aturan bisnis, matriks peran pengguna, dan kriteria penerimaan. |
| 4 | [FEATURES.md](./FEATURES.md) | Kategorisasi fitur, spesifikasi alur kerja, validasi, desain sistem arsip, dan ketentuan arsip historis dari database lama. |
| 5 | [ARCHITECTURE.md](./ARCHITECTURE.md) | Arsitektur sistem Full Stack Next.js + Supabase, struktur proyek, autentikasi, otorisasi, arsitektur keamanan, dan proteksi akses arsip. |
| 6 | [DATABASE.md](./DATABASE.md) | Desain skema Supabase PostgreSQL, ERD (Mermaid), struktur tabel, RLS, fungsi atomik, serta pemetaan & tahapan migrasi arsip historis. |
| 7 | [UI-UX.md](./UI-UX.md) | Audit UI/UX sistem lama, konsep pengalaman pengguna baru, peta navigasi, daftar halaman, komponen reusable, alur pengguna, dan responsivitas. |
| 8 | [ROADMAP.md](./ROADMAP.md) | Tahapan pengembangan, prioritas fitur, milestone, tahapan migrasi data historis, dan keputusan yang menunggu persetujuan. |
| 9 | [DATABASE_AUDIT.md](./DATABASE_AUDIT.md) | Hasil audit *read-only* terhadap database PostgreSQL lokal lama (`go-voting`), integritas data, dan klasifikasi data sensitif. |
| 10 | [DATABASE_MAPPING.md](./DATABASE_MAPPING.md) | Rencana pemetaan kolom/tabel lama ke skema arsip Supabase PostgreSQL baru beserta transformasi dan status keputusan. |
| 11 | [MIGRATION_PLAN.md](./MIGRATION_PLAN.md) | Rencana eksekusi 10 tahap migrasi data historis, *dry run*, validasi, rollback, dan keputusan yang menunggu persetujuan. |
| 12 | [MIGRATION_VALIDATION.md](./MIGRATION_VALIDATION.md) | Hasil validasi staging JSON (`migration-staging/staging/`) dan audit foto kandidat sebelum import ke Supabase. |
| 13 | [SETUP.md](./SETUP.md) | Panduan instalasi lokal, environment variables, dan verifikasi build. |
| 14 | [USER_GUIDE.md](./USER_GUIDE.md) | Panduan lengkap cara pakai aplikasi E-Voting untuk Panlih/Superadmin, Pemilih, dan Publik. |

---

## 4. Panduan Membaca Dokumentasi

### Konvensi Status Keputusan

Setiap keputusan penting di dalam seluruh dokumentasi ditandai dengan salah satu dari empat label berikut:

- **`CONFIRMED`**: Keputusan sudah disepakati secara eksplisit dalam ruang lingkup proyek.
- **`RECOMMENDATION`**: Usulan teknis atau produk yang direkomendasikan berdasarkan analisis, menunggu persetujuan final.
- **`PENDING DECISION`**: Keputusan bisnis atau kebijakan yang belum tersedia informasinya dan wajib diputuskan oleh pemangku kepentingan sebelum fase implementasi terkait dimulai.
- **`REJECTED`**: Pendekatan atau pola dari sistem lama/usulan yang ditolak karena alasan keamanan, keandalan, atau privasi.

### Urutan Membaca yang Disarankan

- **Untuk Pemangku Kepentingan / Product Owner:** `PROJECT.md` → `REQUIREMENTS.md` → `FEATURES.md` → `ROADMAP.md`.
- **Untuk Software / Security / Database Architect:** `PROJECT.md` → `ARCHITECTURE.md` → `DATABASE.md` → `FEATURES.md`.
- **Untuk Frontend / UI-UX Engineer:** `REQUIREMENTS.md` → `UI-UX.md` → `FEATURES.md`.
- **Untuk AI Coding Agent / Implementer:** Baca seluruh dokumen secara berurutan, pastikan seluruh `PENDING DECISION` telah dikonfirmasi sebelum mengeksekusi fase pada `ROADMAP.md`.

---

## 5. Status Proyek Saat Ini

| Aspek | Status | Keterangan |
|---|---|---|
| Audit Sistem Lama | `CONFIRMED` | Selesai dilakukan terhadap direktori `backend/` dan `frontend/` pada repository `go-voting`. |
| Spesifikasi Dokumentasi | `CONFIRMED` | Seluruh dokumen arsitektur, database, UI/UX, dan panduan penggunaan telah diselaraskan. |
| Keputusan Inti (`PD-01`, `PD-04`, `M-01..M-03`) | `CONFIRMED` | Token acak sekali pakai, batas pilihan dinamis per jabatan, dan import arsip historis Poll ID 9 (WebP) telah disetujui & diterapkan. |
| Implementasi Aplikasi & Arsip | `ACTIVE` | Fondasi Next.js, Login Superadmin, Panel Panlih (buat pemilihan & jadwal), Bilik Suara, dan Arsip Historis Poll ID 9 telah berjalan dan terverifikasi. |
