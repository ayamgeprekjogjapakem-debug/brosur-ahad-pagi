# Analisis & Rancangan Solusi: Batch Lanjutan Hadits API, Pencarian Offline `< 2 Detik` Tanpa Lag, dan Detail Kitab Rujukan Berurutan

Dokumen ini menganalisis 3 temuan dari screenshot pengguna pada aplikasi Flutter (`pustaka`) beserta rancangan perbaikan teknisnya (Next.js backend + Flutter mobile) **sebelum eksekusi kode dilakukan**.

---

## Ringkasan Masalah dari 3 Screenshot

| No | Masalah yang Terlihat | Target Utama |
|---|---|---|
| **1** | Unduhan **Hadits API** berhenti di batch pertama (`250/7001 hadits • 273.9 KB / 10.3 MB`) lalu langsung muncul status **`SELESAI` & `100%`**. | Setelah `250` hadits selesai, tampilkan **info pencapaian saja** dan **otomatis lanjut** ke batch berikutnya sampai tuntas; bila jaringan buruk/gagal batch, munculkan **notifikasi peringatan non-blocking** sambil tetap mencoba/melanjutkan unduhan. |
| **2** | Saat mencari `"yasinan"` di `Pencarian Dalil & Hadits`, **spinner loader terlihat patah/ngelag** dan proses terasa lambat. | Menjaga **loader tetap berputar mulus 60fps** agar psikologi pengguna tetap tenang, serta memastikan **pencarian offline selesai `< 2 detik`** (target riil `50ms – 350ms`). |
| **3** | Tab **Kitab** (`Berdasarkan Kitab Rujukan`: `HR. Muslim`, `HR. Bukhari`, `HR. Sumber Tidak Dikenal`, `HR. Tirmidzi`) belum masuk ke tampilan detail kitab terstruktur berurutan. | Setiap detail Kitab Rujukan wajib menampilkan **Juz berapa, Halaman berapa, Nomor berapa**, tersortir **urut secara numerik (`Juz → Halaman → Nomor`)**, serta penanganan rapi untuk entri `Sumber Tidak Dikenal`. |

---

## 1. Perbaikan Hadits API: Otomatis Lanjut Setelah Batch 250 + Resiliensi Jaringan Buruk

### 1.1 Akar Masalah yang Ditemukan di Kode
Dari inspeksi `OfflineSyncManager.syncHaditsIncremental` (`lib/services/offline_sync_manager.dart` baris 741–1001), `HomeScreenV2` (`lib/screens_v2/home_screen_v2.dart` baris 607–667), `SyncDatabaseProgressDialog` (`lib/screens_v2/components/sync_database_progress_dialog.dart` baris 78–92 & 240–248), dan backend Next.js (`app/api/sync/delta/route.ts` baris 117–193):

1. **Silent Early Return pada Jalur Delta (`/api/sync/delta`):**
   - Pada `offline_sync_manager.dart` baris 795–797 dan 877–880, jika Batch 1 sukses (`deltaEndpointSupported = true`, tersimpan 250 item) lalu Batch 2 mengalami status HTTP non-200 (mis. `500`/`502`/`504`), blok `while` langsung `break;` lalu masuk ke:
     ```dart
     if (deltaEndpointSupported) {
       final offlineTotal = await db.getOfflineHaditsCount();
       if (offlineTotal > 0) return offlineTotal;
     }
     ```
     Akibatnya fungsi **menganggap sinkronisasi sukses (`return 250`)** tanpa error dan tidak lanjut ke offset berikutnya.
2. **Ketergantungan Berlebihan pada Flag `has_more` / `next_offset` di Jalur Fallback (`/api/hadist/items`):**
   - Pada `offline_sync_manager.dart` baris 987, loop langsung berhenti dan menandai `isInitialComplete: true` jika `!hasMore || nextOffset == null || nextOffset <= offset`.
   - Jika endpoint produksi belum mengembalikan field `has_more`/`next_offset` secara penuh (atau mengembalikan 1 batch 250 item), sync langsung berhenti di 250 item meskipun `knownServerTotal` dari manifest terbaca `7001`.
