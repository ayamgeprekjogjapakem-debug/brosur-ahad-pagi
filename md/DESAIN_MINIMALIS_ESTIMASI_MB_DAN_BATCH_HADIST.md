# Rancangan Pembaruan UI Minimalis, Estimasi MB, & Unduhan Hadits Bertahap (100–500/Batch)

Dokumen ini disusun sebagai **rancangan sebelum eksekusi kode** untuk menyempurnakan tampilan dan alur unduhan offline di Flutter & API backend berdasarkan kondisi saat ini (termasuk evaluasi tampilan [`InitialSyncScreenV2`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/initial_sync_screen_v2.dart), [`DownloadProgressDialog`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/download_progress_dialog.dart), [`SyncDatabaseProgressDialog`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/sync_database_progress_dialog.dart), dan [`UpdateDataContentCard`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/update_data_card.dart)).

---

## 1. Masalah yang Ditemukan Saat Ini

1. **Belum Ada Estimasi Ukuran (MB) di Layar Setup Awal (`InitialSyncScreenV2`):**
   - Pada layar `Unduh Database Pustaka`, user hanya melihat jumlah item (`700/1536 Brosur`, `114 Surah`), belum ada perkiraan **berapa MB total yang akan diunduh** dan **berapa MB masing-masing tahap**.
   - Teks pengantar di bagian atas terlalu panjang (4 baris) sehingga layar terasa penuh sebelum daftar item tampil.
2. **Angka Progres & Teks Terpotong di Bawah Layar:**
   - Pada progres Brosur (`2/3 Mengunduh Brosur MT... 700/1536 Brosur`), teks terpotong elipsis (`...`), dan pencapaian unduhan antara total tersimpan di HP (`700`) vs sisa unduhan batch (`836`) belum terpisah rapi.
   - Indikator status di kartu yang sedang aktif hanya berupa spinner kecil polos tanpa info persentase, batch aktif, atau ukuran MB yang sudah masuk.
3. **Download Hadits API Fallback Masih Sekali Tarik Penuh:**
   - Endpoint [`/api/sync/delta`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/delta/route.ts) sudah membatasi `limit=400`, namun fallback [`GET /api/hadist/items`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts) belum dipanggil bertahap dengan pagination (`limit` + `offset`). Jika fallback aktif saat unduhan awal, ribuan baris ditarik sekaligus dalam 1 request tanpa checkpoint batch per 100–500 hadits.
4. **Notifikasi & Dialog Download Masih Tumpang Tindih:**
   - Ada 2 dialog progres berbeda yang berjalan di layar berbeda (`DownloadProgressDialog` di Beranda dan `SyncDatabaseProgressDialog` di Pusat Database), ditambah SnackBar, chip AppBar (`Ada Update`), dan push lokal `showBrosurNotification` yang bisa muncul bersamaan.

---

## 2. Rancangan Solusi Terpadu

### A. Perkiraan Ukuran (MB) yang Terukur & Konsisten (`SyncSizeEstimator`)

Menambahkan helper estimasi terpusat (dipakai bersama oleh `InitialSyncScreenV2`, `UpdateDataContentCard`, `SyncDatabaseProgressDialog`, dan `HomeScreenV2`):

1. **Sumber Data Estimasi (Server + Fallback Lokal):**
   - Di [`GET /api/sync/manifest`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/manifest/route.ts), tambahkan metadata ringan `estimated_avg_bytes` (atau hitung di client dengan konstanta terkalibrasi bila manifest versi lama):
     - **Al-Qur'an:** `~46 KB` per surah yang belum ada + `~120 KB` daftar surah (maksimal `~5.2 MB` untuk 114 surah).
     - **Brosur MTA:** `~25 KB` per brosur yang belum terunduh (contoh: sisa `836` brosur ≈ `~20.4 MB`).
     - **Hadits API:** `~1.5 KB` per hadits yang belum tersimpan/berubah (contoh: `2.400` hadits ≈ `~3.5 MB`).
2. **Tampilan Total & Sisa MB di Awal dan Saat Berjalan:**
   - **Sebelum unduh:** tampilkan chip ringkas total sisa unduhan, misal: **`Total sisa unduhan: ~23.9 MB`**.
   - **Per kartu modul:** tampilkan sisa ukuran spesifik modul yang masih kurang saja, contoh:
     - Al-Qur'an (sudah 114/114): badge **`Selesai • 0 MB`** (hijau minimalis)
     - Brosur MTA (kurang 836 dari 1.536): badge **`~20.4 MB`**
     - Hadits API (estimasi 2.400 hadits): badge **`~3.5 MB`**
   - **Saat proses unduh berjalan:** tampilkan progres MB real-time berdasarkan item/batch yang sudah masuk, misalnya **`9.2 / 20.4 MB`** (berdasarkan jumlah item tersimpan atau ukuran respons HTTP `bodyBytes.length`).

---

### B. Desain UI Lebih Minimalis (`InitialSyncScreenV2` & Dialog Terkait)

Merampingkan tampilan `InitialSyncScreenV2` agar bersih, lega, dan informatif dalam sekali pandang:

