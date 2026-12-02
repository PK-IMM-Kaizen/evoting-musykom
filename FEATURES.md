# Features Specification — Analisis Fitur & Sistem Arsip

---

## 1. Matriks Kategorisasi Fitur

| No | Fitur | Sumber (Sistem Lama) | Kategori | Ringkasan Keputusan |
|---|---|---|---|---|
| 1 | Login Admin | Ada (`admin_controller.go`, `login.vue`) | **Didesain Ulang** | Diganti ke Supabase Auth + verifikasi sesi server-side & RLS. |
| 2 | Manajemen Pemilihan (Buat, Tutup) | Ada (`poll_controller.go`) | **Ditingkatkan** | Tambah siklus hidup (`draft`, `scheduled`, `active`, `closed`, `archived`), edit saat `draft`, jadwal mulai & selesai. |
| 3 | Multi-Jabatan & Kandidat | Ada (`CreatePollModal.vue`) | **Ditingkatkan** | Konfigurasi `min_choices`/`max_choices` per jabatan (tidak hardcoded 13), simpan foto ke Supabase Storage. |
| 4 | Generasi & Cetak Kupon Token | Ada (`CreatePollModal`, `print/[id].vue`) | **Ditingkatkan** | Token acak kriptografis, disimpan sebagai hash di DB, QR/link bilik suara, opsi cetak aman & revokasi token. |
| 5 | Bilik Suara & Verifikasi Token | Ada (`v/[slug].vue`, `vote_controller.go`) | **Ditingkatkan** | Validasi status/jadwal pemilihan, proteksi *race condition*, cegah duplikasi opsi, tambah **halaman konfirmasi suara**. |
| 6 | Live Quick Count / Hasil Pemilihan | Ada (`polls/result/[slug].vue`) | **Ditingkatkan** | Kontrol visibilitas hasil (`hidden`, `live`, `after_close`), highlight pemenang dinamis sesuai kuota jabatan. |
| 7 | Ekspor Laporan CSV | Ada (`ExportPollCSV`) | **Ditingkatkan** | Tambah proteksi CSV injection, ringkasan metadata resmi, dan opsi unduh PDF/cetak berita acara. |
| 8 | Pencarian & Daftar Riwayat Pemilihan | Ada sebagian (`polls/index.vue` — input mati) | **Ditingkatkan** | Pencarian fungsional, filter status, paginasi server-side. |
| 9 | Pengaturan Tema (Dark/Light Mode) | Ada (`Header.vue`) | **Dipertahankan** | Dipertahankan dengan implementasi Tailwind CSS di Next.js. |
| 10 | Reset Database Global ("Format Pabrik") | Ada (`ResetDatabase` di `settings.vue`) | **Dihapus** | Dihapus karena sangat berbahaya di produksi; diganti sistem arsip & penghapusan terarah dengan otorisasi ketat. |
| 11 | Drop Tabel `votes` Saat Startup | Ada (`main.go` baris 21) | **Dihapus** | Bug fatal pada sistem lama; dihapus sepenuhnya. |
| 12 | Ganti Password Hardcoded ID 1 | Ada (`settings_controller.go`) | **Dihapus** | Diganti manajemen profil & sandi akun aktif via Supabase Auth. |
| 13 | Manajemen Pemilih Terdaftar (DPT) | Tidak ada | **Fitur Baru** | Mendukung daftar pemilih terdaftar (jika dipilih selain/bersama token anonim). (`RECOMMENDATION`) |
| 14 | Halaman Publik & Pengumuman | Tidak ada | **Fitur Baru** | Landing informasi pemilihan aktif, jadwal, profil kandidat, dan pengumuman resmi. (`RECOMMENDATION`) |
| 15 | Audit Log Aktivitas | Tidak ada | **Fitur Baru** | Pencatatan *append-only* seluruh aksi administratif & kejadian keamanan. (`CONFIRMED`) |
| 16 | Sistem Arsip Berjenjang & Pemulihan | Tidak ada (hanya `is_active = false`) | **Fitur Baru** | Memisahkan Arsip, Soft Delete, Restore, Anonimisasi, dan Hard Delete. (`CONFIRMED`) |
| 17 | Arsip Historis dari Database Lama | Tidak ada | **Fitur Baru** | Memanfaatkan PostgreSQL lama sebagai sumber data historis *read-only* di Supabase. (`RECOMMENDATION`) |