3. **UI Menandai `100% SELESAI` Walau `250 < 7001`:**
   - Di `home_screen_v2.dart` baris 616–629, begitu `runOrderedSync` mencapai `OrderedSyncStage.completed`, UI langsung memaksa `hadistProgress: 1.0`, `hadistDone: true`, `isComplete: true`, **tanpa memperbarui atau mengecek apakah `offlineTotal >= serverTotal`** — sehingga teks pencapaian tetap tertinggal bertuliskan `250/7001 hadits • 273.9 KB / 10.3 MB` di bawah badge hijau `SELESAI` dan angka `100%`.
4. **Kegagalan Batch Mematikan Seluruh Download:**
   - Pada `offline_sync_manager.dart` baris 939–946, kegagalan satu batch setelah 2 kali coba langsung `throw OrderedSyncGateException(...)` dan menghentikan total proses sinkronisasi, bukan memberi notifikasi jaringan buruk lalu tetap melanjutkan/mencoba batch berikutnya.

### 1.2 Rancangan Solusi

#### A. Perbaikan Logika Loop & Verifikasi Total (`offline_sync_manager.dart`)
1. **Pastikan Batas Aman `serverTotal` & `cursor` Berlanjut Otomatis:**
   - Jangan pernah menandai `isInitialComplete: true` maupun mengembalikan status selesai apabila **`processedOffset < serverTotal`** (selama server masih memiliki data pada offset berikutnya atau `lastBatchCount > 0`).
   - Jika Jalur Delta (`/api/sync/delta`) gagal HTTP di tengah run (`batchIndex > 1` sementara masih ada data tersisa), **jangan `return offlineTotal` sebagai sukses**. Catat `lastSavedOffset` dan lanjutkan otomatis melalui mekanisme retry/fallback `/api/hadist/items?limit=250&offset=...` mulai dari posisi terakhir.
   - Pada Jalur `/api/hadist/items`: jika `data['has_more']` tidak bernilai boolean eksplisit namun `items.length >= hadistBatchSize` (250) atau `(offset + items.length) < serverTotal`, hitung otomatis `nextOffset = offset + items.length` dan lanjutkan iterasi loop. Loop hanya benar-benar berhenti jika `items.isEmpty` pada offset tersebut dan tidak ada lagi batch gagal yang bisa diulang.
2. **Info Antar-Batch Tanpa Berhenti:**
   - Setelah setiap batch (mis. 250 hadits) tersimpan ke SQLite, emit event progres dengan label informatif yang jelas, contoh:
     - `activeFileLabel`: `'Hadits API • Batch 1/29 selesai (lanjut otomatis ke Batch 2...)'`
     - `achievementLabel`: `'250/7001 hadits • 273.9 KB / 10.3 MB'`
     - `batchNotice`: `'Info: Batch 1 selesai (250 hadits), otomatis melanjutkan...'`
   - Proses langsung lanjut mengunduh batch 2, 3, ..., 29 tanpa menunggu interaksi tombol apa pun.