1. **Header Ringkas (1 Baris Subjudul + Pill Total MB):**
   - Judul: **`Database Offline`**
   - Subjudul singkat (maksimal 2 baris): `"Urutan wajib: Al-Qur'an → Brosur → Hadits API"`
   - Pill info kapasitas di bawah subjudul: icon cloud + **`Estimasi sisa: ~23.9 MB`** (hilang otomatis bila semua sudah `0 MB`).
2. **Kartu 3 Tahap Minimalis (Tanpa Teks Bertumpuk / Terpotong):**
   Setiap kartu hanya memuat **3 elemen bersih**:
   - **Kiri:** Ikon kecil + Judul singkat (`1. Al-Qur'an`, `2. Brosur MTA`, `3. Hadits API`)
   - **Tengah (Sub-baris):** Info pencapaian singkat, mis. `114 / 114 Surah` • `700 / 1.536 Brosur` • `750 / 2.400 Hadits`
   - **Kanan:**
     - Jika selesai: centang hijau + `Selesai`
     - Jika sedang berjalan: badge **`45% • ~11.2 MB`** (tanpa spinner kecil yang nyaris tak terlihat)
     - Jika terkunci: ikon gembok tipis + **`~3.5 MB`**
3. **Panel Info File Aktif di Bawah List (Pengganti 1 Baris Terpotong):**
   - Baris atas: nama bagian/berkas aktif secara utuh tanpa terpotong (`Mengunduh Brosur MTA • Batch 4/17`)
   - Progress bar ramping (`6 px`)
   - Baris bawah kiri & kanan:
     - Kiri (pencapaian item): **`900 / 1.536 brosur (+200 baru)`**
     - Kanan (pencapaian ukuran & persen): **`4.9 / 20.4 MB (24%)`**

---

### C. Unduhan Hadits API Bertahap per 100–500 Hadits (`Batch + Checkpoint`)

Memastikan baik jalur utama (`/api/sync/delta`) maupun jalur fallback (`/api/hadist/items`) berjalan bertahap dan dapat dilanjutkan (*resumable*):

1. **Backend Next.js ([`app/api/hadist/items/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts)):**
   - Saat ini `limit` pada `/api/hadist/items` hanya memotong hasil akhir atau tidak mendukung pagination cursor/offset.
   - Tambahkan dukungan query **`limit`** (dibatasi aman, mis. rentang `100–500` untuk mode batch sinkronisasi) dan **`offset`** (atau `cursor_id`) pada mode daftar hadits (`GET /api/hadist/items?limit=250&offset=0`), serta kembalikan metadata:
     ```json
     {
       "items": [...],
       "total": 2450,
       "limit": 250,
       "offset": 0,
       "has_more": true,
       "next_offset": 250
     }
     ```
   - Tetap pertahankan kompatibilitas penuh bila `offset` tidak dikirim (untuk caller pencarian web yang sudah ada).

2. **Backend Delta ([`app/api/sync/delta/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/delta/route.ts)):**
   - Sesuaikan `limit` default request hadits dari Flutter ke **`250` hadits per batch** (berada aman di rentang **100–500 hadits** per langkah agar tiap request cepat < 2 detik, ringan di memori HP, dan progress bar terasa halus).

3. **Mesin Sync Flutter ([`OfflineSyncManager.syncHaditsIncremental`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart)):**
   - Konstanta configurable: `static const int hadistBatchSize = 250;` (rentang valid `100..500`).
   - Alur bertahap tiap batch 250 hadits:
     1. Ambil 1 batch (`250` hadits) → **tunggu selesai & simpan ke SQLite dulu (`saveHaditsSearchResult`)**.
     2. Simpan checkpoint progres (`sync_state('hadist').pending_cursor` atau `pending_offset`), `last_server_total`, serta akumulasi byte yang diterima.
     3. Emit callback **pencapaian unduhan** secara terstruktur (`HadistBatchProgress`):
        - `batchIndex` / `totalBatches` (mis. `Batch 3 dari 10`)
        - `processedCount` / `serverTotal` (mis. `750 / 2.450 hadits`)
        - `downloadedBytes` / `estimatedTotalBytes` (mis. `1.1 / 3.5 MB`)
     4. Setelah batch ke-N sukses tersimpan ke SQLite, baru lanjut ke batch ke-(N+1).
     5. Jika salah satu batch gagal (setelah 2x retry), proses **berhenti aman di batch tersebut** tanpa menandai selesai dan menyimpan pencapaian terakhir agar nanti langsung lanjut dari batch berikutnya.

---

### D. Aturan Anti Tumpang Tindih Notifikasi & Informasi File

Agar seluruh informasi download di aplikasi **selalu konsisten, jelas, dan tidak bertumpukan**:

