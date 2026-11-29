# Ringkasan Implementasi & Checklist — Delta Sync + Urutan Unduhan Ketat Offline Flutter

Dokumen ini merangkum seluruh komponen yang **telah dibuat dan diperbarui** untuk sistem unduhan offline anti-berulang (*incremental/delta sync*) dan aturan **urutan unduhan wajib** (`1. Al-Qur'an → 2. Brosur MTA → 3. Hadits API`) beserta checklist verifikasi sebelum rilis produksi.

---

## 1. Apa Saja yang Telah Dibuat

### A. Backend Next.js & Migrasi Database Supabase
1. **Migrasi Delta Sync & Log Penghapusan**
   - File: [`supabase/migrations/20261129000007_offline_delta_sync.sql`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/supabase/migrations/20261129000007_offline_delta_sync.sql)
   - Menambahkan kolom `updated_at` dan trigger auto-update pada tabel `brosur`, `hadist_brosur`, `folders`, `kelompok_hadist`, dan `master_rawi`.
   - Membuat tabel `sync_deletions`, RLS read publik, dan trigger `AFTER DELETE` (`log_brosur_deletion`, `log_hadist_deletion`) agar item yang dihapus di web juga terhapus di SQLite perangkat.

2. **Endpoint Ringkasan Versi (`Manifest`)**
   - File: [`app/api/sync/manifest/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/manifest/route.ts) (`GET /api/sync/manifest`)
   - Mengembalikan ringkasan ringan (`schema_version: 3`, `server_time`, `brosur`, `hadist`, dan `master`) sehingga HP cukup 1 request ringan untuk mengetahui apakah ada perubahan sejak sinkronisasi terakhir.

3. **Endpoint Unduhan Parsial (`Delta`)**
   - File: [`app/api/sync/delta/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/delta/route.ts) (`GET /api/sync/delta`)
   - Mendukung parameter `type=brosur|hadist|master`, `since`, `cursor`, dan `limit` untuk mengirim hanya data yang baru/diubah serta daftar penghapusan dari `sync_deletions`.

4. **Dokumen Desain & Analisis Terkait**
   - [`md/SKEMA_DOWNLOAD_OFFLINE_DELTA_ANTI_BERULANG_FLUTTER.md`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/md/SKEMA_DOWNLOAD_OFFLINE_DELTA_ANTI_BERULANG_FLUTTER.md) — skema arsitektur delta sync & penghapusan duplikasi unduhan.
   - [`md/SKEMA_NOTIFIKASI_PERUBAHAN_SPESIFIK_ADMIN_KE_MOBILE.md`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/md/SKEMA_NOTIFIKASI_PERUBAHAN_SPESIFIK_ADMIN_KE_MOBILE.md) — rancangan lanjutan notifikasi perubahan spesifik dari edit Admin/Super-Admin ke mobile.

---

### B. Aplikasi Mobile Flutter (SQLite + Mesin Sync + UI)
1. **Skema SQLite v3 & Pelacakan State Sinkronisasi**
   - File: [`lib/database/database_helper.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart)
   - Upgrade `_dbVersion = 3` dengan tabel `sync_state` (`getSyncState`, `upsertSyncState`), kolom `updated_at_server` & `has_full_content`, `getDownloadedSurahNumbers()`, `getDownloadedBrosurSlugs()`, `deleteOfflineBrosursBySlugsOrIds()`, dan `deleteOfflineHaditsByIds()`.

2. **Mesin Sinkronisasi Delta & Gerbang Urutan Ketat**
   - File: [`lib/services/offline_sync_manager.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart)
   - **Anti-berulang:** Cooldown otomatis 6 jam (`autoCheckCooldown`), pengecekan hemat via `/api/sync/manifest`, batch 50 slug resumable untuk Brosur, 1x delta/bulk fetch untuk Hadits API (menggantikan 45 request topik berulang), serta unduhan Al-Qur'an khusus surah yang belum tersimpan.
   - **Urutan ketat (`1. Al-Qur'an → 2. Brosur → 3. Hadits API`):**
     - `isQuranStageComplete()` mewajibkan daftar surah ada & seluruh 114 surah tersimpan.
     - `isBrosurStageComplete()` mewajibkan Al-Qur'an selesai **dan** unduhan batch Brosur tuntas tanpa chunk gagal (`is_initial_complete == 1`).
     - `syncBrosursIncremental(enforceOrder: true)` dan `syncHaditsIncremental(enforceOrder: true)` melempar `OrderedSyncGateException` bila dipanggil sebelum tahap prasyaratnya selesai.
     - `runOrderedSync(...)` dan `runSilentDeltaSync(...)` menghentikan seluruh pipeline seketika (`OrderedSyncResult.allCompleted == false`) bila ada tahap yang berhenti/gagal, sehingga **tidak akan pernah melompat ke tahap berikutnya**.