---

## 2. Spesifikasi Detail Fitur Utama

### F-01: Manajemen Pemilihan & Konfigurasi Aturan Jabatan
- **Kategori:** Ditingkatkan (`CONFIRMED` / `RECOMMENDATION` untuk aturan dinamis)
- **Deskripsi:** Panitia dapat membuat acara pemilihan baru, mengatur jadwal, menambah satu atau beberapa jabatan (*positions*), dan menentukan jumlah minimal/maksimal kandidat yang harus dipilih pemilih per jabatan.
- **Tujuan:** Menghilangkan batasan kaku (*hardcoded* 13 kandidat) pada sistem lama agar aplikasi dapat dipakai baik untuk pemilihan formatur (13 orang) maupun pemilihan tunggal (1 orang).
- **Pengguna Terlibat:** Election Admin, Super Admin.
- **Alur Kerja:**
  1. Admin membuat pemilihan baru dalam status `draft`.
  2. Admin mengisi judul, deskripsi, slug unik, jadwal (`starts_at`, `ends_at`), dan kebijakan visibilitas hasil.
  3. Admin menambahkan jabatan beserta `min_choices` dan `max_choices` (misal `13` dan `13` untuk Formatur, atau `1` dan `1` untuk Ketua).
  4. Admin menambahkan kandidat (foto diunggah ke Supabase Storage, nama, nomor urut, visi, misi).
  5. Admin mempublikasikan pemilihan (`scheduled` atau `active`).
- **Validasi:** `starts_at < ends_at`; `1 <= min_choices <= max_choices <= jumlah_kandidat`; slug unik.
- **Ketergantungan:** Supabase Storage (foto kandidat), Manajemen Pemilih/Token.
- **Kriteria Keberhasilan:** Pemilihan tersimpan dengan struktur jabatan valid dan tidak dapat diubah strukturnya setelah berstatus `active` dan memiliki suara masuk.

### F-02: Manajemen Kelayakan Pemilih & Token Keamanan Tinggi
- **Kategori:** Ditingkatkan (`CONFIRMED` untuk peningkatan keamanan token; `PENDING DECISION` untuk metode utama DPT vs Token)
- **Deskripsi:** Menyediakan mekanisme distribusi hak suara yang aman—baik melalui batch token sekali pakai yang dicetak/dibagikan maupun daftar pemilih terdaftar (DPT).
- **Tujuan:** Mencegah token mudah ditebak (sistem lama menggunakan `math/rand` pendek) dan mencegah satu pemilih menggunakan hak pilih ganda.
- **Pengguna Terlibat:** Election Admin, Pemilih.
- **Alur Kerja (Mode Token):**
  1. Admin menentukan jumlah token atau mengimpor daftar pemilih.
  2. Server men-generate token acak kriptografis (misal 10-12 karakter alfanumerik bebas karakter ambigu seperti `0/O`, `1/I`).
  3. Nilai token mentah hanya ditampilkan sekali saat generate/cetak; database menyimpan **hash SHA-256** dari token beserta *prefix/hint* non-sensitif untuk identifikasi administrasi.
  4. Admin dapat mencetak kupon atau menonaktifkan (*revoke*) token yang belum terpakai.
- **Validasi:** Jumlah token per batch dibatasi (misal maks 5.000 per aksi), hanya admin berwenang yang dapat generate/revoke.
- **Ketergantungan:** Manajemen Pemilihan, Audit Log.
- **Kriteria Keberhasilan:** Tidak ada token duplikat, token mentah tidak disimpan *plaintext* di database, dan token yang di-*revoke* tidak dapat dipakai memilih.

