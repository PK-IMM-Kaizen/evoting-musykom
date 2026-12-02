# Requirements Specification — Kebutuhan Sistem E-Voting Baru

---

## 1. Peran Pengguna (*User Roles*)

Pada aplikasi lama hanya terdapat 1 peran implisit yaitu `Admin` (tanpa pembagian wewenang) dan pemilih anonim pemegang `VoterToken`. Untuk aplikasi baru, struktur peran berikut dirancang agar sesuai prinsip *least privilege*:

| Peran | Deskripsi | Hak Akses Utama | Status |
|---|---|---|---|
| **Super Admin** | Pengelola tertinggi sistem. | Mengelola akun panitia/admin, konfigurasi global, melihat audit log, melakukan hard delete / anonimisasi pasca-retensi. **Tidak dapat melihat pilihan suara individu.** | `RECOMMENDATION` |
| **Election Admin / Panitia** | Pengelola operasional pemilihan. | Membuat & mengelola pemilihan, kandidat, pengumuman, kelayakan pemilih/token, membuka/menutup pemilihan, mengarsipkan, mengekspor hasil. | `CONFIRMED` |
| **Auditor / Saksi (Read-Only)** | Pengawas independen pemilihan. | Melihat statistik partisipasi, audit log aktivitas sistem, dan hasil agregat (tanpa hak ubah data dan tanpa akses ke pilihan individu). | `RECOMMENDATION` |
| **Voter (Pemilih)** | Peserta yang berhak memilih. | Melihat informasi pemilihan & kandidat, memverifikasi kelayakan/token, memberikan suara, dan melihat bukti partisipasi (*receipt* tanpa isi pilihan). | `CONFIRMED` |
| **Public / Guest** | Pengunjung halaman publik. | Melihat daftar pemilihan publik (jika diizinkan), profil kandidat, pengumuman, dan hasil pemilihan yang sudah dipublikasikan. | `RECOMMENDATION` |

> **`PENDING DECISION`**: Apakah peran `Auditor / Saksi` dan `Super Admin` terpisah dibutuhkan sejak rilis awal (MVP), atau cukup 2 peran admin (`Super Admin` + `Panitia`) dan `Pemilih`?

---

## 2. Kebutuhan Fungsional (*Functional Requirements*)

### A. Autentikasi & Manajemen Akses
- **FR-01:** Sistem harus menyediakan login aman untuk Administrator/Panitia menggunakan Supabase Auth (email & password, dengan dukungan MFA opsional). (`CONFIRMED`)
- **FR-02:** Sistem harus memverifikasi sesi dan peran pengguna di sisi server (Server Components, Server Actions, Route Handlers) dan di tingkat database melalui Supabase RLS. (`CONFIRMED`)
- **FR-03:** Sistem harus menyediakan mekanisme verifikasi pemilih sebelum masuk ke bilik suara (via Token Sekali Pakai dan/atau Akun Pemilih Terdaftar). (`CONFIRMED`, detail mode `PENDING DECISION`)

### B. Manajemen Pemilihan (*Election Management*)
- **FR-04:** Admin dapat membuat, mengubah (selama masih berstatus `draft`), mempublikasikan, membuka, menjeda/menutup, dan mengarsipkan pemilihan. (`CONFIRMED`)
- **FR-05:** Satu pemilihan mendukung multi-jabatan (*positions*), dan setiap jabatan memiliki konfigurasi batas pilihan (`min_choices` dan `max_choices`, misal tepat 1 atau tepat 13 untuk formatur). (`RECOMMENDATION` — meningkatkan aturan hardcoded 13 pada sistem lama)
- **FR-06:** Pemilihan memiliki status siklus hidup yang jelas: `draft`, `scheduled`, `active`, `closed`, `archived`. (`RECOMMENDATION`)
- **FR-07:** Sistem secara otomatis menolak pemungutan suara apabila status pemilihan bukan `active` atau waktu saat ini berada di luar rentang `starts_at` dan `ends_at`. (`CONFIRMED`)

