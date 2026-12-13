# Rekap Lengkap Update Hari Ini (Web, `/admin`, & Flutter)

Tanggal: 13–14 Desember 2026  
Proyek:
- **Web & `/admin` (Next.js)**: `brosur-ahad-pagi`
- **Mobile App (Flutter)**: `pustaka`

---

## 1. Update Web (Publik, `/dashboard`, API, Performa & Database)

### A. Penyeragaman Nama Kitab Resmi & API
- **`utils/kitabCatalog.ts`**:
  - Mengubah nama tampilan `KITAB_CATALOG` ke nama kitab resmi (seperti `Shahih Bukhari`, `Shahih Muslim`, `Sunan Abu Dawud`, `Sunan At-Tirmidzi`, `Sunan An-Nasa'i`, `Sunan Ibnu Majah`, `Musnad Ahmad`, `Al-Muwaththa' Imam Malik`, `Sunan Ad-Darimi`, dll.) tanpa awalan `HR.`, sambil mempertahankan `id` / `slug` tetap utuh.
- **`app/api/hadist/items/route.ts`**:
  - Memperluas filter `rawi_kitab` menggunakan `KITAB_CATALOG` sehingga query dengan nama kitab resmi maupun slug tetap mencocokkan seluruh variasi alias di database.
- **`app/dashboard/hadist/kitab/page.tsx`**:
  - Menambahkan badge **`Total {kitabRows.length} Sumber Kitab Rujukan`** di header halaman agar konsisten dengan Flutter.

### B. Halaman Hadits & Optimasi Grafik (`recharts`)
- **`app/dashboard/hadist/components/HadistDashboardCharts.tsx`** & **`app/dashboard/hadist/page.tsx`**:
  - Memisahkan `BarChart` & `PieChart` (`recharts`) ke komponen `HadistDashboardCharts` dan me-load secara lazy (`next/dynamic(..., { ssr: false })`) agar bundle grafik tidak menghambat render awal.
  - Menambahkan cache `sessionStorage` (`hadist_dash_summary_v1`, TTL 60 detik) untuk `dashSummary` serta memoize `createClient()`.
- **`app/dashboard/hadist/generate/page.tsx`**:
  - Menambahkan `baseGeneratePath` dinamis via `usePathname()` agar mendukung rute `/admin/data-brosur/generate` maupun `/dashboard/hadist/generate`.
  - Menambahkan `showSnackbar` peringatan saat ekstraksi single/mass menghasilkan `0` dalil (menjelaskan indikasi tidak ada dalil atau `teks_bersih` kosong di mode Regex Lokal).

### C. Pengurutan Descending Terbaru di `/koleksi/[slug]`
- **`utils/folderSortHelper.ts`**:
  - Memperbarui `sortBrosursByFolderMode()` (`mode === 'default'`) agar mengurutkan **Tahun Terbaru (Descending)** lalu **Edisi/Judul Terbaru (Descending)** serta aman dari `NaN` pada kategori non-angka.
- **`app/koleksi/[slug]/page.tsx`** & **`app/koleksi/[slug]/KoleksiDetailClient.tsx`**:
  - Menambahkan full pagination `.range(from, from + 999)` agar koleksi besar (> 1.000 brosur) tidak terpotong, dengan `.order('tahun', { ascending: false }).order('judul', { ascending: false })` dan konversi aman pada `availableYears`.

### D. Perbaikan Bug Console & Optimasi Render Berulang
- **`app/bap/page.tsx`**:
  - Memperbaiki error duplikat key React (`'1952'`) dengan menormalisasi `d.tahun` via `parseInt(String(d.tahun), 10)` sebelum dimasukkan ke `Set`.
- **`utils/supabase/middleware.ts`** (`proxy.ts`):
  - Menghentikan pemanggilan `supabase.auth.getUser()` pada rute publik (`/bap/*`, `/`, `/quran`, `/koleksi/*`) sehingga tidak ada lagi delay ~600–882ms di `proxy.ts` untuk rute publik saat admin login.
- **`app/components/LiveClockText.tsx`**, **`app/admin/kalender/page.tsx`**, & **`app/dashboard/kalender/page.tsx`**:
  - Mengisolasi timer `setInterval(..., 1000)` ke komponen `<LiveClockText />` agar tidak me-render ulang seluruh halaman kalender setiap detik.
