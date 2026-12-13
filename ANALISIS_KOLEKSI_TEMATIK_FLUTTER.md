# Analisis Mengapa Koleksi Tematik Belum Terbaca di Flutter (`pustaka`)

Dokumen ini merangkum hasil audit kode di proyek Flutter (`/Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka`) dan data aktual di Supabase untuk menjelaskan penyebab **Koleksi Tematik** belum terbaca atau tidak muncul dengan benar di aplikasi Flutter.

---

## 1. Kondisi Data Aktual di Supabase

Dari pengecekan langsung ke tabel `folders` dan `system_settings` di Supabase:
- Terdapat **4 koleksi** di tabel `folders`:
  1. `Brosur Ahad Pagi 1994-2025` (`slug: brosur-ahad-pagi-1994-2025`) → **statusnya nonaktif** karena terdaftar di `system_settings.disabled_folders`, sehingga memang disembunyikan di Web dan Flutter.
  2. `Maqalah` (`slug: maqollah`, **8 brosur**)
  3. `Notulensi Guru Daerah` (`slug: catatan-gurda`, **25 brosur**)
  4. `Hadits pilihan` (`slug: hadits-pilihan`, **5 brosur**)

Artinya, **data di Supabase ada dan dapat diakses oleh `anonKey`**, sehingga masalahnya berada di sisi **sinkronisasi offline, skema SQLite, dan tampilan Flutter**.

---

## 2. Akar Masalah di Proyek Flutter (`pustaka`)

### A. `OfflineSyncManager` & SQLite (`database_helper.dart`) Tidak Menyimpan `folders` Maupun `folder_id`
- **Lokasi:**
  - `lib/database/database_helper.dart` (baris 321–335, skema tabel `brosur`)
  - `lib/services/offline_sync_manager.dart`
  - `lib/utils/cache_helper_offline.dart`
- **Masalah:**
  - Tabel SQLite lokal `brosur` di Flutter **tidak memiliki kolom `folder_id`**, dan `OfflineSyncManager` tidak ikut menyinkronkan daftar `folders` dari Supabase saat unduh arsip awal (`InitialSyncScreenV2`) maupun *delta sync*.
  - Akibatnya:
    1. Saat user membuka halaman `BrosurScreenV2` dalam kondisi offline (atau pertama kali masuk sebelum cache Hive terisi), `_folderThemes` bernilai kosong (`[]`), sehingga bagian **Koleksi Tematik Brosur** (`if (_folderThemes.isNotEmpty)`) **tidak dirender sama sekali**.
    2. Di `BrosurCollectionScreenV2` (`lib/screens_v2/brosur_collection_screen_v2.dart` baris 225–230), fallback offline mencoba mengecek:
       ```dart
       if (b['folder_id'] != null && b['folder_id'].toString() == folderId.toString())
       ```
       Karena kolom `folder_id` tidak ada di SQLite `brosur`, `b['folder_id']` **selalu `null`**. Fallback lalu mengandalkan pencocokan nama koleksi di `judul`, sehingga brosur dalam koleksi *Maqalah*, *Hadits pilihan*, dan *Notulensi Guru Daerah* **gagal terbaca saat offline**.

### B. Koleksi Tematik Tersembunyi di Dalam Tab `Tema` (Bukan Tab / Menu Tersendiri)
- **Lokasi:** `lib/screens_v2/brosur_screen_v2.dart` (baris 1218–1242)
- **Masalah:**
  - Daftar `Koleksi Tematik Brosur` tidak memiliki tab khusus seperti di Web (`/admin/data-brosur/koleksi` atau `/koleksi`), melainkan digabung di atas daftar **Tema Dalil** pada tab `Tema`.
  - Di `home_screen_v2.dart` juga tidak ada pintasan langsung menuju Koleksi Tematik.

### C. Ketergantungan Pada Query Online `BrosurScreenV2` (`timeout 8s`) & Cache Hive `CacheHelper`
- **Lokasi:** `lib/screens_v2/brosur_screen_v2.dart` (baris 144–217 & 315)
- **Masalah:**
  - Daftar `folders` hanya diambil ketika `_reloadAllData()` di `BrosurScreenV2` berhasil memanggil Supabase online dalam batas 8 detik. Jika gagal/timeout atau `CacheHelper.isOnline()` bernilai `false`, daftar koleksi tidak pernah diperbarui dari sync utama.
  - Selain itu pada baris 315 (`if (visibleFolders.isNotEmpty) _folderThemes = visibleFolders;`), jika semua koleksi di-disable di Web, state lama tidak dikosongkan.

### D. Query `BrosurCollectionScreenV2` Tidak Pakai Paginasi & Tidak Menyimpan `folder_id` ke SQLite
- **Lokasi:** `lib/screens_v2/brosur_collection_screen_v2.dart` (baris 202–208)
- **Masalah:**
  - Query `.from('brosur').select('id, judul, slug, tahun').eq('folder_id', folderId)` tanpa `.range(...)` akan terpotong di **1000 baris** apabila sebuah koleksi memiliki lebih dari 1000 brosur (seperti arsip tahunan).

---

## 3. Rencana Solusi Perbaikan

1. **Tambahkan Kolom `folder_id` & Tabel `folders` di SQLite (`database_helper.dart`):**
   - Migrasi `ALTER TABLE brosur ADD COLUMN folder_id TEXT` pada `onUpgrade` + tabel `folders (id TEXT PRIMARY KEY, name TEXT, slug TEXT, description TEXT, updated_at TEXT)`.
2. **Sertakan `folders`, `disabled_folders`, & `folder_id` di `OfflineSyncManager`:**
   - Saat sinkronisasi awal & *delta sync*, simpan `folders` dan `brosur.folder_id` ke SQLite sehingga Koleksi Tematik **selalu terbaca 100% baik online maupun offline**.
3. **Perbaiki Fallback Offline di `BrosurCollectionScreenV2`:**
   - Gunakan query SQLite `WHERE folder_id = ?` agar isi koleksi *Maqalah*, *Hadits pilihan*, dan *Notulensi Guru Daerah* tetap tampil penuh meski tanpa internet.
4. **Perjelas Akses UI di `BrosurScreenV2`:**
   - Pastikan state `_folderThemes` selalu di-update (termasuk saat `visibleFolders` kosong) dan pertimbangkan menampilkan section/tab **Koleksi Tematik** yang jelas di halaman Brosur maupun Beranda.