3. **Ketahanan Jaringan Buruk (Retry + Notifikasi + Tetap Melanjutkan):**
   - Tambahkan field opsional pada `SyncStageProgressInfo`:
     - `String? noticeMessage` (info/warning non-blocking, tidak menghentikan progres)
     - `bool isNetworkWarning` (`true` saat terjadi gangguan jaringan / retry)
     - `int failedBatchCount` & `int retriedCount`
   - Strategi tiap batch saat request ke `/api/sync/delta` atau `/api/hadist/items`:
     - **Tahap Retry per Batch (maks. 3 kali percobaan per batch):**
       - Percobaan 1 timeout/error → jeda `800ms`, emit `noticeMessage: 'Koneksi lambat pada Batch X, mencoba ulang (2/3)...'`, `isNetworkWarning: true`.
       - Percobaan 2 timeout/error → jeda `2000ms`, emit `noticeMessage: 'Jaringan tidak stabil pada Batch X, mencoba ulang (3/3)...'`, `isNetworkWarning: true`.
     - **Jika 3 percobaan pada Batch `X` tetap gagal (mis. satu request terputus atau server overload sementara):**
       - **Jangan menghentikan unduhan!** Simpan offset yang gagal (`offset`) ke daftar `pendingFailedOffsets` (persisten di `app_metadata` SQLite).
       - Emit notifikasi status non-blocking: `'Jaringan bermasalah di Batch X — melewati sementara & tetap melanjutkan ke Batch berikutnya...'`
       - Tetap majukan `offset += hadistBatchSize` ke batch selanjutnya (`Batch X+1`) agar ribuan hadits lain tetap terunduh!
     - **Putaran Pemulihan (`Retry Pass`) di Akhir Run:**
       - Setelah loop mencapai akhir `serverTotal`, jika `pendingFailedOffsets` tidak kosong, lakukan 1 kali putaran ulang (`Retry Pass`) khusus untuk offset yang sempat gagal dengan notifikasi `'Melanjutkan ulang X batch yang sempat gagal...'`.
       - Jika masih ada batch yang tetap gagal (mis. internet putus total), `SyncHaditsResult` mengembalikan `isFullyComplete = false` + `hasPartialWarnings = true` + sisa checkpoint aman, dan **dialog progres tidak boleh menandai `100% SELESAI`**, melainkan menampilkan jumlah terunduh sebenarnya (mis. `6250/7001 hadits • 5 batch tertunda karena jaringan, akan dilanjutkan otomatis saat online`).

#### B. Perbaikan UI Progres & Notifikasi Non-Blocking (`sync_database_progress_dialog.dart` & `home_screen_v2.dart` & `update_brosur_screen_v2.dart`)
1. Tambahkan `String? warningBannerText` dan `String? infoBannerText` pada `SyncProgressState`.
2. Di `SyncDatabaseProgressDialog`:
   - Tampilkan **pill info ringan** (biru/emerald lembut) untuk info perpindahan batch (*"Batch 1 selesai (250 hadits) • Otomatis melanjutkan ke Batch 2..."*).
   - Tampilkan **banner peringatan amber non-blocking** apabila `warningBannerText != null` (*"Jaringan kurang stabil — mencoba ulang & tetap melanjutkan unduhan..."*) dengan ikon `Icons.wifi_tethering_error_rounded`, tanpa mengubah status keseluruhan menjadi mati total jika download masih berjalan.
3. Penjagaan (`guard`) status `SELESAI`:
   - `hadistDone` dan badge `SELESAI` hanya boleh aktif jika `hadistProgress >= 1.0` **dan** `isInitialComplete` benar-benar tercapai (`hasPartialWarnings == false`). Jika belum tuntas 100%, progress bar & teks persen menampilkan rasio asli (mis. `4% • 250/7001 hadits`), **tidak** memalsukan angka `100%`.

#### C. Verifikasi Backend Next.js (`app/api/sync/delta/route.ts` & `app/api/hadist/items/route.ts`)
- Pastikan kedua endpoint konsisten mengembalikan `total`, `has_more`, dan `next_cursor` / `next_offset` meski query menggunakan `range(offset, offset + limit - 1)` serta tidak terpotong di baris ke-250/1000.

---

## 2. Pencarian Offline `< 2 Detik` & Animasi Loader 60fps Bebas Lag (`"yasinan"`)

### 2.1 Akar Masalah yang Ditemukan di Kode
Dari inspeksi `HaditsSearchResultsScreen` (`lib/screens_v2/hadits_search_results_screen.dart` baris 1–420 & 927–964) dan `DatabaseHelper` (`lib/database/database_helper.dart` baris 577–608, 1114–1185, 1294–1545):

