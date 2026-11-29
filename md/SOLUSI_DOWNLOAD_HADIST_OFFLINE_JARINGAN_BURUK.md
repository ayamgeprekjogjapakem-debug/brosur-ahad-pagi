# Analisis Bug Batch 724 & Solusi Unduhan Offline Hadits Besar (`7.000+` Item) di Jaringan Kurang Baik

Dokumen ini menganalisis **2 bug nyata** dari screenshot terbaru pengguna pada aplikasi Flutter (`Pusat Database & Unduhan` → `Hadits API`) sekaligus merancang **arsitektur unduhan offline tahan-banting untuk data besar di jaringan lambat/tidak stabil**, sebelum dilakukan eksekusi kode.

---

## 1. Diagnosa 2 Screenshot Masalah Saat Ini

### Gambar 1: `Batch 724/724` dengan hanya `278/7029 hadits` & `40.7 MB / 40.7 MB`
Dari pengamatan logika `OfflineSyncManager.syncHaditsIncremental()` (`lib/services/offline_sync_manager.dart` baris 1240–1450) dan endpoint backend produksi (`www.ulilalbab.fun/api/hadist/items`):
1. **Server Produksi Belum Mengaplikasikan Pagination `offset`:**
   - Versi `/api/hadist/items` yang sedang berjalan di server produksi (`www.ulilalbab.fun`) masih mengenai fast-path `requestedLimit > 0` yang mengabaikan parameter `&offset=...`.
   - Akibatnya, request `?limit=250&offset=0`, `?limit=250&offset=250`, ..., hingga `offset=181000` **terus mengembalikan 250 item yang sama berulang-ulang**.
2. **Tidak Ada Deteksi Stagnasi / Duplikasi di Flutter:**
   - Karena `batchCount >= 250` selalu `true`, kondisi `serverSaysMore` terus `true`.
   - SQLite menyimpan item dengan `ConflictAlgorithm.replace`, sehingga jumlah unik di lokal tetap stagnan di **278 hadits**, namun penghitung `downloadedBytes` terus bertambah (`724 × ~56 KB = 40.7 MB`) dan membuang kuota internet pengguna.

### Gambar 2: Error `Tahap 3 (Hadits API) belum selesai (Invalid argument(s): 1000).`
Ditemukan langsung di `lib/services/offline_sync_manager.dart` pada baris **1141, 1250, 1334, dan 1419**:
```dart
(displayTotal / hadistBatchSize).ceil().clamp(batchIndex, 999)
```
Ketika loop duplikat mencapai **`batchIndex = 1000`**, pemanggilan `.clamp(1000, 999)` memiliki batas bawah (`1000`) lebih besar daripada batas atas (`999`), sehingga Dart melempar **`Invalid argument(s): 1000`** yang menghentikan seluruh proses di `4%`.

---

## 2. Mengapa File Hadits Besar Bermasalah di Jaringan Lemah?

| Faktor Teknis | Dampak Saat Ini | Target Solusi |
|---|---|---|
| Payload JSON mentah menyertakan nested object & metadata berulang | ~10.3 MB JSON mentah (~1.45 KB/hadits), rentan putus di jaringan lambat | Kompresi GZIP + mode payload ringkas → **~1.5 – 2.2 MB total di jaringan** (hemat ~80%) |
| Membuka koneksi HTTPS baru di setiap batch (`http.get` per request) | Overhead TLS handshake berulang kali (300–800ms/batch) di sinyal lemah | Gunakan 1 persistent `http.Client()` (HTTP Keep-Alive) |
| Ukuran batch statis (`250` item/batch) | Di jaringan 3G/edge, request 250 item bisa timeout sebelum selesai | **Adaptive Batch Size (`50 – 300`)**: mengecil otomatis saat lambat/gagal |
| Pagination berbasis `offset` integer | Rentan bergeser/diabaikan & lambat pada offset tinggi di PostgreSQL | **Keyset / Cursor pagination berbasis `id` (`after_id`)** + deteksi stagnasi |
| Tidak ada deteksi data kembar antar batch | Jika server bermasalah, kuota habis mengunduh item yang sama sampai error | **Stagnant / Duplicate Guard** langsung berhenti aman & beri info jelas |

