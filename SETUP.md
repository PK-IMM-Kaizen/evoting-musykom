# Panduan Menjalankan Aplikasi Secara Lokal (`SETUP.md`)

Dokumen ini menjelaskan cara menjalankan fondasi aplikasi E-Voting baru secara lokal.

## 1. Prasyarat

- **Node.js** `>= 20.x` (diuji pada `v24.19.0`)
- **npm** `>= 10.x` (diuji pada `12.2.0`)
- Proyek **Supabase** (opsional pada tahap pratinjau fondasi, wajib untuk fase auth & database)

## 2. Instalasi & Menjalankan Server Lokal

1. **Instal dependensi:**
   ```bash
   npm install
   ```

2. **Siapkan environment variables:**
   Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Isi nilai `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `VOTE_TOKEN_PEPPER` jika sudah memiliki proyek Supabase.
   > **Catatan:** Jangan pernah memasukkan kredensial database PostgreSQL lama (`go-voting`) ke `.env.local`.

3. **Jalankan mode pengembangan:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000) di browser.

4. **Menjalankan untuk beberapa perangkat dalam 1 jaringan Wi-Fi / LAN:**
   Jika bilik suara menggunakan beberapa perangkat (laptop/tablet/HP) yang mengakses server lokal:
   ```bash
   npm run dev:lan
   # atau untuk mode produksi (setelah npm run build):
   npm run start:lan
   ```
   - Gunakan `start:lan` untuk pemilihan sungguhan. `dev:lan` hanya untuk pengembangan dengan data fiktif.
   - Mode LAN memakai HTTP tanpa enkripsi. Gunakan Wi-Fi khusus panitia yang berkata sandi.
   - Pastikan **Windows Defender Firewall** mengizinkan akses Node.js / port `3000` pada jaringan *Private*.
   - Di Panel Panlih (`/admin/elections/[id]`), kolom **Host / IP LAN** otomatis mendeteksi IP Wi-Fi laptop Anda (misal `http://192.168.x.x:3000`) untuk link dan QR Code bilik suara.

## 3. Perintah Verifikasi Kualitas Kode

- **Type-check TypeScript:** `npm run typecheck`
- **Linting ESLint:** `npm run lint`
- **Cek format Prettier:** `npm run format:check`
- **Build produksi lokal:** `npm run build`
- **Tes otomatis:** `npm test`. Tes database dan Server Action membutuhkan Postgres **lokal** (bukan Supabase), misalnya:
  ```bash
  docker run --rm -d -p 5433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17
  TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres npm test
  ```
  Tes membuat database sementara berisi data fiktif, lalu menghapusnya. Tanpa `TEST_DATABASE_URL`, tes tersebut dilewati.

## 4. Endpoint Kesehatan Fondasi

- `GET /api/health` — Mengembalikan status server dan indikator apakah environment Supabase sudah terkonfigurasi (tanpa membocorkan secret).
