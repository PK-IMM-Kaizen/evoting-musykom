# System & Security Architecture — Aplikasi E-Voting Baru

---

## 1. Gambaran Umum Arsitektur

Aplikasi baru mengadopsi arsitektur **Full Stack Next.js (App Router)** yang di-deploy pada **Vercel**, dengan **Supabase** sebagai platform backend terkelola (PostgreSQL, Authentication, Storage, dan Row Level Security). Database PostgreSQL lama hanya berperan sebagai sumber data historis satu arah (*read-only*) pada tahap migrasi arsip terkurasi.

```mermaid
flowchart TB
    subgraph Client["Perangkat Pengguna (Browser / Bilik Suara)"]
        PublicUI["Halaman Publik & Hasil"]
        VoterUI["Bilik Suara & Konfirmasi"]
        AdminUI["Panel Administrator & Arsip"]
    end

    subgraph Vercel["Vercel — Next.js App Router"]
        RSC["Server Components (SSR / Read)"]
        SA["Server Actions (Mutasi Terautentikasi)"]
        RH["Route Handlers (/api/vote, /api/export)"]
        MW["Next.js Middleware (Session Refresh & Route Guard)"]
    end

    subgraph Supabase["Supabase Platform (Database Utama)"]
        Auth["Supabase Auth (JWT + Cookie SSR)"]
        DB["PostgreSQL + RLS + RPC cast_vote()"]
        Storage["Supabase Storage (Foto Kandidat & Dokumen)"]
    end

    subgraph Legacy["Sumber Historis (Offline / Terisolasi)"]
        LegacyDB["PostgreSQL Lama (Read-Only Dump / Sumber Migrasi)"]
    end

    PublicUI --> RSC
    VoterUI --> SA
    VoterUI --> RH
    AdminUI --> SA
    AdminUI --> RH

    MW --> Auth
    RSC --> DB
    SA --> Auth
    SA --> DB
    SA --> Storage
    RH --> DB

    LegacyDB -. "Migrasi Arsip Terkurasi (Sekali Jalan, Tervalidasi)" .-> DB
```

---

## 2. Pemilihan Teknologi & Perannya

| Teknologi | Peran Spesifik dalam Sistem | Alasan & Batasan |
|---|---|---|
| **Next.js (App Router)** | Framework full stack (UI + server logic). | Menggunakan **Server Components** untuk render data awal tanpa mengekspos query ke klien, **Server Actions** untuk mutasi admin & formulir, serta **Route Handlers** untuk ekspor CSV/PDF dan endpoint publik/voting yang membutuhkan kontrol header/rate-limit khusus. (`CONFIRMED`) |
| **TypeScript** | Bahasa pemrograman end-to-end dengan *strict mode*. | Mencegah inkonsistensi tipe payload seperti yang terjadi pada sistem lama (misal perbedaan `ID` vs `id`, `TokenString` vs `token_string`). (`CONFIRMED`) |
| **Supabase PostgreSQL** | Database relasional utama + mesin transaksi atomik + penyimpanan arsip. | Mendukung `FOR UPDATE` row locking, constraint relasional, dan fungsi PL/pgSQL `SECURITY DEFINER`. (`CONFIRMED`) |
| **Supabase Auth** | Autentikasi Administrator/Panitia (dan Pemilih jika mode DPT aktif). | Menggunakan `@supabase/ssr` dengan HTTP-only cookie sehingga tidak terjadi konflik cookie seperti `auth_token` vs `admin_token` di sistem lama. (`CONFIRMED`) |
| **Supabase Row Level Security (RLS)** | Lapisan otorisasi tingkat baris di database. | Menjamin data sensitif dan data arsip historis tidak bocor atau dimodifikasi sembarangan meski terjadi kesalahan logika di API/frontend. (`CONFIRMED`) |
| **Supabase Storage** | Penyimpanan foto kandidat dan dokumen arsip/berita acara. | Menggantikan penyimpanan lokal `./public/uploads/` yang tidak kompatibel dengan Vercel Serverless. (`CONFIRMED`) |
| **Tailwind CSS** | Sistem styling UI responsif & tema terang/gelap. | Konsisten dengan preferensi sistem lama, tanpa pustaka CSS tambahan yang berat. (`CONFIRMED`) |
| **Vercel** | Platform hosting & edge routing. | Mendukung SSR Next.js, environment variables terenkripsi, dan HTTPS otomatis. (`CONFIRMED`) |