### C. Manajemen Kandidat (*Candidate Management*)
- **FR-08:** Admin dapat menambah, mengubah (sebelum pemilihan aktif), dan menghapus kandidat pada masing-masing jabatan, termasuk nama, nomor urut, foto, visi, misi, dan biografi singkat. (`CONFIRMED`)
- **FR-09:** Foto kandidat diunggah dan disimpan pada Supabase Storage dengan validasi tipe MIME dan ukuran file. (`CONFIRMED`)

### D. Manajemen Pemilih & Token (*Voter & Eligibility Management*)
- **FR-10:** Admin dapat mengelola daftar kelayakan pemilih atau men-generate batch token pemilih secara kriptografis acak (`crypto.randomBytes`). (`CONFIRMED`)
- **FR-11:** Sistem harus menyediakan halaman/fitur cetak kupon token yang rapi (hanya menampilkan kode yang baru di-generate atau sesuai kebijakan keamanan) serta status penggunaan token (`used`/`unused`) tanpa menampilkan siapa memilih siapa. (`CONFIRMED`)
- **FR-12:** Admin dapat menonaktifkan (*revoke*) token atau mencabut kelayakan pemilih sebelum digunakan apabila terjadi kesalahan distribusi. (`RECOMMENDATION`)

### E. Proses Pemungutan Suara (*Voting Process*)
- **FR-13:** Pemilih dapat melihat daftar jabatan dan profil lengkap kandidat (termasuk visi & misi) sebelum menentukan pilihan. (`CONFIRMED`)
- **FR-14:** Sistem harus menampilkan **halaman/modal konfirmasi suara** berisi ringkasan seluruh pilihan pemilih sebelum suara dikirim secara final. (`RECOMMENDATION` — tidak ada di sistem lama)
- **FR-15:** Pengiriman suara harus dieksekusi dalam satu transaksi database atomik yang mengunci hak pilih (`has_voted = true` / `is_used = true`) dan menyimpan surat suara tanpa menyertakan identitas/token pemilih. (`CONFIRMED`)
- **FR-16:** Setelah suara tersimpan, pemilih mendapatkan layar konfirmasi sukses (dan opsional kode tanda terima partisipasi yang tidak memuat pilihan kandidat). (`RECOMMENDATION`)

### F. Penghitungan, Hasil, & Pengumuman
- **FR-17:** Sistem menghitung perolehan suara secara akurat langsung dari tabel surat suara (`votes`) atau agregasi terverifikasi, bukan sekadar *increment* manual yang rawan selisih. (`RECOMMENDATION`)
- **FR-18:** Admin dapat mengatur kebijakan visibilitas hasil pemilihan: `hidden` (hanya panitia), `live` (real-time publik), atau `after_close` (otomatis terbuka setelah pemilihan ditutup). (`RECOMMENDATION`)
- **FR-19:** Admin dapat mengekspor laporan rekapitulasi hasil pemilihan dan partisipasi dalam format CSV/PDF. (`CONFIRMED`)
- **FR-20:** Admin dapat membuat dan mempublikasikan pengumuman terkait jadwal, tata cara, atau hasil pemilihan. (`RECOMMENDATION`)

### G. Sistem Arsip, Arsip Historis, Pemulihan, & Audit Log
- **FR-21:** Sistem memisahkan mekanisme pengarsipan (`archive`), penghapusan sementara (`soft delete`), pemulihan (`restore`), anonimisasi data pemilih (`anonymize`), dan penghapusan permanen (`hard delete`). (`CONFIRMED`)
- **FR-22:** Setiap aksi administratif penting (login gagal/sukses, pembuatan/perubahan/penutupan pemilihan, generate/revoke token, ekspor laporan, arsip, restore, hapus) wajib tercatat di `audit_logs`. (`CONFIRMED`)
- **FR-23:** Data arsip historis (baik dari pemilihan baru yang diarsipkan maupun hasil migrasi database lama) bersifat **tidak dapat diubah (*immutable*)** melalui fitur operasional aplikasi baru dan hak aksesnya dikontrol oleh Supabase RLS. (`RECOMMENDATION`)

---

## 3. Kebutuhan Nonfungsional (*Non-Functional Requirements*)