1. **Mengapa Spinner `CircularProgressIndicator` Terlihat Ngelag?**
   - `_buildLoader()` (`hadits_search_results_screen.dart` baris 927–964) menjalankan `CircularProgressIndicator` standar di **UI thread (main Dart isolate)**.
   - Pada saat bersamaan, `DatabaseHelper.searchHaditsAndDalil()` dan `DatabaseHelper.searchBrosur()` menjalankan tugas CPU-intensif **secara sinkron di UI thread**, antara lain:
     - `getHaditsVocabulary()` (baris 581–608): melakukan loop ke ribuan baris `hadits` dan `brosur` + `SearchHelper.extractWords()` (regex split ribuan teks) di main isolate saat hasil awal kosong.
     - `SearchHelper.expandSearchTerms(..., vocabulary: vocab)`: menjalankan `levenshteinDistance` terhadap ribuan kata di main isolate.
     - `_decodeAndRankHaditsRows()` (baris 1294–1342): melakukan `jsonDecode(row['raw_json'])` berulang ratusan kali di main isolate.
     - `SearchHelper.getSnippet()` (`hadits_search_results_screen.dart` memanggil `stripHtml` regex di tiap hasil brosur pada main isolate).
   - Setiap blok sinkron >16ms langsung menahan Ticker `AnimationController` milik `CircularProgressIndicator`, menghasilkan frame-drop yang terlihat jelas sebagai *lagging/stutter*.
2. **Mengapa Pencarian `"yasinan"` Bisa Lambat & Kosong Saat Ini?**
   - Faktor Data: Karena bug #1, database hadits lokal baru berisi 250/7001 item sehingga kata `"yasinan"` tidak ditemukan di `hadits_fts`, lalu alur pencarian terpaksa jatuh ke Langkah 3 (`getHaditsVocabulary()` + Levenshtein seluruh korpus) → Langkah 4 (`searchBrosur()` + `getBrosurVocabulary()`) → lalu fallback lagi ke **online API `HadistApiService.searchHadist('yasinan')`** yang lambat.
   - Faktor Query & Eksekusi: Ketika FTS5 `AND` tidak cocok, fallback `LIKE '%term%'` pada tabel `brosur` dan `hadits` + ekstraksi kosakata penuh memakan ratusan hingga ribuan milidetik di UI thread.

### 2.2 Rancangan Solusi

#### A. Jaminan Loader Berputar Mulus 60fps (`hadits_search_results_screen.dart`)
1. **Kosongkan UI Thread dari CPU Work Berat:**
   - Seluruh pekerjaan berat (`jsonDecode`, scoring, Levenshtein typo correction, ekstraksi kosakata, dan stripping HTML snippet) dipindahkan ke **`Isolate.run(...)`** (background Dart isolate terpisah).
2. **Isolasi Layer Render & Yield Frame Awal:**
   - Bungkus loader di `_buildLoader()` dengan **`RepaintBoundary`** agar rotasi `CircularProgressIndicator` berada di layer komposit GPU terpisah dan tidak ikut ter-repaint ulang oleh perubahan widget lain.
   - Sebelum memanggil query database berat saat `_performSearch()` dipicu, beri jeda 1 frame (`await Future<void>.delayed(const Duration(milliseconds: 16));`) agar `CircularProgressIndicator` langsung mulai berputar halus pada frame pertama.
   - Tambahkan penanda waktu mikro non-blocking di bawah teks spinner (mis. teks pesan tenang *"Menelusuri perpustakaan lokal..."* dan transisi lembut saat beralih ke saran/online bila memang offline tidak punya data) tanpa memicu rebuild berat berulang.