> **Catatan Kesederhanaan (`RECOMMENDATION`):** Tidak menambahkan ORM terpisah (seperti Prisma) apabila query sudah ditangani dengan baik oleh `@supabase/supabase-js` + generated TypeScript types dan fungsi RPC PostgreSQL, sehingga konfigurasi RLS dan koneksi serverless tetap ringkas.

---

## 3. Struktur Direktori Aplikasi yang Direncanakan

```text
src/
├── app/
│   ├── (public)/                  # Halaman publik tanpa login admin
│   │   ├── page.tsx               # Beranda publik & pemilihan aktif
│   │   ├── elections/[slug]/      # Informasi pemilihan & profil kandidat
│   │   ├── vote/[slug]/           # Bilik suara & konfirmasi pilihan
│   │   ├── results/[slug]/        # Hasil pemilihan (sesuai visibilitas)
│   │   └── announcements/         # Pengumuman resmi
│   ├── (auth)/
│   │   └── login/                 # Halaman login admin / panitia (dan pemilih jika DPT)
│   ├── (admin)/                   # Area terlindungi RBAC admin
│   │   ├── dashboard/             # Ringkasan statistik & pemilihan aktif
│   │   ├── elections/             # Manajemen pemilihan, kandidat, & token/DPT
│   │   ├── elections/[id]/print/  # Halaman cetak kupon token
│   │   ├── archives/              # Manajemen arsip, arsip historis, soft delete, & restore
│   │   ├── announcements/         # Manajemen pengumuman
│   │   ├── audit-logs/            # Log aktivitas sistem (Super Admin / Auditor)
│   │   └── settings/              # Profil akun, ganti sandi, konfigurasi sistem
│   └── api/                       # Route Handlers khusus (ekspor CSV, healthcheck)
├── components/                    # Komponen UI reusable (layout, form, ballot, charts)
├── lib/
│   ├── supabase/                  # Client browser, server, admin (service_role terbatas)
│   ├── auth/                      # Helper verifikasi role & guard server-side
│   ├── security/                  # Hashing token (SHA-256), rate limiter, sanitasi CSV
│   └── validators/                # Skema validasi input (mis. Zod)
└── types/                         # Definisi TypeScript & generated database types
```

---

## 4. Autentikasi, Otorisasi, dan Manajemen Sesi

### A. Autentikasi Administrator & Auditor
- Menggunakan **Supabase Auth** (Email + Password; disarankan mengaktifkan **MFA/TOTP** untuk Super Admin). (`CONFIRMED` untuk Supabase Auth; `RECOMMENDATION` untuk MFA)
- Sesi dikelola melalui **HTTP-only, Secure, SameSite=Lax cookies** menggunakan `@supabase/ssr`.
- **Pembaruan Password:** Menggunakan `supabase.auth.updateUser({ password })` untuk akun yang sedang login (memperbaiki bug sistem lama yang mengubah ID 1 secara paksa).

### B. Autentikasi / Verifikasi Pemilih
Terdapat dua pola yang perlu diputuskan pemangku kepentingan (`PENDING DECISION`):
1. **Mode Token Bilik Suara (Peningkatan Sistem Lama):**
   - Cocok untuk pemilihan luring/hibrida menggunakan kupon fisik.
   - Token dibuat dengan `crypto.randomBytes` (entropi tinggi), disimpan di DB sebagai **hash SHA-256** (menggunakan *pepper* rahasia server di env var).
   - Verifikasi token tidak langsung membuka tabel ke publik, melainkan melalui Server Action / Route Handler dengan *rate limiting* ketat.