- **`prefetch={false}` pada `<Link>`**:
  - Ditambahkan pada `<Link>` di tabel/sidebar (`AdminSidebar.tsx`, `DashboardSidebar.tsx`, `AdminDataBrosurView.tsx`, `dashboard/hadist/generate/page.tsx`) untuk menghentikan prefetch `GET` massal otomatis.

### E. Sinkronisasi Judul Brosur ke Supabase (`scripts/rename-brosur-from-md.mjs`)
- Memperbarui kolom `judul` di tabel `brosur` Supabase (tanpa mengubah `slug` agar tautan `/bap/...` & cache Flutter tetap aman):
  - Dari `daftar_kajian_dan_analisis_kelengkapan_1996_2017.md`: **`408` berhasil diperbarui, `0` gagal** (verifikasi ulang: `417` sesuai).
  - Dari `daftar_kajian_1999_2016.md`: **`276` berhasil diperbarui, `0` gagal** (verifikasi ulang: `318` sesuai).
  - Dari `daftar_kajian_2011_2012_dan_2015_2016.md`: **`181` berhasil diperbarui, `0` gagal** (verifikasi ulang: `198` sesuai).

---

## 2. Update `/admin`

### A. Struktur Sidebar Baru (`AdminSidebar.tsx` & `AdminHeader.tsx`)
- **`DATA BROSUR`**: Diubah dari submenu dropdown menjadi **kelompok sidebar tersendiri** (*Semua Brosur*, *Koleksi Tematik*, *Kategori / Tahun*, *Tambah Brosur*).
- **`HADIST & DALIL`**: Dibuat kelompok sidebar tersendiri seperti `/dashboard/hadist` (*Hadist Sumber Brosur*, *Kitab & Sumber*, *Kelompok Tema*, *Sahabat / Perawi*, *Hadist 9 Imam*).
- **Penyatuan `/admin/hadist` & Rute Sub-halaman**:
  - `app/admin/hadist/page.tsx` diubah menjadi wrapper dari `@/app/dashboard/hadist/page` (memangkas 1.894 baris kode lama).
  - Menambahkan wrapper `app/admin/hadist/kitab/page.tsx`, `kelompok/page.tsx`, dan `sahabat/page.tsx`.
  - Menghapus rute `/admin/hadist/generate` dari sidebar sesuai permintaan, dan menyediakan `/admin/data-brosur/generate` (+ `[id]`) khusus untuk tombol aksi dari Kategori / Tahun.

### B. Desain Tabular & Loader Tanpa Data Dummy (`AdminDataBrosurView.tsx`)
- Menghapus tab bar atas dan card navigasi atas; menyatukan desain tabel **Daftar Brosur**, **Koleksi Tematik**, dan **Kategori / Tahun** mengikuti gaya `/dashboard/hadist/generate` (palet `slate`, kolom nomor urut `#`, loader di dalam `<tbody>`, dan footer paginasi menyatu di bawah tabel).
- Menambahkan `metadataLoading` dan menghapus `fallbackYears` dummy agar tidak muncul angka `0` palsu atau flash *"tidak ditemukan"* saat baru masuk halaman.

### C. Akurasi Data, Persentase, Estimasi & Paginasi URL
- **`fetchCounts()`**: Diperbaiki dengan full pagination `.range(from, from + 999)` agar seluruh `1.549+` brosur terhitung (tidak terpotong 1.000 baris).
- **Pemisahan `globalTotalBrosurs` vs `totalBrosurs` hasil filter** + **`hadistCountMap`** di `fetchParsingStats()`: memastikan kartu statistik atas dan kolom **Dalil** 100% akurat.
- **Filter `Belum Diparsing`**: Dihapus batasan `<= 150` ID; diganti query ID terurut berpaginasi agar halaman tabel selalu terisi penuh.
- **Tabel Kategori / Tahun (`/admin/data-brosur/kategori/tahun`)**:
  - Menambahkan kolom **Dalil Tertanam** (plus ringkasan global di bar filter).
  - Menambahkan kolom **Progress Parsing** (`%`, progress bar mini, `X sudah • Y belum`).
  - Menambahkan kolom **Estimasi Parsing** (`~X dtk / ~Y mnt` atau `Sudah Lengkap`).
  - Menyederhanakan kolom **Aksi** menjadi tombol ikon ringkas (`Eye`, `Sparkles`, `Plus`, `Trash2`).
  - Menambahkan sinkronisasi **slug URL paginasi `?page=2`, `?page=3`, ...** via `updatePageTahun`.

