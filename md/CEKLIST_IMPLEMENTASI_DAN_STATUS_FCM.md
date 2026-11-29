# Checklist Implementasi Perbaikan & Audit Status FCM Push Notifikasi

Dokumen ini mencatat status implementasi perbaikan 3 temuan utama pada aplikasi Flutter (`pustaka`) dan backend Next.js (`brosur-ahad-pagi`), hasil verifikasi teknis, serta audit kesiapan **Firebase Cloud Messaging (FCM)** untuk push notifikasi nyata ke perangkat pengguna.

---

## A. Checklist yang Sudah Diperbaiki & Diimplementasikan

### 1. Hadits API Batch Berkelanjutan & Ketahanan Jaringan Buruk
- [x] **Perbaikan Root Cause Berhenti di 250/7001 (`app/api/hadist/items/route.ts`)**
  - Fast-path `requestedLimit > 0` sekarang mengecek `offsetParam === null`, sehingga permintaan bertahap (`?limit=250&offset=0`, `offset=250`, dst.) selalu masuk ke jalur offset pagination dan mengembalikan `total`, `has_more`, serta `next_offset`.
- [x] **Konsistensi `total` pada Delta Sync (`app/api/sync/delta/route.ts`)**
  - Saat `type=hadist`, `offset === 0`, dan `!since`, endpoint menyertakan `{ count: 'exact' }` dan mengembalikan field `total`.
- [x] **Lanjut Otomatis Setelah Batch 250 & Pemulihan Gap Lokal (`lib/services/offline_sync_manager.dart`)**
  - `checkSyncStatus()` dan `syncHaditsIncremental()` kini memverifikasi `offlineCount < serverHadistTotal` dan memulihkan otomatis status `is_initial_complete` palsu jika masih ada selisih hadits.
  - Jalur Delta (`/api/sync/delta`) tidak lagi berhenti/mengembalikan sukses diam-diam jika batch ke-2+ gagal HTTP, melainkan melakukan handoff otomatis ke `/api/hadist/items?limit=250&offset=...`.
  - Di jalur `/api/hadist/items`, iterasi otomatis berlanjut jika `has_more == true`, `next_offset > offset`, `batchCount >= 250`, atau `(offset + batchCount) < serverTotal`.
- [x] **Ketahanan Jaringan Buruk + Notifikasi Non-Blocking + Retry Pass (`lib/services/offline_sync_manager.dart`, `lib/database/database_helper.dart`)**
  - Ditambahkan `getAppMeta` / `setAppMeta` di `DatabaseHelper` untuk menyimpan daftar `hadist_failed_offsets`.
  - Setiap batch melakukan retry hingga 3x dengan jeda progresif dan mengirim peringatan non-blocking (`isNetworkWarning = true`, `noticeMessage`).
  - Jika 1 batch tetap gagal sementara setelah 3 percobaan, offset dicatat ke `hadist_failed_offsets` agar **unduhan tetap melanjutkan ke batch berikutnya**, lalu diulang pada **Retry Pass** di akhir proses (berhenti aman dengan menyimpan progres hanya jika 4 batch berturut-turut putus total).
- [x] **Guard Badge `100% SELESAI` & Banner Info/Peringatan (`sync_database_progress_dialog.dart`, `home_screen_v2.dart`, `update_brosur_screen_v2.dart`, `initial_sync_screen_v2.dart`)**
  - `hadistDone` dan status `100% SELESAI` hanya aktif jika `isFullyComplete == true` (`OrderedSyncStage.completed`).
  - Ditampilkan banner info perpindahan batch (*biru*) dan banner peringatan jaringan buruk non-blocking (*amber*).

---

### 2. Pencarian Offline `< 2 Detik` & Animasi Loader 60fps Bebas Lag
- [x] **Isolasi UI Thread & Loader Tetap Berputar Halus (`lib/screens_v2/hadits_search_results_screen.dart`)**
  - Spinner pada `_buildLoader()` dibungkus `RepaintBoundary` agar memiliki layer render terpisah.
  - `_performSearch()` memberi jeda 1 frame (`Duration(milliseconds: 16)`) sebelum query database dijalankan sehingga `CircularProgressIndicator` mulai berputar mulus pada frame pertama.