### F-03: Pemungutan Suara & Konfirmasi Pilihan
- **Kategori:** Ditingkatkan + Fitur Baru (Konfirmasi Suara) (`CONFIRMED`)
- **Deskripsi:** Proses pemilih memverifikasi hak pilih, memilih kandidat pada setiap jabatan, meninjau ringkasan pilihan di layar konfirmasi, lalu mengirimkan suara secara atomik.
- **Tujuan:** Mencegah kesalahan klik tidak sengaja, menjamin kerahasiaan pilihan, dan menutup celah suara ganda (*race condition*).
- **Pengguna Terlibat:** Pemilih.
- **Alur Kerja:**
  1. Pemilih membuka halaman pemilihan `/vote/[slug]` dan memasukkan token (atau login jika mode DPT).
  2. Server memvalidasi status pemilihan (`active`, dalam jadwal) dan status token/pemilih (`unused`, `not revoked`) dengan *rate limiting*.
  3. Pemilih memilih kandidat sesuai aturan `min_choices` dan `max_choices` per jabatan.
  4. Pemilih diarahkan ke **layar Konfirmasi Suara** yang menampilkan ringkasan seluruh kandidat terpilih; pemilih dapat kembali mengubah pilihan atau menekan **"Kirim Suara Final"**.
  5. Server memanggil fungsi PostgreSQL atomik `cast_vote` yang mengunci hak pilih (`FOR UPDATE`), menandai telah memilih, dan menyimpan pilihan ke tabel `votes` **tanpa** menyertakan `token_id` maupun `user_id`.
  6. Pemilih menerima layar sukses beserta tanda terima partisipasi (opsional).
- **Validasi:** Pemilihan aktif, hak pilih belum digunakan, jumlah pilihan per jabatan sesuai rentang, seluruh `candidate_id` valid milik `position_id` terkait dan tidak duplikat.
- **Ketergantungan:** Manajemen Pemilihan, Manajemen Kandidat, Manajemen Pemilih/Token, Database RPC `cast_vote`.
- **Kriteria Keberhasilan:** 100% permintaan ganda ditolak, 0% keterkaitan identitas pemilih dengan pilihan di tabel `votes`.

### F-04: Penghitungan Suara, Monitor Hasil, & Ekspor Laporan
- **Kategori:** Ditingkatkan (`CONFIRMED`)
- **Deskripsi:** Menampilkan perolehan suara per jabatan sesuai kebijakan visibilitas dan menyediakan ekspor laporan CSV yang aman.
- **Tujuan:** Menghindari selisih antara jumlah suara di `votes` dan counter di `options`, serta mencegah kebocoran hasil sebelum waktunya jika panitia menghendaki hasil tertutup selama pemilihan berlangsung.
- **Pengguna Terlibat:** Admin, Auditor, Publik/Pemilih (jika visibilitas diizinkan).
- **Alur Kerja:**
  1. Hasil dihitung melalui query agregasi langsung (`COUNT` dari tabel `votes`) atau dari ringkasan hasil resmi pada arsip historis.
  2. Jika mode `live`, halaman hasil melakukan pembaruan berkala (polling terkelola atau Supabase Realtime).
  3. Jika mode `after_close`, publik hanya melihat status partisipasi total sampai admin menutup pemilihan atau melewati `ends_at`.
  4. Admin dapat mengunduh laporan CSV (dengan sanitasi formula Excel seperti awalan `=`, `+`, `-`, `@`).
- **Validasi:** Akses hasil mengikuti kebijakan `result_visibility` dan peran pengguna di RLS/Server Action.
- **Kriteria Keberhasilan:** Total suara sah per jabatan konsisten dengan jumlah baris di tabel `votes`/snapshot arsip dan jumlah partisipan di tabel kelayakan.

### F-05: Pengumuman & Informasi Pemilihan Publik
- **Kategori:** Fitur Baru (`RECOMMENDATION`)
- **Deskripsi:** Halaman publik yang menampilkan informasi pemilihan yang sedang berlangsung/akan datang, profil kandidat, tata cara memilih, dan pengumuman resmi panitia.
- **Pengguna Terlibat:** Publik, Pemilih, Election Admin.
- **Alur Kerja:** Admin membuat pengumuman (judul, isi, status publikasi, keterkaitan dengan pemilihan tertentu); halaman publik menampilkan pengumuman berstatus `published`.
- **Kriteria Keberhasilan:** Informasi pemilihan dan pengumuman dapat diakses tanpa login admin.