#### B. Jaminan Pencarian Offline `< 2 Detik` (`database_helper.dart`)
1. **Query FTS5 + `snippet()` SQLite Bawaan (C-Level Speed, `< 40ms`):**
   - Pada `searchBrosur()`, gunakan fungsi bawaan SQLite **`bm25(brosur_fts)`** untuk peringkat relevansi dan **`snippet(brosur_fts, 2, '', '', '...', 32)`** (jika tersedia pada FTS5 table) atau batasi hanya membaca kolom ringkas (`slug, judul, tahun, nomor_edisi, tanggal, substr(teks_polos, 1, 2500)`), **tidak lagi `SELECT *` beserta blob HTML penuh** saat menampilkan daftar hasil pencarian brosur! Konten HTML utuh hanya dimuat saat user membuka detail brosur.
2. **Offload `_decodeAndRankHaditsRows` & HTML Stripping ke `Isolate.run`:**
   - Fungsi top-level `_decodeAndRankHaditsIsolate(...)` memproses row mentah `List<Map<String, Object?>>` di background isolate (JSON decode, token scoring, dan pembentukan snippet bersih), lalu mengembalikan hasil siap render.
3. **Koreksi Typo Super Cepat Tanpa Freeze:**
   - Ekstraksi kosakata (`getHaditsVocabulary` / `getBrosurVocabulary`) **tidak pernah dilakukan secara sinkron saat user menekan Cari**. Bangun indeks/set kosakata secara **inkremental di background** (atau simpan cache terkompresi di `app_metadata` saat selesai sync batch / idle, serta parse teks di `Isolate.run`).
   - Saat mencari kata terdekat (`findClosestWord`), pra-filter kandidat berdasarkan **`(w.length - target.length).abs() <= 2`** dan huruf awal yang sama/mirip sebelum memanggil `levenshteinDistance`, plus batasi iterasi di background isolate sehingga waktu koreksi typo turun menjadi `< 15ms`.
4. **Hard Budget Waktu Offline `< 1.500ms` (Target Realistis `< 350ms`):**
   - Pasang `Stopwatch` pada `searchHaditsAndDalil`:
     - Tahap 1 (`hadits_fts` MATCH AND): biasanya `5–25ms`.
     - Tahap 2 (`hadits_fts` MATCH OR + `brosur_fts` MATCH): dijalankan **paralel** (`Future.wait`) bila perlu, target `< 150ms`.
     - Tahap 3 (Typo/Fuzzy fallback): hanya dijalankan jika `stopwatch.elapsedMilliseconds < 900`, dan tidak pernah melewati batas total `1.5 detik`.
   - Catat `offlineSearchDurationMs` pada debug/state agar terukur secara objektif (`< 2000ms` terjamin).
5. **Hindari Fallback Online Saat Offline Sudah Cukup / Berikan Hasil Lokal Segera:**
   - Pada `hadits_search_results_screen.dart`, tampilkan **hasil offline (hadits + dalil brosur seperti topik `"yasinan"` dalam brosur)** segera dalam `< 2 detik` dan hentikan spinner seketika begitu hasil lokal ada. Jika pengguna tetap ingin memperluas pencarian ke server (online), sediakan chip/tombol non-blocking atau fetch pelengkap di background **tanpa menahan loader penuh di tengah layar**.

---

## 3. Detail Kitab Rujukan (`Berdasarkan Kitab Rujukan`): Juz, Halaman, Nomor Urut & Rapi

### 3.1 Akar Masalah yang Ditemukan di Kode
Dari inspeksi `BrosurScreenV2` (`lib/screens_v2/brosur_screen_v2.dart` baris 245–255 & 970–1015), `KitabDetailScreenV2` (`lib/screens_v2/kitab_detail_screen_v2.dart` baris 1–620 & 750–966), dan `DatabaseHelper` (`lib/database/database_helper.dart` baris 948–995 & 1047–1089):

1. **Tab Kitab di `BrosurScreenV2` Salah Route (Belum Memanggil `KitabDetailScreenV2`):**
   - Di `brosur_screen_v2.dart` baris ~979, ketukan (`onTap`) pada item `"Berdasarkan Kitab Rujukan"` (seperti `HR. Muslim`, `HR. Bukhari`, `HR. Tirmidzi`, dll.) masih menavigasi ke **`HaditsSearchResultsScreen(initialQuery: nama)`**, padahal layar khusus **`KitabDetailScreenV2`** (`lib/screens_v2/kitab_detail_screen_v2.dart`) sudah tersedia tetapi belum dihubungkan sama sekali. Akibatnya pengguna melihat hasil search acak, bukan rincian takhrij terstruktur (`Juz`, `Halaman`, `Nomor Hadits`) yang berurutan.
