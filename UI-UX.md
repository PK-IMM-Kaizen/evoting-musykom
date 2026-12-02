# UI/UX Design Specification — Aplikasi E-Voting Baru

---

## 1. Hasil Audit UI/UX Aplikasi Lama

Berdasarkan pemeriksaan terhadap komponen dan halaman Nuxt.js pada `frontend/app/`:

### Hal Positif yang Layak Dipertahankan
1. **Tata Letak Bilik Suara yang Fokus (`v/[slug].vue`):** Tanpa sidebar/header admin saat memilih (`layout: false`), menggunakan kartu kandidat dengan foto rasio persegi (`aspect-square`), indikator centang yang jelas, dan penghitung progres pilihan (`Terpilih: X / 13`).
2. **Tampilan Cetak Kupon Token (`print/[id].vue`):** Format siap cetak A4 dengan garis potong putus-putus, ikon gunting, dan penanda `TERPAKAI` pada token yang sudah digunakan.
3. **Dukungan Mode Terang & Gelap (*Dark/Light Mode*):** Tersedia di `Header.vue` menggunakan class `.dark` Tailwind CSS.
4. **Live Leaderboard dengan Animasi (`polls/result/[slug].vue`):** Menampilkan peringkat, persentase, dan sorotan khusus untuk kandidat yang masuk kuota pemenang.

### Masalah & Kekurangan UI/UX yang Ditemukan
1. **Tidak Ada Halaman Publik & Navigasi Awal:** Halaman `/` langsung melakukan redirect paksa ke `/login` (`index.vue`), sehingga publik atau pemilih yang tidak tahu tautan `/v/[slug]` tidak memiliki portal informasi, daftar pemilihan aktif, maupun pengumuman.
2. **Tidak Ada Halaman Konfirmasi Suara:** Di `v/[slug].vue`, tombol *"Kirim Suara Sekarang"* langsung mengirim suara ke server tanpa layar ringkasan pilihan, sehingga pemilih berisiko salah kirim tanpa sempat meninjau ulang.
3. **Popover Visi & Misi Rentan Terpotong:** Kotak visi & misi menggunakan `absolute top-[102%]` di dalam grid kartu (`v/[slug].vue`), yang berpotensi tertutup kartu lain atau terpotong pada layar mobile kecil.
4. **Komponen Pencarian Mati:** Input *"Cari judul pemilihan..."* di `polls/index.vue` tidak terhubung ke state maupun fungsi filter.
5. **Tidak Ada Manajemen Edit & Detail Pemilihan:** Setelah polling dibuat lewat `CreatePollModal.vue`, admin tidak memiliki halaman detail untuk mengedit kandidat, melihat daftar token, atau mencabut token tertentu.
6. **Identitas Visual Terikat Satu Acara:** Teks **"Musykom XVIII"** dan logo statis `assets/logo.jpg` tertulis langsung di `login.vue`, `Sidebar.vue`, `v/[slug].vue`, dan `print/[id].vue`.

> **`PENDING DECISION` (Identitas Visual):** Apakah aplikasi baru tetap menggunakan identitas visual dan palet warna merah-emas (`#DE1B1E`, `#A51013`, `#FCE14B`) milik *Musykom*, atau dibuat netral/dapat dikonfigurasi per organisasi melalui pengaturan sistem? Oleh karena itu, dokumen ini **tidak mengunci** palet warna final sebelum keputusan disetujui.

---

## 2. Konsep Desain & Prinsip UX Baru

1. **Kejelasan Alur Pemilih (*Zero-Confusion Voting*):** Pemilih dipandu langkah demi langkah: Verifikasi → Pilih Kandidat per Jabatan → Tinjau & Konfirmasi → Selesai.
2. **Umpan Balik Jelas & Aksesibel:** Mengganti pop-up generik dengan dialog/modal aksesibel (*focus trap*, dukungan keyboard) dan pesan error yang informatif tanpa membocorkan detail teknis server.
3. **Pemisahan Tegas Ruang Publik, Bilik Suara, dan Panel Admin:** Masing-masing memiliki layout dan navigasi tersendiri agar pemilih tidak terganggu oleh elemen administrasi.
4. **Penandaan Jelas Arsip Historis (*Read-Only*):** Pada halaman Manajemen Arsip dan Hasil Arsip, data historis (termasuk hasil migrasi dari database lama) menampilkan lencana *"Arsip Historis (Read-Only)"* tanpa tombol ubah/hapus operasional.
5. **Desain Responsif Mobile-First:** Kartu kandidat, modal visi/misi (menggunakan *Drawer/Modal* di mobile, bukan *absolute popover*), dan tabel admin (berubah menjadi *card list* atau *horizontal scroll* rapi di layar kecil).