### F-06: Audit Log Sistem
- **Kategori:** Fitur Baru (`CONFIRMED`)
- **Deskripsi:** Mencatat seluruh aktivitas administratif dan peristiwa keamanan penting secara kronologis dan tidak dapat diubah (*append-only*).
- **Pengguna Terlibat:** Super Admin, Auditor.
- **Alur Kerja:** Setiap Server Action / Route Handler administratif mencatat `actor_id`, `action`, `entity_type`, `entity_id`, `metadata`, dan `created_at` (tanpa pernah mencatat pilihan kandidat pemilih).
- **Kriteria Keberhasilan:** Setiap perubahan status pemilihan, manajemen token, arsip, migrasi, dan ekspor tercatat lengkap.

### F-07: Portal Publik Arsip & Riwayat Pemilihan Historis (`RECOMMENDATION`)
- **Kategori:** Fitur Baru
- **Deskripsi:** Halaman publik *read-only* untuk menelusuri riwayat pemilihan yang telah selesai maupun arsip historis terkurasi.
- **Pengguna Terlibat:** Publik / Pemilih / Pengamat, Admin.
- **Informasi yang Ditampilkan:**
  1. Daftar pemilihan historis (`status IN ('closed', 'archived')` dengan `deleted_at IS NULL`).
  2. Detail pemilihan (judul, deskripsi, periode `starts_at`–`ends_at`, status pemilihan, dan lencana *Arsip Historis (Read-Only)*).
  3. Daftar jabatan (`positions`) beserta aturan jumlah pilihan.
  4. Daftar kandidat (`candidates`) beserta nomor urut, foto dari Supabase Storage, visi, dan misi.
  5. Hasil akhir pemilihan (perolehan suara & peringkat dari `archive_result_snapshots` sesuai kebijakan `result_visibility`).
  6. Statistik partisipasi agregat (`total_tokens_issued`, `total_tokens_used`, dan persentase partisipasi).
- **Batasan Privasi Ketat:** Dilarang keras menampilkan token pemilih, identitas pemilih, kredensial, pilihan individual, maupun informasi apa pun yang dapat menghubungkan pemilih dengan pilihannya. Hanya data agregat terverifikasi yang dipublikasikan.

---

## 3. Desain Sistem Arsip (*Archive & Data Lifecycle*)

Pada sistem baru, mekanisme siklus hidup data dipisahkan menjadi **5 mekanisme yang berbeda**:

| Mekanisme | Tujuan | Dampak Data | Siapa yang Berwenang | Dapat Dipulihkan? |
|---|---|---|---|---|
| **1. Pengarsipan (*Archive*)** | Memindahkan pemilihan yang telah selesai dari daftar operasional aktif ke ruang arsip historis (*read-only*). | Mengisi `archived_at` dan mengubah status menjadi `archived`. Data hasil, kandidat, dokumen, dan pengumuman tetap utuh namun **terkunci dari perubahan operasional**. | Election Admin / Super Admin | Ya (`unarchive` ke `closed`, khusus arsip baru jika diizinkan) |
| **2. Penghapusan Sementara (*Soft Delete*)** | Menyingkirkan data draft/pengujian atau data salah buat ke "Tempat Sampah" sebelum dihapus permanen. | Mengisi `deleted_at` (data disembunyikan dari tampilan normal). **Tidak diizinkan** untuk pemilihan yang sudah memiliki suara sah atau berstatus `archived`. | Election Admin / Super Admin | Ya (melalui fitur Restore dalam masa tunggu) |
| **3. Pemulihan (*Restore*)** | Mengembalikan data yang terkena *soft delete* akibat kesalahan manusia. | Menghapus nilai `deleted_at` (`NULL`). | Election Admin / Super Admin | — |
| **4. Anonimisasi (*Anonymization*)** | Memenuhi prinsip minimasi & privasi data pemilih setelah masa retensi berakhir tanpa merusak statistik agregat pemilihan. | Menghapus/mengacak PII pemilih (nama, email, NIM/identitas) dan menghapus hash token dari tabel `voter_eligibility` / `voter_tokens`, sementara ringkasan agregat hasil & jumlah partisipasi tetap dipertahankan. | Super Admin (otomatis/terjadwal setelah masa retensi) | **Tidak** (Irreversibel) |
| **5. Penghapusan Permanen (*Hard Delete*)** | Menghapus data secara fisik dari database dan file dari Supabase Storage (misal data draft/uji coba atau data yang telah melewati batas retensi maksimal). | Menghapus baris di PostgreSQL dan objek di Storage secara permanen; wajib dicatat terlebih dahulu di `audit_logs`. | Super Admin (dengan konfirmasi ganda) | **Tidak** (Irreversibel) |