| Kategori | Kode | Kebutuhan | Target / Metrik |
|---|---|---|---|
| **Keamanan** | NFR-01 | Kerahasiaan Suara | Tidak ada relasi langsung (`FK`) maupun tidak langsung antara identitas pemilih/token dan pilihan kandidat di database, proses migrasi, maupun log aplikasi. |
| **Keamanan** | NFR-02 | Perlindungan Brute Force | Pembatasan laju (*rate limiting*) pada endpoint login admin dan verifikasi token pemilih. |
| **Integritas** | NFR-03 | Anti-Double Voting | 0% kemungkinan satu token/pemilih mengirimkan suara lebih dari sekali bahkan pada skenario *concurrent request*. |
| **Performa** | NFR-04 | Waktu Respons | Halaman publik dan bilik suara termuat dalam `< 2 detik` pada koneksi standar; submit suara `< 1.5 detik`. |
| **Ketersediaan** | NFR-05 | Kesiapan Deployment | Berjalan tanpa state lokal pada Vercel Serverless + Supabase Managed PostgreSQL. |
| **Usabilitas** | NFR-06 | Responsivitas & Aksesibilitas | Dapat digunakan dengan baik di desktop (bilik suara/monitor) maupun ponsel/tablet (`>= 360px`), kontras warna memadai, dan navigasi keyboard dasar. |
| **Auditabilitas** | NFR-07 | Jejak Audit | Log audit bersifat *append-only* (tidak dapat diubah/dihapus oleh admin biasa). |

---

## 4. Aturan Bisnis (*Business Rules*)

1. **BR-01 (Satu Hak Pilih, Satu Kali Pakai):** Setiap pemilih/token yang sah hanya dapat mengirimkan satu kali pengiriman suara per pemilihan. Setelah berhasil, hak pilih langsung hangus secara atomik.
2. **BR-02 (Validitas Waktu & Status Pemilihan):** Suara hanya diterima jika `status = 'active'` dan waktu server berada dalam rentang jadwal pemilihan.
3. **BR-03 (Aturan Jumlah Pilihan per Jabatan):** Pada sistem lama, setiap jabatan mewajibkan **tepat 13 kandidat** (formatur). Pada sistem baru, jumlah minimum dan maksimum pilihan (`min_choices`, `max_choices`) **dikonfigurasi per jabatan** saat pembuatan pemilihan (`RECOMMENDATION`).
4. **BR-04 (Kunci Integritas Surat Suara):** Pemilih tidak boleh memilih kandidat yang sama lebih dari satu kali untuk jabatan yang sama dalam satu surat suara.
5. **BR-05 (Imutabilitas Pemilihan Aktif & Arsip):** Struktur jabatan dan daftar kandidat tidak boleh diubah setelah pemilihan berstatus `active` dan memiliki suara masuk. Data berstatus `archived` tidak boleh dapat diubah melalui fitur operasional aplikasi baru.
6. **BR-06 (Pemisahan Identitas & Pilihan):** Administrator dilarang memiliki fitur atau akses query untuk melihat pilihan kandidat dari pemilih tertentu—termasuk pada data hasil migrasi historis.

---

## 5. Kriteria Penerimaan (*Acceptance Criteria*) Umum

Proyek dianggap memenuhi standar kelayakan apabila:
- Seluruh alur utama (*end-to-end*): Pembuatan pemilihan → Unggah kandidat → Generasi/distribusi hak pilih → Verifikasi pemilih → Pemilihan & konfirmasi → Penutupan → Publikasi/ekspor hasil berjalan tanpa error.
- Pengujian konkurensi (*race condition test*) dengan mengirim 10+ request paralel menggunakan token yang sama hanya menghasilkan **tepat 1 suara sah** dan sisanya ditolak.
- Tidak ada kredensial/secret yang *hardcoded* di kode sumber, dan seluruh tabel terlindungi oleh kebijakan Supabase RLS yang terverifikasi.
- Tidak ada data suara yang hilang saat aplikasi di-redeploy atau server restart.
- Jika migrasi data historis disetujui, seluruh record arsip tervalidasi konsistensinya, bebas dari relasi identitas-pilihan, dan tidak dapat dimodifikasi dari antarmuka operasional.