2. **Limit 150 Baris Memotong Data Kitab Besar (`getHaditsByFilterOffline`):**
   - Di `database_helper.dart` baris 1050 & 1082, `getHaditsByFilterOffline` memakai `limit = 150` dan membaca seluruh kolom tabel `hadits` satu per satu di main thread lalu melakukan `break` saat mencapai 150 item — padahal item belum disortir menurut `Juz → Halaman → Nomor`! Untuk kitab besar (mis. Bukhari/Muslim dengan ribuan entri), hadits dengan nomor awal/juz tertentu bisa terpotong sebelum pengurutan.
3. **Ekstraksi Angka Takhrij & Tampilan Urutan Perlu Diperketat (`KitabDetailScreenV2`):**
   - Format takhrij dari data `hadist_brosur` kadang tersimpan di salah satu field atau digabung di `perawi_sumber` / `catatan` (misal: `"HR. Muslim juz 1 hal. 120 no. 45"`, `"Juz 2 / 315"`, `"No. 1234"`, atau berisi angka Arab-Timur `١٢٣`).
   - Penampilan badge `Juz`, `Halaman`, dan `Nomor` pada kartu harus selalu eksplisit berurutan (**`Juz X` → `Hal. Y` → `No. Z`**) dengan indeks urutan atau penanda bila salah satu field belum terisi di sumber (`Juz —`, `Hal. —`, `No. —`), serta dukungan **Filter per Juz** (chip `Semua Juz`, `Juz 1`, `Juz 2`, ...) dan tombol **Urutan (`Juz → Hal → No` / `No → Hal → Juz` jika perlu)**.
4. **Penanganan `"HR. Sumber Tidak Dikenal"` di Tab Kitab:**
   - Pada `brosur_screen_v2.dart` (lihat Gambar 3), `"HR. Sumber Tidak Dikenal"` muncul di posisi ke-3 di antara kitab muktabar (`HR. Muslim`, `HR. Bukhari`, `HR. Tirmidzi`) karena `getKitabSummaryOffline()` mengurutkan hanya berdasarkan `total_hadist DESC`.
   - Selain itu, label `"HR. Sumber Tidak Dikenal"` kurang tepat secara istilah hadits (karena "Sumber Tidak Dikenal" bukan nama *rawi/kitab* yang bisa diawali `"HR."`).

### 3.2 Rancangan Solusi

#### A. Perbaiki Navigasi Tab Kitab → `KitabDetailScreenV2` (`brosur_screen_v2.dart`)
- Arahkan `onTap` item pada `Berdasarkan Kitab Rujukan` di `brosur_screen_v2.dart` langsung ke:
  ```dart
  Navigator.push(
    context,
    MaterialPageRoute(
      builder: (context) => KitabDetailScreenV2(
        kitabName: rawNama,
        namaArab: k['nama_arab']?.toString(),
        kelompokList: _kelompokThemes,
      ),
    ),
  );
  ```
- Perbaiki tampilan & pengurutan daftar kitab di Tab `Kitab`:
  - Normalisasi judul: jangan beri awalan `"HR."` jika nama kitab adalah `"Sumber Tidak Dikenal"` atau `"Al-Qur'an"` — tampilkan `"Sumber Belum Teridentifikasi"` (subtitle: `"Kitab/perawi belum dilengkapi pada data sumber"`) dan **selalu letakkan di paling bawah** daftar `Berdasarkan Kitab Rujukan`, di bawah kitab-kitab muktabar (`HR. Bukhari`, `HR. Muslim`, `HR. Tirmidzi`, dll.).