1. **Satukan 1 Komponen Progress Dialog (`SyncDatabaseProgressDialog`):**
   - Hentikan pemakaian dua dialog progress berbeda di aplikasi. [`HomeScreenV2`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/home_screen_v2.dart) dan [`UpdateBrosurScreenV2`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/update_brosur_screen_v2.dart) sama-sama memakai **`SyncDatabaseProgressDialog`** (atau state `SyncProgressState` terpadu) yang hanya menampilkan item pending dengan estimasi MB & file aktif yang sama.
   - [`DownloadProgressDialog`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/download_progress_dialog.dart) bisa diarahkan menjadi wrapper/alias atau disederhanakan agar tidak terjadi perbedaan teks status.
2. **Satu Kanal Notifikasi Per Konteks (Aturan Prioritas Visual):**
   - **Saat layar `InitialSyncScreenV2` atau popup `SyncDatabaseProgressDialog` sedang terbuka di depan user:**
     - **Matikan SnackBar duplikat** (`ScaffoldMessenger.showSnackBar`) dan tahan popup `showUpdateDataDialog` supaya tidak menumpuk di layar.
     - Semua info file aktif, persentase, batch, dan MB tampil di **1 tempat saja** di layar/dialog tersebut.
   - **Saat dialog ditutup ("Lanjutkan di Latar Belakang"):**
     - Tampilkan **1 indikator status ringkas saja** di AppBar (`Mengunduh 45% • 9.2 MB` yang jika diketuk membuka kembali dialog progres).
     - Saat unduhan benar-benar selesai di background atau terhenti karena error, barulah tampil **1 SnackBar** yang jelas (`ScaffoldMessenger.of(context).clearSnackBars()` dipanggil lebih dulu agar tidak antre bertumpuk).
   - **Notifikasi Status Bar (`NotificationService.showBrosurNotification`):**
     - Jangan memanggil notifikasi lokal status bar untuk brosur yang sedang masuk dalam proses unduhan massal/awal; tampilkan hanya untuk **brosur edisi baru terpisah** saat app sudah lewat setup awal dan bukan saat `manualReload` / dialog unduh sedang terbuka.
3. **Standar Format Info File yang Sedang Diunduh:**
   Setiap progres menggunakan format 2 baris tetap yang tidak pernah bertabrakan:
   - **Baris File/Tahap Aktif:**
     - Al-Qur'an: `Al-Qur'an • Surah <namaLatin> (<urutan>/<total>)`
     - Brosur: `Brosur MTA • Batch <ke>/<totalBatch> (<selesai>/<target>)`
     - Hadits API: `Hadits API • Batch <ke>/<totalBatch> (<selesai>/<total> hadits)`
   - **Baris Pencapaian Data:**
     - `<itemTersimpan>/<totalItem> item  •  <mbTerunduh>/<totalMB> MB (<persen>%)`

---

## 3. Daftar File yang Akan Disentuh Saat Eksekusi

| Sisi | File | Rencana Perubahan |
| :--- | :--- | :--- |
| **Next.js API** | [`app/api/sync/manifest/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/manifest/route.ts) | Tambah perkiraan `estimated_bytes` / `avg_bytes` untuk brosur & hadits. |
| **Next.js API** | [`app/api/hadist/items/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts) | Tambah dukungan pagination `limit` + `offset` + `total` + `has_more` + `next_offset` untuk fallback bertahap per 100–500 hadits. |
| **Flutter Sync** | [`lib/services/offline_sync_manager.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart) | Tambah `SyncSizeEstimator`, metadata `estimatedBytes` di `SyncCheckSummary`, batching Hadits `250/step` (rentang 100–500) + checkpoint, dan info file/batch/MB di `runOrderedSync`. |
| **Flutter UI** | [`lib/screens_v2/initial_sync_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/initial_sync_screen_v2.dart) | Desain lebih minimalis, tampilkan estimasi MB total & per kartu, perbaiki info pencapaian item + MB agar tidak terpotong & angka sesuai progress nyata. |
| **Flutter UI** | [`lib/screens_v2/components/sync_database_progress_dialog.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/sync_database_progress_dialog.dart) | Tambah tampilan MB terunduh/total MB, batch aktif, serta info pencapaian download tanpa tumpang tindih. |
| **Flutter UI** | [`lib/screens_v2/home_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/home_screen_v2.dart) & [`lib/screens_v2/update_brosur_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/update_brosur_screen_v2.dart) | Satukan dialog progres ke `SyncDatabaseProgressDialog` & terapkan `clearSnackBars()` + aturan anti tumpang tindih notifikasi. |

---

## 4. Checklist Sebelum & Sesudah Eksekusi

- [ ] Review dan setujui rancangan di dokumen `.md` ini.
- [ ] Update API Next.js (`manifest` + pagination `limit`/`offset` di `/api/hadist/items`).
- [ ] Update `OfflineSyncManager` (batch Hadits 100–500 + checkpoint + `SyncSizeEstimator` + format info pencapaian).
- [ ] Redesign minimalis `InitialSyncScreenV2` + penyatuan dialog & notifikasi anti tumpang tindih di `HomeScreenV2`, `UpdateBrosurScreenV2`, dan `SyncDatabaseProgressDialog`.
- [ ] Verifikasi `npx tsc --noEmit`, `npm run build`, dan `flutter analyze` bebas error.