### Ruang Lingkup Entitas Arsip

1. **Arsip Pemilihan & Hasil Pemungutan Suara:** Disimpan dalam status `archived` beserta rekapitulasi hasil resmi (*snapshot* hasil akhir) agar tetap konsisten meskipun data mentah suatu saat dianonimisasi/dibersihkan.
2. **Arsip Kandidat:** Melekat pada pemilihan yang diarsipkan (termasuk referensi foto di Supabase Storage yang ditandai arsip).
3. **Arsip Data Pemilih:** Tidak disimpan selamanya dalam bentuk PII mentah; tunduk pada **kebijakan retensi** lalu dianonimisasi (menyisakan angka total DPT dan jumlah pemilih yang berpartisipasi).
4. **Arsip Dokumen Pemilihan & Berita Acara:** Dokumen pendukung (SK, berita acara hasil, laporan CSV/PDF) disimpan pada bucket privat Supabase Storage dengan metadata di database. (`RECOMMENDATION`)
5. **Arsip Pengumuman:** Pengumuman lama dapat diarsipkan (`archived_at`) agar tidak menumpuk di halaman publik namun tetap tercatat sebagai riwayat komunikasi panitia.

---

## 4. Ketentuan Arsip Historis dari Database Lama (`RECOMMENDATION`)

Untuk mempertahankan rekam jejak pemilihan dari aplikasi E-Voting sebelumnya tanpa mewarisi struktur atau celah keamanannya:

1. **Sumber Historis Read-Only:** Database PostgreSQL lama hanya dipakai sebagai sumber data historis; Supabase menjadi database utama aplikasi baru.
2. **Kuratasi & Pemetaan:** Struktur database lama (`polls`, `positions`, `options`, `voter_tokens`, `votes`) tidak wajib dipertahankan; data dipetakan dan divalidasi terlebih dahulu ke skema arsip baru (detail pemetaan di `DATABASE.md`).
3. **Imutabilitas Operasional:** Seluruh data arsip historis hasil migrasi masuk dengan status `archived` (dan flag `is_legacy_archive = true`) serta **tidak boleh dapat diubah atau dihapus** melalui fitur operasional aplikasi baru.
4. **Kontrol Akses RLS:** Hak baca data arsip diatur ketat melalui Supabase RLS sesuai peran pengguna dan kebijakan visibilitas masing-masing pemilihan.
5. **Perlindungan Privasi & Anti-Korelasi:** Data sensitif pemilih/token tidak dimigrasikan dalam bentuk yang dapat digunakan kembali, dan relasi antara identitas pemilih/token dengan pilihan individual **tidak boleh terbentuk** akibat proses migrasi.
6. **Backup Sumber Asli:** Backup database PostgreSQL lama wajib tetap disimpan sebagai sumber pemulihan hingga seluruh hasil migrasi diverifikasi kebenarannya dan masa retensi berakhir.

> **`PENDING DECISION`**: Metode migrasi, cakupan pemilihan historis yang dipindahkan, serta durasi retensi backup database lama dan anonimisasi data pemilih menunggu persetujuan pemilik proyek.