- [x] **Offload Operasi Berat ke Background `Isolate.run` (`lib/database/database_helper.dart`)**
  - `_decodeAndRankHaditsIsolate`, `_extractVocabIsolate`, `_expandTermsWithVocabIsolate`, `_mapBrosurHitsToHaditsCardsIsolate`, `_buildKitabSummaryIsolate`, dan `_filterAndDecodeHaditsIsolate` dipindahkan ke top-level isolate.
- [x] **Optimasi `searchBrosur` & Urutan Fallback Cepat untuk Topik seperti `"yasinan"` (`lib/database/database_helper.dart`)**
  - `searchBrosur()` menggunakan kolom ringkas (`slug, judul, tahun, nomor_edisi, tanggal, substr(teks_polos, 1, 3000)`) tanpa menarik blob `konten_html`, serta mengurutkan FTS5 dengan `bm25(brosur_fts, 3.0, 1.0)`.
  - `searchHaditsAndDalil()` menjalankan **Brosur FTS5 Fast Path** langsung setelah FTS5 Hadits kosong, **sebelum** menyentuh koreksi typo kosakata, dengan hard stopwatch budget `< 1.500ms` agar pencarian offline selesai `< 2 detik`.

---

### 3. Detail Kitab Rujukan (`Juz → Halaman → Nomor`) Urut & Rapi
- [x] **Koneksi Navigasi Tab Kitab → `KitabDetailScreenV2` (`lib/screens_v2/brosur_screen_v2.dart`)**
  - Ketukan item pada `Berdasarkan Kitab Rujukan` kini membuka `KitabDetailScreenV2` (sebelumnya masih diarahkan ke `HaditsSearchResultsScreen`).
  - Entri `"Sumber Tidak Dikenal"` dirapikan tampilannya menjadi `"Sumber Belum Teridentifikasi"` tanpa awalan `"HR."` dan selalu diletakkan di bagian paling bawah daftar.
- [x] **Pengambilan Data Kitab Tanpa Terpotong Limit 150 (`lib/database/database_helper.dart`)**
  - `getHaditsByFilterOffline()` diperluas (`limit = 2500`) dengan pra-filter SQL `LOWER(kitab) LIKE ? OR LOWER(raw_json) LIKE ?` dan decode di `Isolate.run`.
- [x] **Parsing Angka Takhrij Multiformat & Tampilan Urut Terstruktur (`lib/screens_v2/kitab_detail_screen_v2.dart`)**
  - Ditambahkan `_normalizeIndicDigits()` untuk angka Arab-Timur (`٠١٢٣٤٥٦٧٨٩`) serta perbaikan regex pada `_parsePositiveInt()` agar rentang seperti `"120-122"` tidak terbaca `"120122"`.
  - `_extractTakhrijNumbers()` membaca field `juz`, `halaman`, `no_hadist` serta pola gabungan di `perawi_sumber`, `catatan`, dan format ringkas `juz/halaman`.
  - Setiap kartu menampilkan urutan `#Urut` serta pill eksplisit **`Juz`**, **`Hal.`**, **`No.`** secara berurutan (tetap tersortir numerik ketat `Juz → Halaman → Nomor`).

---

## B. Hasil Verifikasi Teknis Terbaru

| Pemeriksaan | Hasil | Detail |
|---|---|---|
| TypeScript Check Next.js (`npx tsc --noEmit`) | **Lulus (`exit 0`)** | 0 error TypeScript setelah perubahan API pagination. |
| Build Produksi Next.js (`npm run build`) | **Lulus (`exit 0`)** | Next.js 16.2.10 (Turbopack) sukses compile & generate 141 route (`with BypassSandbox`). |
| Static Analysis Flutter (`flutter analyze` pada 9 file terdampak) | **Lulus (`exit 0`)** | `No issues found! (ran in 13.7s)` (`with BypassSandbox`). |
| Unit Test Flutter Search (`flutter test test/search_fuzzy_and_highlight_test.dart`) | **Lulus (`exit 0`)** | `All tests passed!` — 5 kasus uji Levenshtein, closest word, ekspansi query, sinonim, dan highlight (`with BypassSandbox`). |

---

## C. Audit Kesiapan FCM Push Notification

### Status Saat Ini: **Siap Secara Kode (Android + Backend), Terblokir Konfigurasi Kredensial Server (`.env.local` / Hosting)**