3. **Pembersihan Wrapper Cache Offline**
   - File: [`lib/utils/cache_helper_offline.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/utils/cache_helper_offline.dart)
   - Menghapus kode lama/dead-code pada `syncPopularHadistApiTopics`, `syncAllBrosurs`, dan `syncAllQuranSurahs`, serta menyatukan `hadistSyncTotalSteps = 1` agar seluruh pemanggil menggunakan `OfflineSyncManager`.

4. **Layar Setup Awal, Pusat Database, Beranda, & Dialog Progres**
   - [`lib/screens_v2/initial_sync_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/initial_sync_screen_v2.dart): Mengatur alur & daftar visual `1. Al-Qur'an → 2. Brosur → 3. Hadits API`, menampilkan status `Terkunci` sebelum prasyarat selesai, serta menampilkan banner peringatan jika berhenti di salah satu tahap.
   - [`lib/screens_v2/update_brosur_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/update_brosur_screen_v2.dart): Menghubungkan `_loadUpdates()` & `_downloadAllDataToOffline()` ke `OfflineSyncManager.runOrderedSync()`, sekaligus mengunci `_downloadBrosurOnly()` dan `_downloadSingleBrosur()` bila Al-Qur'an belum 114/114.
   - [`lib/screens_v2/home_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/home_screen_v2.dart): Memperbarui `_checkUpdates()` (cooldown 6 jam, `last_notified_slugs`, silent delta sync) dan `_downloadUpdates()` memakai `OfflineSyncManager.runOrderedSync()`.
   - [`lib/screens_v2/components/sync_database_progress_dialog.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/sync_database_progress_dialog.dart): Urutan progress dialog `1. Al-Qur'an → 2. Arsip Brosur MTA → 3. Hadits API` dengan dukungan status `hasError` bila berhenti di tengah tahap.
   - [`lib/screens_v2/components/update_data_card.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/update_data_card.dart): Urutan kartu dialog pembaruan menjadi `1. Al-Qur'an → 2. Brosur MTA → 3. Hadits API` disertai keterangan menunggu tahap sebelumnya.

---

## 2. Checklist Status Implementasi & Verifikasi

### A. Sudah Selesai & Terverifikasi di Kode
- [x] Migrasi SQL delta sync (`updated_at` & `sync_deletions`) dibuat di `supabase/migrations/20261129000007_offline_delta_sync.sql`
- [x] Endpoint `GET /api/sync/manifest` dan `GET /api/sync/delta` selesai dibuat
- [x] TypeScript check Next.js (`npx tsc --noEmit`) lulus tanpa error
- [x] Build produksi Next.js (`npm run build`) lulus (`141` route termasuk `/api/sync/manifest` dan `/api/sync/delta`)
- [x] Upgrade SQLite `_dbVersion = 3` + tabel `sync_state` selesai di `database_helper.dart`
- [x] Mesin delta sync + gate urutan ketat (`runOrderedSync`, `isQuranStageComplete`, `isBrosurStageComplete`) selesai di `offline_sync_manager.dart`
- [x] Dead code di `cache_helper_offline.dart` dibersihkan
- [x] Urutan & penguncian UI diterapkan di `initial_sync_screen_v2.dart`, `update_brosur_screen_v2.dart`, `home_screen_v2.dart`, `sync_database_progress_dialog.dart`, dan `update_data_card.dart`
- [x] Analisis statis Flutter (`flutter analyze` pada 7 file utama sync & UI yang terakhir diubah) lulus dengan hasil `No issues found!`

### B. Checklist Sebelum Rilis ke Produksi (Belum Dijalankan / Wajib Dicek Manual)
- [ ] **Terapkan migrasi ke Supabase:** jalankan [`20261129000007_offline_delta_sync.sql`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/supabase/migrations/20261129000007_offline_delta_sync.sql) via Supabase CLI (`supabase db push`) atau SQL Editor agar `updated_at` dan `sync_deletions` aktif di database live.
- [ ] **Deploy Next.js ke domain produksi (`ulilalbab.fun`):** pastikan `/api/sync/manifest` dan `/api/sync/delta` merespons HTTP `200`.
- [ ] **Uji skenario 1 — Install baru (data kosong):** jalankan unduhan dari `InitialSyncScreenV2` / `UpdateBrosurScreenV2`, pastikan **Al-Qur'an (114 Surah)** selesai lebih dulu, baru **Brosur MTA**, lalu terakhir **Hadits API**.
- [ ] **Uji skenario 2 — Internet putus di Tahap 1 (Al-Qur'an < 114):** matikan Wi-Fi/data saat surah masih berjalan; pastikan proses berhenti di Al-Qur'an, **tidak** melompat ke Brosur/Hadits, dan saat dilanjutkan hanya mengunduh sisa surah yang belum tersimpan.
- [ ] **Uji skenario 3 — Klik manual Brosur saat Al-Qur'an belum lengkap:** buka tab `Belum` di Pusat Database dan tekan `"Hanya Unduh Brosur"` atau ikon unduh satu brosur saat surah < 114; pastikan muncul pesan penolakan agar Al-Qur'an diselesaikan dulu.
- [ ] **Uji skenario 4 — Internet putus di Tahap 2 (Brosur batch):** pastikan proses berhenti di Brosur dan **Hadits API** tetap terkunci sampai seluruh batch Brosur selesai.
- [ ] **Uji skenario 5 — Anti-berulang setelah tutup/buka aplikasi:** setelah ke-3 tahap selesai 100%, tutup & buka ulang aplikasi (dan uji ulang setelah cooldown/manual refresh); pastikan tidak ada unduhan berulang dan hanya perubahan delta yang ditarik.
- [ ] **Uji skenario 6 — Hapus/edit data di Web:** edit atau hapus 1 brosur/hadits di Web lalu sinkronkan di mobile; pastikan hanya item tersebut yang ikut diperbarui/terhapus di SQLite HP.
- [ ] **Build APK / IPA & uji penuh:** jalankan `flutter build apk` / `flutter run --release` setelah migrasi Supabase dan deploy Next.js aktif.
- [ ] *(Opsional / Rencana Terpisah)* Implementasikan notifikasi perubahan spesifik per bagian dari Admin/Super-Admin Web ke Mobile sesuai [`SKEMA_NOTIFIKASI_PERUBAHAN_SPESIFIK_ADMIN_KE_MOBILE.md`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/md/SKEMA_NOTIFIKASI_PERUBAHAN_SPESIFIK_ADMIN_KE_MOBILE.md).