### D. Popup & PiP AI Generator Kategori (`CategoryGeneratePipModal.tsx`)
- Menambahkan **`CategoryGeneratePipModal`** langsung di `/admin/data-brosur/kategori/tahun`:
  - **Popup Modal** & **Mode PiP (Floating Mini Widget)** di pojok kanan bawah agar proses bisa di-minimize sambil tetap memantau tabel.
  - **Auto-Simpan DB per brosur** (`auto_save: true`): hasil tetap tersimpan jika dihentikan atau kuota AI habis.
  - **Auto-Reload Tabel** setiap 5 brosur tersimpan dan saat selesai, serta **Verifikasi langsung ke tabel `hadist_brosur`** di database (`Terverifikasi di Database: N dalil aktif tersimpan`).
  - **Notifikasi `showSnackbar`** (sukses / warning 0 dalil / berhenti / error) dan toggle **Kirim Notif Unduhan Flutter** (`sendHadistSyncPushNotification`).

---

## 3. Update Flutter (`pustaka`)

### A. Sinkronisasi Kitab, Top-5, & Load Bertahap `+5` (Component-Based)
- **`lib/screens_v2/brosur_screen_v2.dart`**:
  - Mengubah endpoint kitab dari `/api/hadist/rawi` ke `https://pustaka.mta.or.id/api/hadist/kitab` agar daftar, urutan, dan jumlah kitab sama 1:1 dengan Web `/dashboard/hadist/kitab` (dengan fallback SQLite offline).
  - Menghapus awalan `'HR. '` pada tampilan judul kitab di `brosur_screen_v2.dart` dan `kitab_detail_screen_v2.dart`.
- **Modularisasi ke `lib/screens_v2/components/brosur/`**:
  - `kitab_card.dart`: komponen `QuranKitabCard` & `HadistKitabCard`.
  - `brosur_kitab_section.dart`: komponen `BrosurKitabSection` dengan badge **`Total N Sumber`**, tampil **5 teratas dahulu**, tombol **`Muat 5 Kitab Lagi (X/Y)`** per klik, dan **`Ringkas ke 5 Teratas`**.
  - `brosur_tahun_section.dart`: komponen `BrosurTahunSection` untuk Tab Tahun.

### B. Perbaikan Klik Push Notifikasi Notif Bar & Efisiensi
- **`lib/services/notification_service.dart`** & **`lib/screens_v2/home_screen_v2.dart`**:
  - Menambahkan **Pending Notification Route** (`_queueOrHandleNotificationRoute` & `NotificationService.markAppReady()` di `HomeScreenV2.initState`) agar navigasi klik notifikasi saat *cold-start* tidak tertimpa `SplashScreen.pushReplacement`.
  - Menambahkan `_localNotifications.getNotificationAppLaunchDetails()` untuk menangani tap notifikasi lokal saat aplikasi tertutup (*terminated*).
  - Menambahkan routing eksplisit `screen == 'notification' || 'notifikasi' || 'notifications'` ke `NotificationScreenV2`, `_mergeRemoteData()`, dan `.catchError` fallback ke `NotificationScreenV2`.
  - Menambahkan cooldown 60 detik pada `syncRemoteAnnouncements()` serta cache `_unreadCountInitialized` pada `getUnreadCount()` / `refreshUnreadCount()`.
- **Pembersihan Dead Code V1**:
  - Mengaudit 56 file di `lib/screens/` dan menghapus 5 file yang benar-benar tidak terpakai (`book_reader_screen.dart`, `version_selection_screen.dart`, dan 3 file di `dummy/widgets/`).

---

## 4. Status Verifikasi Terakhir
- **Next.js (`npx tsc --noEmit`)**: Lulus dengan exit code `0`.
- **Flutter (`flutter analyze --no-pub lib/services/notification_service.dart lib/screens_v2/home_screen_v2.dart lib/screens_v2/brosur_screen_v2.dart lib/screens_v2/components/brosur/`)**: Lulus (`No issues found!`).
- **Skrip Rename Brosur (`scripts/rename-brosur-from-md.mjs`)**: Seluruh 3 daftar kajian (`1996–2017`, `1999–2016`, `2011–2012 & 2015–2016`) selesai dijalankan dengan `0` gagal.