---

## 3. Arsitektur Informasi & Navigasi

```mermaid
flowchart TD
    Public["Portal Publik (/)"] --> Info["Informasi Pemilihan (/elections/[slug])"]
    Public --> Announce["Pengumuman (/announcements)"]
    Public --> Results["Hasil Pemilihan (/results/[slug])"]
    Info --> VoteEntry["Verifikasi Bilik Suara (/vote/[slug])"]
    VoteEntry --> Ballot["Pilih Kandidat per Jabatan"]
    Ballot --> Confirm["Konfirmasi Pilihan"]
    Confirm --> Receipt["Bukti Selesai Memilih"]

    Login["Login (/login)"] --> AdminDash["Dashboard Admin (/dashboard)"]
    Login --> VoterDash["Dashboard Pemilih (/voter/dashboard) - Opsional Mode DPT"]
    AdminDash --> AdminElec["Manajemen Pemilihan (/elections)"]
    AdminElec --> AdminCand["Kandidat & Pengaturan Jabatan"]
    AdminElec --> AdminVoter["Pemilih / Token & Cetak (/elections/[id]/print)"]
    AdminDash --> AdminArchive["Manajemen Arsip & Historis (/archives)"]
    AdminDash --> AdminAnnounce["Manajemen Pengumuman (/announcements)"]
    AdminDash --> AdminAudit["Audit Log (/audit-logs)"]
    AdminDash --> AdminSettings["Pengaturan Akun (/settings)"]
```

---

## 4. Daftar Halaman yang Direncanakan

### A. Halaman Publik & Pemilih
| Halaman | Rute | Fungsi Utama |
|---|---|---|
| **Halaman Publik (Beranda)** | `/` | Menampilkan daftar pemilihan aktif/akan datang, status pemilihan, dan pengumuman terbaru. |
| **Informasi Pemilihan & Kandidat** | `/elections/[slug]` | Deskripsi pemilihan, jadwal mulai-selesai, aturan jumlah pilihan, dan daftar lengkap profil/visi/misi kandidat. |
| **Halaman Pemungutan Suara** | `/vote/[slug]` | Gerbang verifikasi token/DPT dan bilik suara interaktif multi-jabatan. |
| **Konfirmasi Suara** | *(Step di `/vote/[slug]`)* | Ringkasan seluruh kandidat terpilih per jabatan dengan tombol *Ubah Pilihan* dan *Kirim Suara Final*. |
| **Status & Bukti Partisipasi** | *(Step akhir `/vote/[slug]`)* | Konfirmasi bahwa suara telah masuk secara anonim ke kotak suara. |
| **Hasil Pemilihan** | `/results/[slug]` | Menampilkan grafik/peringkat perolehan suara (terbuka sesuai `result_visibility`: `live` atau `after_close`, termasuk hasil arsip & statistik partisipasi agregat). |
| **Arsip & Riwayat Pemilihan** | `/history` | Daftar pemilihan yang telah selesai/diarsipkan beserta periode, status, dan tautan ke detail kandidat & hasil akhir (publik *read-only*, tanpa data pemilih/token). |
| **Login** | `/login` | Autentikasi Admin/Panitia/Auditor (serta Pemilih apabila mode akun DPT diaktifkan). |
| **Dashboard Pemilih** *(Kondisional)* | `/voter/dashboard` | Khusus jika mode DPT aktif: daftar pemilihan yang berhak diikuti pemilih & status sudah/belum memilih. (`PENDING DECISION`) |