1. **Yang Sudah Berfungsi / Terpasang dengan Benar:**
   - **Flutter Android:**
     - File `android/app/google-services.json` tersedia (`project_id: "pustakamta"`, `package_name: "id.mta.pustaka"`).
     - `android/app/build.gradle.kts` & `android/settings.gradle.kts` sudah memasang plugin `com.google.gms.google-services`.
     - `android/app/src/main/AndroidManifest.xml` sudah memuat izin `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, dan metadata `default_notification_channel_id = "pustaka_notifications_v3"`.
     - `lib/main.dart` memanggil `NotificationService.initialize(navigatorKey)` di background, mendaftarkan `_firebaseMessagingBackgroundHandler`, membuat channel Android `pustaka_notifications_v3`, meminta izin notifikasi OS, serta otomatis melakukan **subscribe ke 4 topik**: `semua_pengguna`, `brosur_baru`, `hadits_update`, `kajian_info`.
   - **Backend Next.js:**
     - `utils/fcm.ts` sudah mengimplementasikan autentikasi OAuth2 JWT dan pengiriman ke **FCM HTTP v1 API** (`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`) dengan `channel_id: 'pustaka_notifications_v3'`.
     - Jalur admin (`PengumumanManager.tsx`, `app/api/pengumuman/route.ts`, `app/admin/data-brosur/new/page.tsx`, `app/dashboard/data/create/page.tsx`, `/api/notifications/send`) sudah mengirim topik `brosur_baru` & `semua_pengguna` yang cocok persis dengan langganan aplikasi Flutter.

2. **Yang Masih Perlu Diperbaiki / Dilengkapi Sebelum Push Nyata Diterima HP:**
   - [ ] **Isi Kredensial Service Account Firebase Asli di Environment Server (`NEXTJS`)**
     - Dari hasil pemeriksaan `.env.local`, saat ini **`FIREBASE_PROJECT_ID` masih berisi placeholder `nama-project-firebase`** dan **`FIREBASE_CLIENT_EMAIL` masih placeholder** (hanya `FIREBASE_PRIVATE_KEY` yang berformat valid).
     - Akibatnya, `resolveFcmEnvConfig()` di `utils/fcm.ts` menilai server belum terkonfigurasi dan mengalihkan semua pengiriman ke **mode `'simulated'`** (`sim_...`) tanpa menghubungi `fcm.googleapis.com`.
     - **Tindakan yang dibutuhkan:** Unduh **Service Account Private Key JSON** dari Firebase Console untuk project **`pustakamta`** (`Project Settings → Service Accounts → Generate new private key`), lalu isi ke `.env.local` **dan** Environment Variables server produksi:
       - `FIREBASE_PROJECT_ID=pustakamta`
       - `FIREBASE_CLIENT_EMAIL=<client_email dari JSON>`
       - `FIREBASE_PRIVATE_KEY="<private_key dari JSON dengan \n>"`
     - Cek status konfigurasi lewat endpoint `/api/notifications/status` sampai mengembalikan `"configured": true`.
   - [ ] **Deploy Update API Next.js ke Server Produksi (`www.ulilalbab.fun`)**
     - Pastikan build terbaru (`/api/hadist/items`, `/api/sync/delta`, `/api/sync/manifest`, dan `/api/notifications/*`) sudah ter-deploy agar aplikasi Flutter produksi menerima pagination penuh & kredensial FCM aktif.
   - [ ] **Dukungan iOS *(Opsional, jika akan rilis ke iPhone/iPad)***
     - File `ios/Runner/GoogleService-Info.plist` belum ada di repo Flutter. Untuk push iOS perlu ditambahkan `GoogleService-Info.plist` dari Firebase project `pustakamta` serta konfigurasi APNs Key di Firebase Console.
   - [ ] **Uji Lapangan pada Perangkat Android Nyata *(Manual QA Checklist)***
     - [ ] Uji unduh Hadits API melewati 250 item pertama hingga 7001 item penuh + simulasi putus Wi-Fi/jaringan lambat di tengah batch.
     - [ ] Uji pencarian offline kata `"yasinan"` di perangkat nyata dan verifikasi waktu `< 2 detik` serta loader berputar tanpa stutter.
     - [ ] Buka Tab `Kitab` → ketuk `HR. Muslim` / `HR. Bukhari` → verifikasi tampilan `KitabDetailScreenV2` menampilkan `Juz`, `Hal.`, `No.` secara urut.
     - [ ] Kirim notifikasi uji dari `/admin/notifikasi` setelah env `pustakamta` terpasang → verifikasi status response `"mode": "live"` dan banner muncul di HP Android (foreground, background, & terminated).