2. **Mode Akun Pemilih Terdaftar (DPT via Supabase Auth):**
   - Cocok untuk pemilihan daring jarak jauh; pemilih login menggunakan email/OTP/Magic Link yang terdaftar di daftar pemilih sah (`voter_eligibility`).
3. **Mode Hibrida:** Memilih salah satu per acara pemilihan.

### C. Role-Based Access Control (RBAC) & Proteksi Arsip
- Peran pengguna disimpan pada tabel `profiles` (terhubung ke `auth.users.id`) dengan enum `role`: `super_admin`, `election_admin`, `auditor`, `voter`.
- **Aturan Emas:** Penyembunyian menu atau halaman di frontend **bukanlah** mekanisme keamanan. Setiap Server Action, Route Handler, dan kebijakan RLS PostgreSQL wajib memeriksa `auth.uid()` dan `role` dari database sebelum memproses permintaan.
- **Proteksi Akses Arsip:** Data berstatus `archived` (termasuk arsip historis migrasi dari database lama) bersifat *read-only* bagi jalur operasional aplikasi baru; RLS dan trigger database menolak operasi `UPDATE`/`DELETE` pada entitas pemilihan/hasil yang telah diarsipkan.

---

## 5. Arsitektur Keamanan & Model Ancaman

### A. Batas Kepercayaan (*Trust Boundaries*)

```mermaid
flowchart LR
    T1["[Untrusted] Browser Pemilih / Publik"] -->|HTTPS + Rate Limit| T2["[Trusted App] Next.js Server / Vercel"]
    T3["[Semi-Trusted] Browser Admin"] -->|HTTPS + Auth Cookie| T2
    T2 -->|Anon Key + User JWT| T4["[Trusted Data] Supabase PostgreSQL + RLS"]
    T2 -->|Service Role Key - Terbatas Server Only| T4
```

- **Browser (Pemilih & Admin):** Dianggap *untrusted*; seluruh payload pemilihan (token, `position_id`, `candidate_id`) divalidasi ulang di server dan database.
- **Next.js Server (Server Actions / Route Handlers):** *Trusted execution layer*; satu-satunya tempat yang boleh memegang `SUPABASE_SERVICE_ROLE_KEY` (khusus operasi terkontrol seperti `cast_vote` mode token anonim atau penulisan `audit_logs`), dan tidak pernah membocorkannya ke client bundle.
- **PostgreSQL + RLS:** Garis pertahanan terakhir untuk isolasi data, imutabilitas arsip, dan integritas transaksi.

### B. Analisis Ancaman & Mitigasi

| Ancaman | Kondisi di Sistem Lama | Mitigasi di Sistem Baru |
|---|---|---|
| **Bypass Autentikasi Admin** | Middleware hanya cek prefix `Bearer `. | Verifikasi penuh JWT Supabase via `supabase.auth.getUser()` di server + RLS di database. |
| **Pemungutan Suara Ganda (*Race Condition*)** | Tidak ada row locking pada `voter_tokens`. | Transaksi atomik di fungsi PostgreSQL `cast_vote()` menggunakan `SELECT ... FOR UPDATE` pada baris token/kelayakan. |
| **Manipulasi Surat Suara** | Tidak cek `is_active`, `expires_at`, kepemilikan `option_id`, atau duplikasi `option_id`. | Validasi status `active`, rentang waktu `now() BETWEEN starts_at AND ends_at`, validasi relasi `candidate -> position -> election`, dan array deduplication di RPC. |
| **Pelanggaran Kerahasiaan Suara** | Tabel `votes` menyimpan `token_id`. | Tabel `votes` **tidak memiliki** kolom `token_id`, `voter_id`, maupun `user_id`. Proses migrasi historis juga **wajib membuang** `token_id`/`token` sebelum masuk ke Supabase. |
| **Modifikasi Data Arsip Historis** | Tidak ada proteksi arsip (hanya `is_active = false`). | RLS + trigger imutabilitas menolak perubahan data `archived` melalui fitur operasional aplikasi. |
| **Brute-Force Token** | `math/rand` pendek tanpa rate limit. | Token kriptografis 10-12 karakter (disimpan sebagai SHA-256 hash) + rate limiting per IP/slug pada endpoint verifikasi & voting. |
| **Kebocoran Secret / Kredensial** | Secret JWT & password DB hardcoded di kode. | Seluruh secret disimpan di Environment Variables Vercel & Supabase; tidak ada kredensial default hardcoded di kode produksi. |
| **CSV Formula Injection** | Ekspor CSV langsung menggabungkan string judul/nama. | Sanitasi setiap sel CSV yang diawali `=`, `+`, `-`, `@`, `\t`, `\r` dengan awalan apostrof (`'`). |
| **Penghapusan / Reset Tak Disengaja** | `DropTable(Vote)` saat startup & tombol Reset DB. | Fitur dihapus; diganti Soft Delete + konfirmasi eksplisit + proteksi larangan hapus pemilihan yang sudah memiliki suara sah atau berstatus `archived`. |