#### B. Query Offline Tanpa Terpotong & Cepat (`database_helper.dart`)
- Perbarui `getHaditsByFilterOffline`:
  - Naikan kapasitas pengambilan (mis. default `limit = 2500` atau tanpa memotong di 150 agar pengurutan `Juz → Halaman → Nomor` mencakup seluruh hadits kitab tersebut di lokal SQLite).
  - Gunakan SQL `WHERE LOWER(kitab) LIKE ?` atau `LOWER(raw_json) LIKE ?` terlebih dahulu agar SQLite menyaring kandidat lebih cepat, lalu lakukan JSON decode di `Isolate.run` sebelum dikembalikan ke `KitabDetailScreenV2`.

#### C. Detail Takhrij Juz, Halaman, Nomor yang Konsisten & Urut (`kitab_detail_screen_v2.dart`)
1. **Parser Takhrij Multiformat (`_extractTakhrijNumbers`):**
   - Konversi angka Arab-Timur (`٠١٢٣٤٥٦٧٨٩`) ke angka Latin (`0-9`) terlebih dahulu sebelum ekstraksi regex.
   - Ambil dari field khusus (`juz`, `halaman`, `no_hadist`) **dan** fallback parsing cerdas dari `perawi_sumber` / `catatan` jika salah satu field kosong:
     - Pola Juz: `(?:juz|j\.?)\s*[:.]?\s*(\d+)` atau notasi pecahan `(\d+)\s*/\s*(\d+)` (`juz/halaman`).
     - Pola Halaman: `(?:hal(?:aman)?|h\.?|hlm\.?|p\.?)\s*[:.]?\s*(\d+)`.
     - Pola Nomor: `(?:no\.?|nomor|hadits?\s*ke-?|#)\s*[:.]?\s*(\d+)` (ambil angka awal bila rentang `120-122`).
2. **Aturan Pengurutan Numerik Ketat (`Juz → Halaman → Nomor`):**
   - Urutkan secara deterministik di background isolate:
     1. Item yang memiliki minimal satu angka takhrij didahulukan daripada yang sepenuhnya tanpa nomor.
     2. Bandingkan **`juz`** ascending (`int`: Juz 1, Juz 2, ...; yang kosong diletakkan setelah yang punya Juz).
     3. Dalam Juz yang sama, bandingkan **`halaman`** ascending (`Hal. 1, Hal. 2, ...`).
     4. Dalam Halaman yang sama, bandingkan **`no_hadist`** ascending (`No. 1, No. 2, ...`).
     5. Tie-breaker: urutkan menurut tahun brosur / ID agar selalu konsisten.
3. **Tampilan Detail Takhrij Terstruktur di Setiap Kartu & Modal:**
   - Pada bagian atas tiap kartu dalil di `KitabDetailScreenV2`, tampilkan **bar rujukan 3 kolom/pill terstruktur secara urut**:
     - `[📖 Juz: <angka atau "-">]` • `[📄 Hal: <angka atau "-">]` • `[#️⃣ No: <angka atau "-">]`
   - Tambahkan **Strip Filter Cepat "Pilih Juz"** di bawah header (`Semua Juz`, `Juz 1`, `Juz 2`, ..., `Tanpa No. Juz`) yang dibentuk dinamis dari data kitab tersebut, sehingga ustadz/pembaca bisa langsung melompat ke Juz tertentu dan melihat halaman serta nomor urut secara rapi.
   - Pastikan **Lokasi Brosur Terkait** (`_showBrosurLocationsSheet`) tetap menampilkan semua edisi brosur tempat hadits terduplikat itu dikutip (dengan link langsung ke detail brosur tanpa duplikasi kartu hadits).

---

## Ringkasan File yang Akan Dimodifikasi Saat Eksekusi

