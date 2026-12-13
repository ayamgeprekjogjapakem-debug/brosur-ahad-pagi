# Daftar Update & Rencana Pengembangan

Dokumen ini merangkum seluruh perubahan yang **sudah diimplementasikan** dan daftar pekerjaan yang **akan di-update** berikutnya pada proyek **Pustaka MTA (Next.js & Flutter)**.

---

## 1. Sudah Di-update (Selesai)

### A. Ekstraksi AI, Generator Hadits & Sinkronisasi Flutter
- [x] **Notifikasi Push Flutter untuk Penyesuaian Data (`utils/hadistPushNotif.ts`)**
  - Helper bersama `sendHadistSyncPushNotification` mengirim notifikasi topik FCM `hadits_update` → `screen: 'update_brosur'` untuk aksi `extract`, `adjust`, dan `delete`.
  - Terpasang di `/dashboard/hadist/kitab/[slug]` (edit satuan, pindah kitab/status massal, Reverse DeepSeek satuan & batch, hapus satuan & massal), `/dashboard/hadist` (reset all), `/dashboard/hadist/generate`, dan `/admin/data-brosur`.
- [x] **Perbaikan Klasifikasi Kitab & `Sumber Tidak Dikenal` (`app/api/hadist/generate-ai/route.ts`)**
  - Memperluas prompt dan `normalizeRawiKitab` agar membaca nama kitab dari `perawi_sumber` dan sitasi `[...]` / `(...)` (termasuk kitab di luar Kutubut Tis'ah seperti *Al-Maudhu'at*, *Al-La'aliul Mashnu'ah*, *Nailul Authar*, *Fiqhus Sunnah*, *Al-Mughni*, *Durratun Nashihin*, *Bulughul Maram*, *Riyadhus Shalihin*, *Tafsir Ibnu Katsir*, *Muttafaq 'alaih*, dll.).
  - Mengurutkan **`Sumber Tidak Dikenal`** ke posisi **paling atas** di `/dashboard/hadist/kitab`.
- [x] **Halaman `/dashboard/hadist/generate`**
  - Filter tahun ringkas: default 1 dropdown tahun (`Semua Tahun` / per tahun), dan otomatis memunculkan 2 form (`Dari` – `Sampai`) saat memilih **`Range Tahun (Dari - Sampai)`**.
  - Sinkronisasi filter tahun & range ke URL (`?tahun=...` atau `?mode=range&dari=...&sampai=...`) serta restore otomatis saat halaman dimuat ulang.
  - **Simpan Parsial saat Token/Kuota Habis:** mengganti `Promise.all` dengan `Promise.allSettled` di `/api/hadist/generate-ai` sehingga batch yang sudah berhasil diekstrak **tetap tersimpan ke database** meskipun batch berikutnya gagal/kuota habis (`partial: true`), tanpa menandai hash brosur selesai penuh.
  - **Persistensi Pengaturan Generator:** menyimpan pilihan `DeepSeek AI / Regex Lokal`, `Auto-Simpan DB`, `Notif Unduhan Flutter`, `Status` (`Terverifikasi / Mentah`), dan `itemsPerPage` di `localStorage` (`hadist_generate_settings_v1`).
  - Menampilkan pesan error batch secara jelas apabila proses generate massal gagal.
- [x] **Migrasi Ekstraksi `/admin/data-brosur` ke AI (`app/admin/data-brosur/AdminDataBrosurView.tsx`)**
  - Mengubah parsing tunggal, parsing ulang, dan batch halaman aktif dari regex lama (`/api/hadist/generate-from-brosur`) ke AI (`/api/hadist/generate-ai`) + notifikasi sync Flutter.

### B. Halaman Publik Brosur (`/bap`) & Pencarian Beranda (`/`)
- [x] **Perbaikan Resolusi Slug Brosur 2017 (`utils/brosurLookup.ts`)**
  - Memperbaiki prioritas `findBrosurBySlugAndYear` agar URL seperti `/bap/2017/20170219a-2007` s/d `20171119` tidak lagi jatuh ke baris pertama yang mengandung angka `2007`.
- [x] **Header Logo & Menu Copy Dalil Kitab**
  - Mengganti ikon menu pada header `/bap/[year]/[slug]` (`HeaderBar.tsx`) dengan logo Pustaka MTA (`/images/logo_pustaka.png`).
  - Menambahkan tombol split **Copy** pada `/bap/kitab/[slug]` (contoh `/bap/kitab/nasai`) dengan pilihan **`Semuanya (Default)`**, **`Hanya Arabic`**, dan **`Artinya Saja`** serta tanda tangan `- Pustaka MTA`.
- [x] **Real-Time Topik Pencarian Populer di `/` (`app/api/search/popular/route.ts`, `app/page.tsx`)**
  - Menambahkan `force-dynamic` + `Cache-Control: no-store` agar angka `pencarian_populer` dari Supabase selalu tampil real-time dan ter-refresh saat kembali ke beranda.

### C. Sidebar & Navigasi
- [x] **Konsistensi Sidebar Aktif & Fitur *Resize***
  - `DashboardSidebar.tsx`: highlight aktif mendukung sub-halaman (`pathname.startsWith(item.href + '/')`), ditambah *drag-to-resize* lebar sidebar (`200px–380px`) dan tombol *hide* ikon (`72px`).
  - `MainSidebar.tsx`: menyaring item `Tahap Dev` (`/perawi`) agar hanya menu aktif yang tampil, ditambah *drag-to-resize* (`220px–420px`) dan tombol *hide* ikon (`82px`).

### D. Halaman Al-Qur'an (`/quran` & `/quran/juz`)
- [x] **Desain Baru `THE QURAN` & Reader (`/quran`, `/quran/juz`)**
  - Tampilan grid 3 kolom **THE QURAN** dengan tab **`Surah` | `Juz` | `Urutan Wahyu`** dan pengurutan `ASCENDING / DESCENDING`.
  - Halaman baca surah (`?surah=...`) dilengkapi **Sidebar Al-Qur'an khusus** (tab `Surah` | `Verse` 2-kolom dengan lompat ayat lintas halaman | `Juz`, dapat di-*resize* `240px–420px` & di-*hide*).
  - **Pencarian Fuzzy Per Kata** (`utils/fuzzySearch.ts` + `/api/hadist/kitab/[slug]/route.ts`) dengan sorotan `<mark>` pada kata yang cocok.
  - **Dual Header** (Header Brand `Pustaka MTA` yang menyusut saat scroll + Reading Sub-Header sticky dengan logo ke `/` dan garis progres baca mengikuti posisi scroll).
  - **Pengaturan `Arabic` & `Terjemahan`** (drawer kanan dengan live preview, toggle tampil/sembunyi, ukuran font `-`/`+`, gaya font, dan transliterasi Latin).
  - **Popup Pratinjau Note Brosur:** klik chip **Note Brosur** membuka popup pratinjau dulu dengan pilihan **`Tidak, Tetap di Sini`** atau **`Menuju Brosur`**.
  - **Catatan Kaki Resmi Kemenag RI (`/api/quran/footnotes`):** menampilkan angka superscript interaktif (`1`, `2`, dst.) di dalam terjemahan Indonesia beserta popup catatan kakinya.

### E. Standarisasi Font Arab `Scheherazade New` (Perbaikan Ligatur `لَا`)
- [x] **Next.js:** menambahkan `Scheherazade_New` (`--font-scheherazade`) di `app/layout.tsx` dan menggantikan fallback `'Traditional Arabic'` di `/quran`, `HighlightClient.tsx`, serta halaman `/hadist/...`.
- [x] **Flutter (`pustaka`):** menambahkan aset lokal `assets/fonts/ScheherazadeNew-Regular.ttf`, mendaftarkannya di `pubspec.yaml` untuk `TraditionalArabic` / `Traditional Arabic` / `ScheherazadeNew`, dan memperbarui label di `lib/providers/settings_provider.dart`.

### F. Design System Global Snackbar (Atas Kanan)
- [x] **Komponen Default Snackbar Atas-Kanan (`app/components/GlobalSnackbarHost.tsx`, `utils/snackbar.ts`, `app/layout.tsx`)**
  - Terpasang secara global di root `app/layout.tsx` (posisi `top-4 right-4` / atas kanan) dengan varian `success`, `info`, `warning`, dan `error`.
  - Terintegrasi ke `/dashboard/hadist/generate` (saat pengaturan berubah, ekstraksi selesai/parsial/gagal), `/dashboard/hadist/kitab/[slug]` (Reverse DeepSeek & notif sync Flutter), `/admin/data-brosur` (menggantikan snackbar bawah), `/quran` (copy ayat & reset pengaturan), dan `/bap/kitab/[slug]` (copy dalil).

### G. Detail Page Brosur & Edit Judul Inline (`/dashboard/hadist/generate`)
- [x] **Halaman Detail Brosur (`app/dashboard/hadist/generate/[id]/page.tsx`):**
  - Tombol **Lihat** pada baris brosur di `/dashboard/hadist/generate` kini membuka halaman detail `/dashboard/hadist/generate/[id]` yang menampilkan seluruh dalil terekstrak untuk brosur tersebut, edit judul langsung, hapus dalil satuan, dan **Generate Ulang AI**.
- [x] **Edit Judul Brosur Langsung di `/dashboard/hadist/generate` (`app/dashboard/hadist/generate/page.tsx`):**
  - Menambahkan tombol **Edit Judul** inline pada setiap baris tabel brosur, menyimpan ke tabel `brosur`, menampilkan snackbar atas-kanan, dan mengirim notifikasi sync Flutter bila aktif.

### H. Halaman Urutan Wahyu (`/quran/urutan-wahyu`)
- [x] **Desain 3 Kolom `THE QURAN` (`app/quran/urutan-wahyu/page.tsx`):**
  - Mengganti placeholder dengan daftar lengkap 114 surah berdasarkan urutan turunnya wahyu, dilengkapi header `Pustaka MTA`, tab `Surah | Juz | Urutan Wahyu`, pencarian *fuzzy*, pengurutan `ASCENDING / DESCENDING`, dan tautan langsung ke `/quran?surah=...`.

---

## 2. Akan Di-update (Rencana Berikutnya)

- [ ] **Kelanjutan Ekstraksi & Audit Kitab `Tidak Dikenal` (Tahun 2017–2025)**
  - Menjalankan ulang ekstraksi untuk brosur yang berstatus parsial atau masih memiliki dalil di `/dashboard/hadist/kitab/tidak-dikenal` setelah kuota/token AI diisi atau provider AI diganti.
- [ ] **Filter / Reset Angka Lama di `pencarian_populer` (Opsional)**
  - Memisahkan atau mereset hitungan pencarian historis/API internal vs pencarian pengguna web di `/` jika diperlukan statistik bersih dari awal.
- [ ] **Pengujian Visual & Build Rilis Flutter**
  - Verifikasi langsung tampilan font `ScheherazadeNew-Regular.ttf` (`لَا`) dan alur sinkronisasi delta notifikasi `hadits_update` di perangkat Android/iOS.
