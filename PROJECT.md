# Project Overview — Pengembangan Aplikasi E-Voting Baru

---

## 1. Latar Belakang Proyek

### Fakta Sistem Lama (Hasil Audit Repository `go-voting`)

Berdasarkan pemeriksaan langsung terhadap source code pada direktori `backend/` (Go + Gin + GORM + PostgreSQL) dan `frontend/` (Nuxt 4 + Vue 3 + Pinia + Tailwind CSS v4), sistem E-Voting yang ada saat ini dibangun untuk kebutuhan pemilihan dengan branding **"Musykom XVIII"** dan mendukung pemilihan multi-jabatan dengan mekanisme **token sekali pakai (*one-time voting token*)** serta tampilan **Live Quick Count (Ranking Formatur)** dengan sorotan Top 13 kandidat.

Meskipun alur dasar pembuatan pemilihan, pencetakan kupon token, pemungutan suara di bilik suara, dan ekspor hasil CSV sudah dapat berjalan, hasil audit menemukan sejumlah **kelemahan kritis** pada sistem lama:

1. **Keamanan Autentikasi & Otorisasi Lemah:**
   - Middleware `AdminAuth()` hanya memeriksa awalan header `Authorization: Bearer ` tanpa memverifikasi tanda tangan JWT, masa kedaluwarsa, maupun identitas admin.
   - Kunci rahasia JWT (`JwtSecretKey`), kredensial PostgreSQL, dan akun admin bawaan (`superadmin`/`superadmin` serta `admin`/`admin123`) ditulis langsung (*hardcoded*) di dalam kode sumber.
   - Ketidaksinkronan nama cookie sesi antara `stores/auth.js` (`auth_token`) dan `middleware/auth.js` (`admin_token`).
2. **Risiko Integritas & Kehilangan Data:**
   - `backend/main.go` mengeksekusi `DropTable(&models.Vote{})` setiap kali server dijalankan ulang, sehingga catatan suara individual terhapus setiap restart.
   - Endpoint `SubmitVote` tidak memvalidasi apakah pemilihan masih aktif (`is_active`) atau belum kedaluwarsa (`expires_at`), tidak memvalidasi kepemilikan `option_id` terhadap `position_id`/`poll_id`, tidak mencegah duplikasi `option_id` dalam satu pengiriman, serta tidak menggunakan penguncian baris transaksi (*row-level locking*) sehingga rentan terhadap *race condition* (suara ganda).
3. **Pelanggaran Prinsip Kerahasiaan Suara (*Ballot Secrecy*):**
   - Tabel `votes` menyimpan kolom `token_id` yang berelasi langsung dengan `voter_tokens`, sehingga pilihan kandidat dapat ditelusuri kembali ke token pemilih.
4. **Keterbatasan Arsitektur & Operasional:**
   - Foto kandidat disimpan sebagai file lokal `./public/uploads/` dari payload Base64, yang tidak kompatibel dengan deployment *serverless* seperti Vercel.
   - Fitur arsip hanya berupa mengubah `is_active = false` untuk seluruh pemilihan, tanpa pemisahan arsip, penghapusan sementara, pemulihan, anonimisasi, maupun audit log.

Oleh karena itu, proyek ini bertujuan membangun **aplikasi E-Voting baru dari nol** menggunakan arsitektur modern **Next.js + TypeScript + Supabase + Vercel** tanpa mewarisi utang teknis dan celah keamanan sistem lama, sambil tetap mempertahankan data historis pemilihan terdahulu secara terkurasi untuk fitur arsip.

---

## 2. Tujuan Proyek

1. **Membangun Sistem E-Voting yang Aman dan Terpercaya:** Menjamin prinsip satu pemilih satu suara (*one person/token, one vote*), kerahasiaan pilihan pemilih, dan integritas penghitungan suara di tingkat database maupun aplikasi.
2. **Modernisasi Arsitektur Full Stack:** Memanfaatkan Next.js (App Router, Server Components, Server Actions, Route Handlers) dan Supabase (PostgreSQL, Auth, Storage, Row Level Security) yang siap di-deploy ke Vercel.
3. **Menyediakan Tata Kelola Pemilihan & Arsip Historis yang Lengkap:** Mencakup manajemen pemilihan, kandidat, pemilih/token, pengumuman, publikasi hasil yang terkendali, audit log, sistem arsip berjenjang, serta pemanfaatan data historis dari database lama secara aman.
4. **Meningkatkan Pengalaman Pengguna (UI/UX):** Memperbaiki alur pemilih (termasuk halaman konfirmasi suara sebelum submit) dan panel admin agar lebih intuitif, responsif, dan bebas dari komponen mati.

---

## 3. Visi Proyek

> *"Menghadirkan platform E-Voting digital yang sederhana digunakan di bilik suara maupun secara daring, namun memiliki ketahanan keamanan, kerahasiaan suara, dan akuntabilitas audit setara standar pemilihan organisasi modern."* (`RECOMMENDATION`)

---

## 4. Target Pengguna

