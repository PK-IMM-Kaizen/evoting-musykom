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

4. **Menjalankan untuk bilik suara di LAN:** ikuti [DEPLOYMENT_LAN.md](./DEPLOYMENT_LAN.md). Pemilihan sungguhan wajib lewat HTTPS. Pengujian di Supabase sungguhan: [STAGING.md](./STAGING.md). Pindah laptop atau ganti kepengurusan: [HANDOVER.md](./HANDOVER.md).

   `npm run dev:lan` membuka mode pengembangan ke jaringan lewat HTTP. Gunakan hanya dengan data fiktif.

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
