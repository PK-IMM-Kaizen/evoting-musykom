# Project staging E-Voting

Project Supabase terpisah untuk menguji login, token, dan pengiriman suara di Supabase sungguhan. Isinya hanya data fiktif.

Pengujian ini tidak dilakukan di project yang berisi data asli, karena suara dan audit log di sana terkunci dan tidak bisa dihapus. Tes otomatis di repository memakai tiruan API Supabase, jadi tidak membuktikan integrasi dengan layanan Supabase.

## 1. Pilihan

Paket gratis membatasi setiap Owner atau Administrator pada dua project aktif, dihitung dari semua organisasi gratis yang mereka kelola.

| Pilihan | Biaya | Catatan |
|---|---|---|
| A. Organisasi Supabase kedua, dibuat dengan akun organisasi lain yang belum memakai kuotanya | gratis | **Disarankan.** Terpisah penuh dari data asli |
| B. Upgrade organisasi ke paket berbayar | berbayar | Project juga tidak dihentikan karena tidak aktif |
| C. Menghentikan sementara project lain | gratis | Hanya bila project itu memang tidak dipakai |

## 2. Menyiapkan

1. Buat organisasi dan project (pilihan A):
   1. Masuk ke Supabase dengan akun organisasi lain. Akun itu **tidak boleh** menjadi Owner atau Administrator di organisasi utama, karena kuotanya ikut terpakai. Aktifkan MFA.
   2. Buat organisasi baru dengan paket **Free**, misalnya `PK-IMM-Kaizen-Staging`.
   3. Buat project `evoting-staging` di region **Northeast Asia (Seoul)**, `ap-northeast-2`.
   4. Buat kata sandi database baru dan simpan di pengelola kata sandi. Jangan memakai ulang kata sandi project utama.
   5. Setelah project aktif, periksa bahwa versi Postgres-nya sama dengan project utama.
   6. Bila orang lain perlu melihatnya, undang sebagai **Developer**. Role itu tidak memakai kuota.
2. Matikan **Allow new users to sign up** di **Authentication → Sign In / Providers**.
3. Jalankan `supabase/migrations/0001` sampai `0005` berurutan di SQL Editor. Jangan mengimpor backup data asli.
4. Clone repository ke folder lain, misalnya `C:\evoting-staging`, lalu isi `.env.local` dengan URL dan key **staging** serta pepper baru yang berbeda. Isi langsung di file itu, dan jangan mengirim key lewat chat atau menyalin `.env.local` dari server utama.
5. `npm ci`, `npm run build`, lalu buat akun fiktif: `node scripts/create-superadmin.mjs <email> - "<Nama>"`.
6. Matikan server utama, nyalakan server dari folder staging, lalu jalankan `npm run check:server`. Pastikan **Project Supabase** yang tampil adalah staging.

## 3. Yang diuji

| Pengujian | Hasil yang benar |
|---|---|
| Login super_admin, election_admin, auditor | masuk sesuai hak akses |
| Akun role `voter`, kata sandi salah, percobaan berulang | ditolak, lalu dibatasi |
| Sesi setelah lebih dari satu jam | tetap masuk, karena token sesi diperbarui |
| Unggah foto JPG, PNG, WEBP di bawah 4 MB, dan file lain | tampil di bilik; file lain ditolak |
| Membuat, mencari, dan mencabut token | statistik sesuai |
| Suara biasa, token dipakai dua kali, token salah, token dicabut | hanya suara pertama yang diterima |
| Token yang sama dari dua perangkat bersamaan | tepat satu suara |
| Internet server diputus saat mengirim, lalu dikirim ulang | tidak ada suara ganda |
| Hasil sebelum dan sesudah pemilihan ditutup | mengikuti pengaturan visibilitas |
| Akses langsung ke API Supabase dengan publishable key | tidak bisa membaca token atau suara, dan tidak bisa menulis |
| Audit log | memuat tindakan panitia, tanpa token, email, atau pilihan |
| Backup dengan `pg_dump`, lalu `scripts/verify-backup.mjs` | `LULUS` |

Catat tanggal, commit, penguji, dan hasilnya. Setelah lulus, ulangi dari perangkat bilik lewat HTTPS LAN dengan daftar di [DEPLOYMENT_LAN.md §12](DEPLOYMENT_LAN.md#12-gladi-dan-daftar-periksa).

## 4. Setelah selesai

Matikan server staging. Project staging boleh dihapus seluruhnya karena hanya berisi data fiktif. Periksa nama dan ref project sebelum menghapus.