| Segmen Pengguna | Deskripsi | Status |
|---|---|---|
| **Panitia Pemilihan / Administrator** | Pengelola teknis dan operasional yang menyiapkan acara pemilihan, kandidat, daftar pemilih/token, memantau partisipasi, dan mengelola arsip. | `CONFIRMED` |
| **Pemilih (Voters)** | Anggota/peserta sah yang memiliki hak suara (melalui token sekali pakai dan/atau akun terdaftar) untuk memberikan suara pada bilik suara atau perangkat pribadi. | `CONFIRMED` |
| **Publik / Pengamat / Peserta Sidang** | Pihak yang memantau status pemilihan, informasi kandidat, pengumuman resmi, dan hasil pemilihan (sesuai kebijakan visibilitas yang ditetapkan panitia). | `RECOMMENDATION` |

---

## 5. Pemangku Kepentingan (*Stakeholders*)

| Pemangku Kepentingan | Peran & Kepentingan Utama |
|---|---|
| **Pimpinan Organisasi / Pimpinan Sidang** | Menetapkan aturan pemilihan (kuorum, jumlah kandidat yang dipilih, jadwal, dan pengesahan hasil). |
| **Komite / Panitia Pemilihan (Admin)** | Mengoperasikan sistem sebelum, selama, dan sesudah pemilihan; menjamin distribusi hak pilih yang adil. |
| **Pemilih** | Membutuhkan proses pemberian suara yang mudah, cepat, jelas, dan dijamin kerahasiaan pilihannya. |
| **Tim Pengembang & Infrastruktur** | Bertanggung jawab atas kualitas kode, keamanan implementasi, pengelolaan Supabase, migrasi data historis, dan deployment Vercel. |
| **Auditor / Saksi Pemilihan (Opsional)** | Membutuhkan bukti jejak audit (*audit trail*) bahwa proses berjalan sesuai aturan tanpa manipulasi data. |

---

## 6. Ruang Lingkup Proyek (*Scope*)

### Termasuk dalam Ruang Lingkup (*In-Scope*)

- Analisis, perancangan, dan pembangunan aplikasi web E-Voting baru berbasis Next.js + TypeScript + Supabase + Tailwind CSS. (`CONFIRMED`)
- Manajemen acara pemilihan (multi-jabatan, jadwal mulai/selesai, konfigurasi aturan pemilihan per jabatan). (`CONFIRMED`)
- Manajemen kandidat (profil, foto di Supabase Storage, visi, misi, urutan/nomor urut). (`CONFIRMED`)
- Manajemen kelayakan pemilih & mekanisme hak suara (token aman dan/atau akun pemilih terdaftar). (`CONFIRMED` secara konsep, mekanisme utama `PENDING DECISION`)
- Proses pemungutan suara dengan halaman konfirmasi, pencegahan suara ganda, dan jaminan kerahasiaan suara. (`CONFIRMED`)
- Penghitungan dan publikasi hasil pemilihan secara akurat dengan kontrol visibilitas. (`CONFIRMED`)
- Pengumuman resmi terkait pemilihan. (`RECOMMENDATION`)
- Sistem arsip berjenjang (arsip, soft delete, restore, anonimisasi, hard delete) dan audit log. (`CONFIRMED`)
- **Migrasi data historis terkurasi** dari database PostgreSQL lama ke struktur arsip pada database Supabase baru (database lama hanya sebagai sumber historis, struktur lama tidak wajib dipertahankan). (`RECOMMENDATION` — metode, cakupan, dan retensi menunggu persetujuan)
- Panel administrator dan halaman publik/pemilih yang responsif. (`CONFIRMED`)

### Di Luar Ruang Lingkup (*Out-of-Scope* untuk Tahap Awal)

- Migrasi langsung source code Go/Gin atau Nuxt.js lama ke proyek baru. (`CONFIRMED`)
- Mempertahankan skema/tabel lama secara mentah tanpa pemetaan dan validasi ulang. (`CONFIRMED`)
- Aplikasi mobile native (iOS/Android) — sistem menggunakan web responsif. (`CONFIRMED`)
- Sistem kriptografi *End-to-End Verifiable Voting* berbasis *Zero-Knowledge Proof (ZKP)* atau *blockchain*. (`RECOMMENDATION`)
- Integrasi gateway pembayaran atau modul non-pemilihan lainnya. (`CONFIRMED`)

---

## 7. Batasan Proyek (*Constraints*)

1. **Teknologi Wajib:** Next.js, TypeScript, Supabase (PostgreSQL, Auth, Storage, RLS), Tailwind CSS, Vercel. (`CONFIRMED`)
2. **Database Utama & Sumber Historis:** Supabase PostgreSQL menjadi database utama aplikasi baru; database PostgreSQL lama hanya berfungsi sebagai sumber data historis dan backup aslinya harus tetap tersedia hingga migrasi berhasil diverifikasi. (`CONFIRMED` / `RECOMMENDATION`)
3. **Kesederhanaan Teknis:** Tidak menambahkan pustaka atau layanan eksternal yang tidak diperlukan di luar ekosistem inti kecuali terbukti dibutuhkan. (`CONFIRMED`)
4. **Privasi & Kerahasiaan:** Desain database, proses migrasi data historis, dan API **dilarang** menghubungkan identitas pemilih/token dengan pilihan kandidatnya. (`CONFIRMED`)
5. **Lingkungan Deployment Serverless:** Karena di-deploy di Vercel, aplikasi tidak boleh bergantung pada penyimpanan file lokal (*local filesystem*) atau *in-memory state* antar-request. (`CONFIRMED`)
6. **Tahapan Saat Ini:** Fokus hanya pada dokumentasi dan penyelarasan keputusan sebelum implementasi kode maupun migrasi data dimulai. (`CONFIRMED`)