---

## 3. Rancangan Solusi 2 Level (Cepat Diterapkan + Tahan Jaringan Buruk)

### Level 1 — Optimasi Langsung pada Arsitektur Batch & Adapter Jaringan (Direkomendasikan Segera)

#### A. Perbaikan Wajib di Flutter (`offline_sync_manager.dart`)
1. **Hapus Batas Palsu `.clamp(batchIndex, 999)`:**
   - Ganti menjadi helper aman: `final int totalBatches = estBatches > batchIndex ? estBatches : batchIndex;` sehingga tidak akan pernah melempar `Invalid argument(s): 1000`.
2. **Stagnant & Duplicate Batch Guard (Anti-Loop Kuota Habis):**
   - Simpan `Set<String> seenIdsInRun` (atau bandingkan `firstId` + `lastId` + jumlah baris baru `newIdsCount` di setiap batch).
   - Jika **2–3 batch beruntun menghasilkan `0` ID baru** (semua ID dalam respons sudah ada di `seenIdsInRun`), hentikan loop seketika daripada mengulang ratusan kali, simpan checkpoint aman, dan emit pesan jelas:
     > *"Server mengembalikan data yang sama berulang kali pada batch berikutnya. Pastikan pembaruan API server sudah aktif."*
3. **HTTP Keep-Alive (`http.Client` tunggal per sesi sync):**
   - Satu koneksi TLS dipakai ulang untuk seluruh batch, memangkas latensi tiap batch secara signifikan di jaringan buruk.
4. **Adaptive Batch Size (Otomatis Menyesuaikan Kualitas Sinyal):**
   - Mulai dengan `batchSize = 150` hadits.
   - Jika 2 batch berturut-turut selesai `< 1.8 detik` → naikkan bertahap (`150 → 250 → 350`).
   - Jika batch timeout / gagal / lambat (`> 8 detik`) → langsung turunkan ke **`100` → `50` item/batch**. Paket kecil (~15–25 KB terkompresi) jauh lebih mudah menembus koneksi seluler yang putus-nyambung.
5. **Keyset Cursor (`after_id`) + Resume Checkpoint Persisten:**
   - Simpan `last_id` / `pending_cursor` dan `hadist_failed_ranges` ke SQLite `app_metadata`.
   - Jika terhenti di `3.500 / 7.029`, unduhan berikutnya langsung menyambung dari `3.501` tanpa mengulang dari `0`.
6. **Gunakan `Isolate.run` saat menyimpan tiap batch ke SQLite:**
   - Penyusunan map SQLite dan indeks FTS5 tetap menjaga animasi UI & tombol *"Tutup (Lanjutkan di Latar Belakang)"* tetap responsif.

#### B. Optimasi Backend Next.js (`app/api/sync/delta/route.ts` & `app/api/hadist/items/route.ts`)
1. **Deploy Segera Kode API Pagination Terbaru ke `www.ulilalbab.fun`:**
   - Memastikan `?limit=...&offset=...` pada `/api/hadist/items` dan `/api/sync/delta` benar-benar aktif di server produksi (bukan kode lama yang mengabaikan `offset`).
2. **Mode Payload Ringkas (`compact=1`) untuk Sync Awal Mobile:**
   - Sertakan dictionary kecil `kelompok_map` & `brosur_map` sekali per batch (atau kirim field minimal yang dibutuhkan card & search offline), bukan mengulang objek relasi lengkap di setiap baris hadits.