### B. Halaman Administrator
| Halaman | Rute | Fungsi Utama |
|---|---|---|
| **Dashboard Administrator** | `/dashboard` | Statistik ringkas (total pemilihan, aktif, partisipasi), daftar pemilihan aktif, dan akses cepat. |
| **Manajemen Pemilihan** | `/elections` & `/elections/[id]` | Buat, edit (saat `draft`), publikasikan, buka/tutup pemilihan, serta konfigurasi jabatan. |
| **Manajemen Kandidat** | *(Tab di `/elections/[id]`)* | Tambah, ubah, urutkan, dan unggah foto kandidat ke Supabase Storage. |
| **Manajemen Pemilih / Token** | *(Tab di `/elections/[id]`)* & `/elections/[id]/print` | Generate batch token / impor DPT, pantau status penggunaan, revoke token, dan cetak kupon A4. |
| **Manajemen Arsip** | `/archives` | Daftar pemilihan terarsip (`archived` termasuk arsip historis migrasi *read-only*), tempat sampah (*soft delete*), fitur *Restore*, *Anonimisasi*, dan *Hard Delete* (Super Admin). |
| **Manajemen Pengumuman** | `/admin/announcements` | Buat, edit, publikasikan, dan arsipkan pengumuman. |
| **Audit Log** | `/audit-logs` | Tabel kronologis aktivitas sistem dengan filter aksi & tanggal (Super Admin & Auditor). |
| **Pengaturan** | `/settings` | Ganti kata sandi akun aktif, profil, dan preferensi tema. |

---

## 5. Komponen Reusable yang Direncanakan

- **Layout & Navigasi:** `PublicNavbar`, `AdminSidebar`, `AdminHeader`, `ThemeToggle`, `StatusBadge` (`draft`, `scheduled`, `active`, `closed`, `archived`, `legacy_archive`).
- **Pemilihan & Kandidat:** `ElectionCard`, `CandidateCard`, `CandidateDetailModal` (menggantikan popover visi/misi yang rentan terpotong), `PositionFormBuilder`.
- **Bilik Suara:** `TokenVerifyForm`, `BallotProgressBar`, `BallotSummaryConfirm`, `VoteSuccessReceipt`.
- **Hasil & Laporan:** `ResultLeaderboard`, `ParticipationProgress`, `ExportReportButton`.
- **Umum & Keamanan UI:** `ConfirmActionDialog`, `EmptyState`, `DataTablePagination`, `SearchFilterBar`.

---

## 6. Alur Pengguna Utama (*User Flow*)

```mermaid
sequenceDiagram
    actor V as Pemilih
    participant UI as Bilik Suara (/vote/slug)
    participant API as Server / RPC cast_vote()

    V->>UI: Buka tautan pemilihan & masukkan Token
    UI->>API: Verifikasi token & status pemilihan
    API-->>UI: Valid (Tampilkan Jabatan 1..N)
    loop Untuk setiap Jabatan
        V->>UI: Pilih kandidat sesuai min/max kuota
        V->>UI: Buka modal Visi & Misi (opsional)
    end
    V->>UI: Klik "Tinjau Pilihan"
    UI-->>V: Tampilkan Halaman Konfirmasi Suara
    alt Ingin mengubah pilihan
        V->>UI: Klik "Ubah Pilihan" -> kembali ke Bilik Suara
    else Yakin dengan pilihan
        V->>UI: Klik "Kirim Suara Final"
        UI->>API: Kirim payload pilihan + token
        API-->>UI: Transaksi sukses (Token hangus, suara tersimpan anonim)
        UI-->>V: Tampilkan layar "Suara Berhasil Disimpan"
    end
```

---

## 7. Standar Responsivitas

- **Mobile (`360px - 639px`):** Grid kandidat 1-2 kolom, navigasi admin menggunakan *slide-over drawer*, modal visi/misi *full-sheet*, tombol aksi utama *full-width* dengan tinggi minimal `44px` (*touch-friendly*).
- **Tablet (`640px - 1023px`):** Grid kandidat 2-3 kolom, sidebar admin dapat diciutkan (*collapsible*).
- **Desktop (`>= 1024px`):** Grid kandidat 3-5 kolom (optimal untuk layar laptop bilik suara dan monitor *quick count*), tabel manajemen dengan paginasi.
- **Media Cetak (`@media print`):** Khusus halaman `/elections/[id]/print` dan berita acara hasil, menyembunyikan seluruh navigasi dan memaksa latar belakang putih bersih ukuran A4.
