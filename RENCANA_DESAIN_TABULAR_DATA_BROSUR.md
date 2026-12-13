# Rencana Desain Tabular & Loader Halaman Data Brosur Admin

Dokumen ini merangkum pembaruan UI/UX dan state loading untuk tiga halaman manajemen brosur:
- `http://localhost:3000/admin/data-brosur`
- `http://localhost:3000/admin/data-brosur/koleksi`
- `http://localhost:3000/admin/data-brosur/kategori/tahun`

---

## 1. Masalah Saat Ini (`AdminDataBrosurView.tsx`)
1. **Masih Ada Tab Bar di Atas Konten**:
   - Baris 1191–1231 masih menampilkan *segmented tab bar* (`Daftar Brosur | Koleksi Tematik | Kategori / Tahun`), padahal navigasi sudah dipisah ke kelompok sidebar **DATA BROSUR**.
2. **Tampilan Belum Konsisten Tabular**:
   - **Daftar Brosur** (`/admin/data-brosur`) masih memakai daftar kartu vertikal (`div` list), bukan tabel tabular (`<table>`).
   - **Koleksi Tematik** (`/admin/data-brosur/koleksi`) masih memakai grid kartu 3 kolom, bukan tabel tabular (`<table>`).
   - Hanya **Kategori / Tahun** yang sudah berbentuk `<table>`.
3. **Loader Belum Menyeluruh & Ada Flash Empty State / Fallback Dummy**:
   - `loading` hanya dipakai di tab `brosur` (`fetchBrosurs()`), sedangkan `fetchMetadata()` (yang memuat `folders`, `availableYears`, `folderCounts`, `yearCounts`, serta `totalBrosurs`) belum memiliki state `metadataLoading`.
   - Akibatnya, saat masuk ke `/admin/data-brosur/koleksi` atau `/admin/data-brosur/kategori/tahun`, layar sempat menampilkan *"Koleksi tidak ditemukan"* / *"Kategori / Tahun tidak ditemukan"* serta angka `0` sebelum data asli selesai dimuat.
   - Pada catch/error `fetchMetadata()`, masih ada `fallbackYears` (data dummy/statis).

---

## 2. Rancangan Desain Baru

### A. Hapus Tab Bar → Ganti dengan 3 Card Ringkasan Interaktif
Tanpa *segmented tab bar*, bagian atas menampilkan **3 Summary Card** modern yang rapi, sejajar, dan dapat diklik untuk berpindah halaman:
1. **Card 1 — Daftar Brosur** (`/admin/data-brosur`)
   - Ikon `FileText`, angka total edisi real-time (`totalBrosurs`), dan indikator aktif (border & ring emerald saat di rute `/admin/data-brosur`).
2. **Card 2 — Koleksi Tematik** (`/admin/data-brosur/koleksi`)
   - Ikon `FolderArchive`, angka total koleksi (`folders.length`), dan indikator aktif saat di rute `/koleksi`.
3. **Card 3 — Kategori / Tahun** (`/admin/data-brosur/kategori/tahun`)
   - Ikon `Calendar`, angka total kategori/tahun (`availableYears.length`), dan indikator aktif saat di rute `/kategori/tahun`.

> Saat `metadataLoading === true`, angka pada card menampilkan shimmer/spinner mini (bukan `0` atau data dummy).

---

### B. Desain Tabular Penuh untuk Ketiga Halaman

Seluruh halaman memakai kontainer tabel yang seragam: `bg-white rounded-2xl border border-zinc-200/80 shadow-2xs overflow-hidden` dengan header tabel `bg-zinc-50/80 border-b border-zinc-200/70 text-[11px] font-bold text-zinc-500 uppercase tracking-wider`.

1. **Tabel Daftar Brosur (`/admin/data-brosur`)**:
   - **Kolom**:
     1. **Judul & Edisi** (judul brosur, slug/nomor ringkas, badge `DRAFT` bila belum terbit)
     2. **Kategori / Tahun** (pill klik-filter tahun/kategori)
     3. **Koleksi Tematik** (badge koleksi + tombol cepat ubah koleksi)
     4. **Status Dalil / Hadits** (badge `Ter-ekstrak (N)` atau `Belum Di-ekstrak`)
     5. **Aksi** (Lihat Publik, Edit, Hapus)

2. **Tabel Koleksi Tematik (`/admin/data-brosur/koleksi`)**:
   - **Kolom**:
     1. **Nama Koleksi & Slug** (ikon folder, nama koleksi, slug `/koleksi/...`, deskripsi singkat)
     2. **Urutan & Status Tampil** (badge `Aktif` / `Disembunyikan` + tombol toggle tampil)
     3. **Jumlah Brosur** (badge jumlah edisi + tautan filter brosur di koleksi tersebut)
     4. **Aksi** (Tambah Brosur ke Koleksi, Atur Urutan, Edit, Hapus)

3. **Tabel Kategori / Tahun (`/admin/data-brosur/kategori/tahun`)**:
   - Mempertahankan struktur `<table>` yang sudah ada dengan penyelarasan gaya visual (kolom **Kategori / Tahun**, **Slug URL Publik**, **Jumlah Edisi**, **Aksi**).

---

### C. Loader Setiap Masuk Halaman (Tanpa Data Dummy)
1. **State `metadataLoading`**:
   - Diinisialisasi `true`, di-set `true` di awal `fetchMetadata()`, dan `false` di blok `finally`.
   - Menghapus penggunaan data dummy fallback (`fallbackYears`); jika data kosong setelah loading selesai, tampilkan empty state asli.
2. **Loader Konsisten di Ketiga Halaman**:
   - Setiap masuk ke `/admin/data-brosur`, `/admin/data-brosur/koleksi`, atau `/admin/data-brosur/kategori/tahun`:
     - Selama `loading` (untuk brosur) atau `metadataLoading` (untuk koleksi & kategori/tahun) bernilai `true`, tampilkan **loading state bersih di dalam area tabel** (spinner + pesan kontekstual: *"Memuat daftar brosur..."*, *"Memuat koleksi tematik..."*, *"Memuat kategori & tahun..."*) tanpa menampilkan baris dummy atau pesan *"tidak ditemukan"*.

---

## 3. Checklist Implementasi
- [x] Tambah state `metadataLoading` di `AdminDataBrosurView.tsx` dan hapus `fallbackYears` dummy.
- [x] Hapus segmented tab bar dan ganti dengan 3 Summary Card interaktif.
- [x] Ubah tampilan Daftar Brosur (`/admin/data-brosur`) menjadi tabel tabular `<table>` + loader khusus saat `loading`.
- [x] Ubah tampilan Koleksi Tematik (`/admin/data-brosur/koleksi`) dari grid card menjadi tabel tabular `<table>` + loader khusus saat `metadataLoading`.
- [x] Selaraskan tabel Kategori / Tahun (`/admin/data-brosur/kategori/tahun`) + tambah loader saat `metadataLoading`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