| Repo | File | Perubahan Utama |
|---|---|---|
| **Flutter** (`pustaka`) | `lib/services/offline_sync_manager.dart` | Loop lanjutan otomatis pasca-250 hadits, validasi `serverTotal` vs offset, retry 3x + daftar `pendingFailedOffsets` agar jaringan buruk tidak menghentikan download, event notifikasi warning non-blocking. |
| **Flutter** (`pustaka`) | `lib/screens_v2/components/sync_database_progress_dialog.dart` | Banner info perpindahan batch + banner amber peringatan jaringan buruk non-blocking; penjagaan badge `SELESAI`/`100%` agar sesuai fakta terunduh. |
| **Flutter** (`pustaka`) | `lib/screens_v2/home_screen_v2.dart` & `update_brosur_screen_v2.dart` | Penanganan `OrderedSyncResult` parsial/warning & status `hadistDone` yang akurat terhadap progres aktual. |
| **Flutter** (`pustaka`) | `lib/database/database_helper.dart` | Query FTS5 `bm25` + kolom ringkas untuk brosur, offload decode/ranking/typo ke `Isolate.run`, hard budget pencarian `< 1.5s`, perluas `getHaditsByFilterOffline` untuk seluruh item kitab. |
| **Flutter** (`pustaka`) | `lib/screens_v2/hadits_search_results_screen.dart` | `RepaintBoundary` pada `_buildLoader()`, yield 1 frame agar spinner langsung 60fps, tampilkan hasil offline `< 2 detik` segera tanpa ditahan proses berat di UI thread. |
| **Flutter** (`pustaka`) | `lib/screens_v2/brosur_screen_v2.dart` | Arahkan tap kartu Kitab ke `KitabDetailScreenV2`, rapikan label & posisi `Sumber Tidak Dikenal` ke bagian bawah. |
| **Flutter** (`pustaka`) | `lib/screens_v2/kitab_detail_screen_v2.dart` | Parser takhrij multiformat (termasuk angka Arab & pola majemuk), sorting background `Isolate.run` (`Juz → Hal → No`), tampilan pill eksplisit `Juz / Hal / No` & filter cepat `Pilih Juz`. |
| **Next.js** (`brosur-ahad-pagi`) | `app/api/sync/delta/route.ts` & `app/api/hadist/items/route.ts` *(cek konsistensi)* | Pastikan respons pagination (`total`, `has_more`, `next_cursor`/`next_offset`) konsisten untuk seluruh batch > 250 item. |

---

## Rencana Verifikasi Setelah Eksekusi
1. **Batch & Jaringan Buruk (Hadits API):**
   - Uji `runOrderedSync` melewati Batch 1 (250 hadits) → otomatis lanjut Batch 2, 3, ..., sampai total server penuh; simulasi error HTTP/timeout pada 1 batch → banner peringatan jaringan tampil namun proses tetap melanjutkan ke batch berikutnya.
   - Pastikan badge `100% SELESAI` hanya muncul jika seluruh hadits selesai terunduh.
2. **Kecepatan Search Offline & Loader Smooth:**
   - Uji kata kunci `"yasinan"` & kata typo dalam mode offline: catat waktu eksekusi (`< 2000ms`), verifikasi via Flutter DevTools / frame timing tidak ada UI thread freeze pada `CircularProgressIndicator`.
3. **Detail Kitab Rujukan (`Juz → Hal → No`):**
   - Ketuk `HR. Muslim`, `HR. Bukhari`, `HR. Tirmidzi`, dan `Sumber Belum Teridentifikasi` di Tab Kitab → verifikasi halaman membuka `KitabDetailScreenV2` dan daftar hadits tersortir numerik dari Juz terkecil, Halaman terkecil, ke Nomor terkecil.
4. **Static Check:**
   - `flutter analyze` pada semua file terdampak = `0 issues`.
   - `npx tsc --noEmit` (bila ada penyesuaian Next.js API) = exit code `0`.

---

*Status: **Menunggu persetujuan pengguna untuk mulai eksekusi kode** (belum ada file kode yang diubah pada tahap penyusunan dokumen ini).*