### C. Kerahasiaan Pilihan Pemilih (*Ballot Secrecy*)
- **Desain Skema:** Pencatatan *"siapa sudah memilih"* (`voter_eligibility` / `voter_tokens`) dipisahkan secara fisik dari pencatatan *"kandidat mana yang dipilih"* (`votes`).
- **Migrasi Historis Aman:** Saat memigrasikan data historis dari database lama, tabel `voter_tokens` tidak dihubungkan ke tabel `votes` maupun hasil kandidat; hanya statistik agregat partisipasi yang dipertahankan.
- **Audit Log Aman:** `audit_logs` mencatat aktivitas `"Pemungutan suara berhasil pada pemilihan X"` tanpa mencatat `candidate_id` yang dipilih maupun identitas pemilih secara bersamaan dengan isi pilihan.

### D. Backup & Pemulihan (*Backup & Recovery*)
- Mengandalkan fitur **Automated Daily Backups / Point-in-Time Recovery (PITR)** dari Supabase PostgreSQL (`RECOMMENDATION`: aktifkan PITR pada paket Supabase Pro untuk acara pemilihan berskala kritis).
- **Backup Database Lama:** Database PostgreSQL lama (beserta dump SQL dan aset foto `./public/uploads/`) harus tetap disimpan dalam backup terenkripsi sebagai sumber pemulihan hingga migrasi data historis selesai diverifikasi dan masa retensi berakhir.

---

## 6. Jaminan Keamanan yang Memerlukan Pengujian Independen / Audit Tambahan

Sebagai sistem E-Voting terpusat (*centralized web voting*), penting untuk bersikap transparan mengenai batas jaminan yang **tidak dapat** diselesaikan hanya oleh arsitektur kode:

1. **Perlindungan Terhadap *Timing Correlation*:** Jika jumlah pemilih sangat sedikit dan waktu pemberian suara tercatat presisi hingga milidetik di tabel `voter_eligibility.voted_at` dan `votes.created_at`, pihak dengan akses langsung ke infrastruktur DB berpotensi mencocokkan waktu. *Mitigasi tambahan (`RECOMMENDATION`):* samarkan presisi `created_at` pada tabel `votes` (misal dibulatkan per jam/menit atau diacak dalam jendela waktu pemilihan).
2. **Kepercayaan Terhadap Pemegang Akses Infrastruktur (Supabase Owner / Vercel Owner):** Pemilik akun cloud secara teoretis memiliki akses level *superuser*. Oleh karena itu, tata kelola kredensial akun cloud, pemisahan tugas (*separation of duties*), dan **audit kode & konfigurasi oleh pihak independen sebelum hari pemilihan** tetap diperlukan untuk pemilihan berisiko tinggi.
3. **Pengujian Penetrasi & Beban (*Penetration & Concurrency Testing*):** Jaminan anti-double voting dan ketahanan *rate limiter* harus diverifikasi melalui uji beban paralel (*stress test*) di lingkungan staging sebelum hari pemungutan suara.