3. **Dukungan `after_id` Keyset Pagination + Kompresi Respons GZIP:**
   - Query `WHERE id > $after_id ORDER BY id ASC LIMIT $limit` bekerja konstan (cepat pada baris 0 maupun baris 7.000).
   - Pastikan Next.js / reverse proxy mengaktifkan `gzip`/`brotli` untuk respons JSON API (`Accept-Encoding: gzip`).

---

### Level 2 — Solusi Jangka Menengah untuk Jaringan Sangat Buruk: *Resumable Compressed Bundle* (`HTTP Range`)

Jika di masa depan data hadits bertambah menjadi `15.000 – 30.000+` hadits dan jamaah sering berada di daerah dengan sinyal sangat lemah:
1. **Endpoint Bundel Snapshot Terkompresi (`GET /api/sync/hadist-snapshot.ndjson.gz` atau `.sqlite.gz`):**
   - Server membangun/meng-cache 1 file snapshot statis di R2 / Storage / CDN setiap kali ada perubahan data hadits (`ETag` / versi manifest).
   - `7.029` hadits dalam format `.ndjson.gz` hanya berukuran sekitar **~1.3 – 1.8 MB** (1 file tunggal).
2. **Download Resumable Byte-Level (`Range: bytes=<downloadedBytes>-`):**
   - Flutter mengunduh bundel ke file sementara di cache HP (`FileMode.append`).
   - Jika koneksi putus di **47% (`~800 KB`)**, saat sinyal kembali app mengirim header `Range: bytes=819200-` → melanjutkan **persis dari byte ke-819.200**, bukan mengulang satu batch pun!
   - Setelah 100% file lokal utuh (terverifikasi SHA-256 checksum), Flutter mengekstrak & memasukkan ke SQLite lokal dalam background isolate (0 koneksi internet dibutuhkan saat proses simpan DB), lalu memakai `/api/sync/delta?since=...` hanya untuk tambahan hadits baru berikutnya.

---

## 4. Ringkasan Urutan Eksekusi yang Disarankan

1. **Prioritas 1 (Segera, Dampak Instan):**
   - Deploy update Next.js (`/api/hadist/items` & `/api/sync/delta`) ke server produksi `www.ulilalbab.fun` agar `offset` bekerja di server.
   - Perbaiki bug `.clamp(batchIndex, 999)` → helper aman, tambahkan **Duplicate/Stagnant Batch Guard**, **HTTP Keep-Alive Client**, dan **Adaptive Batch Size (`50–250`)** di `OfflineSyncManager`.
2. **Prioritas 2 (Efisiensi Kuota ~75–80%):**
   - Tambahkan dukungan keyset `after_id` + mode `compact=1` + pastikan header GZIP aktif.
3. **Prioritas 3 (Skala Besar 20.000+ Hadits / Sinyal Ekstrem):**
   - Tambahkan endpoint snapshot terkompresi dengan HTTP `Range` resume.

---

## 5. Daftar File yang Akan Ditangani Saat Eksekusi

| Repo | File | Tujuan Perubahan |
|---|---|---|
| **Next.js** (`brosur-ahad-pagi`) | `app/api/hadist/items/route.ts` & `app/api/sync/delta/route.ts` *(+ deploy produksi)* | Dukungan keyset `after_id`, mode `compact=1`, pastikan pagination produksi aktif. |
| **Flutter** (`pustaka`) | `lib/services/offline_sync_manager.dart` | Hapus `.clamp(batchIndex, 999)`, tambahkan `StagnantBatchGuard` (anti-loop duplikat), `http.Client()` keep-alive, dan `AdaptiveBatchSize` (`50–250`). |
| **Flutter** (`pustaka`) | `lib/screens_v2/components/sync_database_progress_dialog.dart` | Tampilkan informasi kecepatan/ukuran batch adaptif serta info bila proses berhenti karena stagnasi server atau putus jaringan. |

---

*Status: **Dokumen rancangan selesai (belum ada eksekusi kode)** sesuai permintaan `"buatkan mdnya dulu"`.*
