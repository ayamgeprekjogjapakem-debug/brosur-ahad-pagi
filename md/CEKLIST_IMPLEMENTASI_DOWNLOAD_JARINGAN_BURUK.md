# Ceklist Implementasi Perbaikan Download Hadits Offline (Jaringan Buruk)

Referensi rencana: [SOLUSI_DOWNLOAD_HADIST_OFFLINE_JARINGAN_BURUK.md](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/md/SOLUSI_DOWNLOAD_HADIST_OFFLINE_JARINGAN_BURUK.md)

---

## 1. Perbaikan Bug Kritis (Selesai)

- [x] **Hapus batas `.clamp(batchIndex, 999)` penyebab `Invalid argument(s): 1000`**
  - Mengganti seluruh perhitungan total batch pada `syncHaditsIncremental` dengan helper aman [`OfflineSyncManager.calcTotalBatches`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart#L263-L273).
  - Teruji aman meskipun `batchIndex >= 1000` (misal `1000` dan `1500`) tanpa melempar `RangeError`.
- [x] **Stagnant / Duplicate Batch Guard (Anti-Loop `Batch 724/724` & Pemborosan Kuota)**
  - Menambahkan [`OfflineSyncManager.extractHadistItemId`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart#L303-L323) beserta pelacakan `seenIdsInRun` & `stagnantBatches` pada Jalur 1 (`/api/sync/delta`) maupun Jalur 2 (`/api/hadist/items`).
  - Jika server mengembalikan 2 batch beruntun tanpa 1 ID baru pun (`newIdsCount == 0`), sinkronisasi berhenti aman (`stagnantAborted = true`), tidak mengulang ratusan batch identik, dan menampilkan peringatan jaringan yang jelas ke UI.
  - Menjaga `isFullyComplete` tetap `false` jika proses terhenti karena data berulang (`!stagnantAborted`).

---

## 2. Optimasi Jaringan Buruk & Efisiensi Payload (Selesai)

- [x] **HTTP Keep-Alive + Kompresi GZIP di Flutter (`offline_sync_manager.dart`)**
  - Menggunakan 1 instance persisten `http.Client()` selama sesi `syncHaditsIncremental` dengan blok `try { ... } finally { client.close(); }` agar koneksi TCP/TLS dipakai ulang antar-batch.
  - Mengirim header `_compressedJsonHeaders` (`Accept-Encoding: gzip, deflate`, `Connection: keep-alive`, `Cache-Control: no-cache`).
- [x] **Adaptive Batch Size `50 – 300` (AIMD)**
  - Mengimplementasikan [`OfflineSyncManager.adaptBatchSize`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart#L276-L300) dimulai dari `initialAdaptiveHadistBatch = 150`.
  - Otomatis mengecil hingga `50` saat request gagal atau latensi `> 8000ms`, dan naik bertahap (`150 → 250 → 300`) bila 2 batch beruntun selesai `< 1800ms`.
- [x] **Backend Keyset Pagination (`after_id`) & Compact Payload (`compact=1`)**
  - Memperbarui [`GET /api/sync/delta`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/delta/route.ts) untuk mendukung parameter `after_id`, `compact=1` (menghapus key bernilai `null`, `undefined`, atau string kosong), serta mengembalikan `next_after_id`.
  - Memperbarui [`GET /api/hadist/items`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts) agar fast-path menghormati `!afterIdParam`, mengurutkan deterministik `.order('id', { ascending: true })` untuk offset pagination, mendukung `after_id`, `compact=1`, dan mengembalikan `next_after_id`.
  - Flutter mendukung checkpoint persisten `after_id:<id>` serta fallback `offset:<n>` agar unduhan terputus dapat disambung tepat dari ID terakhir.
- [x] **Offload Penyimpanan Batch SQLite + FTS5 ke Background Isolate (`database_helper.dart`)**
  - Memperbarui [`DatabaseHelper.saveHaditsSearchResult`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart#L1246-L1288) untuk memproses serialisasi JSON dan normalisasi Arab di [`_prepareHaditsBatchRowsIsolate`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart#L1937-L2028) via `Isolate.run` (`rawMaps.length >= 15`).
  - Membersihkan kode duplikat/konflik merge pada `getHaditsVocabulary`, `getBrosurVocabulary`, `getKitabSummaryOffline`, `_decodeAndRankHaditsRowsAsync`, dan `searchHaditsAndDalil`.

---

## 3. Verifikasi Teknis yang Sudah Dijalankan

| Proyek | Pemeriksaan | Hasil Aktual |
|---|---|---|
| Next.js | `npx tsc --noEmit` | Lulus (exit code `0`) |
| Next.js | `npm run build` | Lulus (`Compiled successfully in 11.5s`, `Finished TypeScript in 8.6s`, `141/141` halaman statis) |
| Flutter | `flutter analyze lib/services/offline_sync_manager.dart lib/screens_v2/components/sync_database_progress_dialog.dart lib/database/database_helper.dart` | Lulus (`No issues found!` dalam `1.7s`) |
| Flutter | `flutter analyze lib/database/database_helper.dart lib/services/offline_sync_manager.dart test/offline_sync_adaptive_test.dart` | Lulus (`No issues found!` dalam `1.5s`) |
| Flutter | `flutter test test/offline_sync_adaptive_test.dart test/search_fuzzy_and_highlight_test.dart` | Lulus semua (`+11: All tests passed!`) |

Unit test baru ditambahkan di [offline_sync_adaptive_test.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/test/offline_sync_adaptive_test.dart).

---

## 4. Yang Masih Perlu Dilakukan (Operasional & Pengembangan Opsional)

- [ ] **Deploy Update API Next.js ke Server Produksi (`www.ulilalbab.fun`)**
  - **Penting:** Endpoint `/api/hadist/items` dan `/api/sync/delta` di server produksi harus di-deploy dengan perubahan terbaru ini. Selama server produksi belum di-deploy dan masih mengembalikan 250 item yang sama, guard baru di Flutter akan langsung menghentikan sync di Batch ke-2 secara aman agar kuota tidak terbuang sia-sia.
- [ ] **Build & Uji Coba Perangkat Nyata**
  - Build APK/AAB Flutter terbaru dan uji unduhan awal `Hadits API` menggunakan koneksi seluler lemah atau throttling untuk memastikan progress `after_id` & `compact=1` berjalan hingga `100%`.
- [ ] **Opsional Jangka Menengah (Level 2 Roadmap)**
  - Menambahkan endpoint snapshot terkompresi `.ndjson.gz` dengan dukungan `HTTP Range` resume jika jumlah data hadits di masa depan melampaui `15.000+` item.
