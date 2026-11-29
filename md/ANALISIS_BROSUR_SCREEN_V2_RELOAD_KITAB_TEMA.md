# Analisis & Implementasi `BrosurScreenV2`: Reload, Pull-to-Refresh, Berdasarkan Kitab & Tema

Dokumen ini menjelaskan analisis teknis serta implementasi fitur baru pada [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart) dan layar pendukungnya di aplikasi Flutter **Pustaka**.

---

## 1. Masalah Sebelumnya pada `BrosurScreenV2`

Sebelum pembaruan, layar `Brosur Ahad Pagi` (`BrosurScreenV2`) masih memiliki keterbatasan:
1. **Daftar tahun statis & tidak ada fitur reload/pull-to-refresh:** Daftar tahun di-hardcode `2026..1995` dan tidak bisa menarik ulang terbitan baru saat layar ditarik ke bawah (*pull-to-refresh*) maupun lewat tombol refresh.
2. **Belum ada pengelompokan Berdasarkan Kitab:** Pengguna harus mengetik pencarian manual atau membuka menu lain untuk menelusuri dalil dan brosur berdasarkan kitab rujukan (`Bukhari`, `Muslim`, `Al-Qur'an`, dll.).
3. **Koleksi Tema hanya tersembunyi di Drawer:** Koleksi tematik (`folders`) sebelumnya hanya diakses lewat `HomeDrawer`, dan tema pembahasan dalil (`kelompok_hadist`) belum muncul langsung di layar arsip brosur.

---

## 2. Arsitektur Pembaruan yang Diimplementasikan

### A. Reload & Pull-to-Refresh ("Tarik ke Bawah untuk Update Hal Baru")
- **Widget `RefreshIndicator` + `AlwaysScrollableScrollPhysics`** membungkus `CustomScrollView` di [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart), ditambah tombol **Reload (`Icons.refresh_rounded`)** di AppBar.
- Saat dibuka maupun saat pengguna menarik layar ke bawah (`_reloadAllData`), aplikasi menjalankan:
  1. **Load Instan Data Lokal (< 20 ms)** lewat `DatabaseHelper.instance.getLatestBrosursAndYearsOffline()`, `getKitabSummaryOffline()`, `getTemaSummaryOffline()`, serta `CacheHelper.getLocalFolders()`.
  2. **Sinkronisasi Pembaruan Online (Paralel `Future.wait`):**
     - Mengambil **Terbitan Terbaru** dari tabel Supabase `brosur` (`order('tahun', ascending: false).order('created_at', ascending: false).limit(12)`) dan menampilkannya pada strip **Terbitan Terbaru** di bagian atas halaman (langsung bisa ditekan untuk membuka `DetailBrosurScreenV2`).
     - Menggabungkan daftar tahun baru secara dinamis (`_mergeYears`) sehingga tahun terbit terbaru otomatis muncul tanpa hardcode.
     - Memperbarui **Koleksi Tematik (`folders`)** dari Supabase (memfilter `disabled_folders` di `system_settings`) lalu menyimpan ke cache lokal via `CacheHelper.saveFolders`.
     - Memperbarui daftar **Tema Pembahasan Dalil** dari `GET https://www.ulilalbab.fun/api/hadist/kelompok` dan daftar **Kitab** dari `GET https://www.ulilalbab.fun/api/hadist/rawi` (kategori `mukharij`), digabung dengan hitungan lokal di SQLite.
  3. **Mode Offline Aman:** Jika tidak ada koneksi internet, proses reload tidak error dan tetap menampilkan arsip lokal beserta informasi status mode offline.

---

### B. 3 Mode Penjelajahan di `BrosurScreenV2`

#### 1. Tab **Tahun** (Arsip Berdasarkan Tahun)
- Grid kartu tahun dinamis (`1995` s.d. tahun terbaru dari server/lokal).
- Mengetuk kartu tahun membuka `BrosurYearScreenV2(year: year)`.

#### 2. Tab **Kitab** (Berdasarkan Kitab Rujukan)
- Menampilkan daftar kitab rujukan hadits (`HR. Bukhari`, `HR. Muslim`, `Al-Qur'an`, dll.) lengkap dengan nama Arab (`nama_arab`), jumlah dalil, serta jumlah brosur terkait.
- Sumber data: gabungan agregasi cepat SQLite lokal `DatabaseHelper.getKitabSummaryOffline()` dan katalog `mukharij` dari `/api/hadist/rawi`.
- Mengetuk kartu kitab membuka `HaditsSearchResultsScreen` dengan filter `initialRawiKitab` (`Offline-First` lewat `DatabaseHelper.getHaditsByFilterOffline`, dan fallback ke `/api/hadist/items?rawi_kitab=...`).

#### 3. Tab **Tema** (Koleksi Tematik Brosur & Tema Pembahasan Dalil)
Menyatukan dua sumber tema dari backend:
1. **Koleksi Tematik Brosur (`folders`)**: membuka langsung `BrosurCollectionScreenV2(folder: folder)` tanpa harus masuk lewat side drawer.
2. **Tema Pembahasan Dalil (`kelompok_hadist`)**: menampilkan daftar tema berwarna (`Aqidah & Tauhid`, `Shalat`, `Puasa & Ramadhan`, dll.) beserta statistik dalil/brosur; mengetuk item membuka `HaditsSearchResultsScreen` dengan filter `initialKelompokId` (mendukung pencarian offline lewat `DatabaseHelper.getHaditsByFilterOffline` maupun online `/api/hadist/items?kelompok_id=...`).

---

## 3. File yang Terkait & Diperbarui

| File | Peran Perubahan |
| :--- | :--- |
| [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart) | Menambahkan `RefreshIndicator`, tombol Reload AppBar, strip **Terbitan Terbaru**, serta segmented switcher **Tahun / Kitab / Tema**. |
| [database_helper.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart) | Menambahkan `getLatestBrosursAndYearsOffline`, `getKitabSummaryOffline`, `getTemaSummaryOffline`, dan `getHaditsByFilterOffline`. |
| [hadits_search_results_screen.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/hadits_search_results_screen.dart) | Menambahkan dukungan parameter filter `initialRawiKitab`, `initialKelompokId`, dan `filterTitle` (offline-first + fallback API). |
| [hadist_api_service.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/hadist_api_service.dart) | Mengirim parameter `search` hanya ketika tidak kosong agar filter `rawi_kitab` / `kelompok_id` tanpa kata kunci berjalan bersih. |

---

## 4. Saran Pengujian di Perangkat / Emulator
1. **Uji Pull-to-Refresh (`Terbaru Dipublikasikan`):** Tambah atau ubah satu brosur di Next.js `/admin/data-brosur/new`, lalu tarik ke bawah di halaman **Brosur Ahad Pagi** pada Flutter — verifikasi brosur baru langsung muncul di strip **Terbitan Terbaru** dan daftar tema/kitab ikut ter-refresh.
2. **Uji Tab Kitab & Tema (Online & Offline):** Buka tab **Kitab** (tap misalnya `HR. Bukhari`) dan tab **Tema** (baik **Koleksi Tematik Brosur** maupun **Tema Pembahasan Dalil**), lalu uji juga saat koneksi internet dimatikan setelah sinkronisasi offline dilakukan.
