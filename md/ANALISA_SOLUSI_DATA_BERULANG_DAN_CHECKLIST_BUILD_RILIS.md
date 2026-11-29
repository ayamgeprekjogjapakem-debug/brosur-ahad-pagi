# Analisa Kasus "Data Berulang dari Server" & Panduan Anti-Terulang Saat Build Rilis

Dokumen ini menjelaskan penyebab pasti notifikasi pada screenshot terbaru:
> **`Hadits API • Terhenti aman (data berulang dari server) • 300/7029 hadits • 1.6 MB`**  
> *"Unduhan dihentikan sementara: server mengembalikan 2 batch data yang identik berturut-turut (300/7029 hadits tersimpan) untuk mencegah pengulangan tanpa akhir."*

Sekaligus menjawab apakah database perlu dihapus dulu sebelum download ulang, serta menetapkan **checklist wajib sebelum build & rilis APK**.

---

## 1. Ini Kasus Seperti Apa? (Diagnosa Empiris Server Produksi)

Pemeriksaan langsung ke server produksi `https://www.ulilalbab.fun` pada **30 Nov 2026** menunjukkan bukti eksak berikut:

| Endpoint Produksi (`www.ulilalbab.fun`) | Hasil Aktual Saat Ini | Penyebab |
|---|---|---|
| `GET /api/sync/delta?type=hadist&limit=5&cursor=0` | **HTTP 404** (HTML "Halaman Tidak Ditemukan") | Route `/api/sync/delta` yang baru **belum di-deploy** ke server produksi `www.ulilalbab.fun`. |
| `GET /api/hadist/items?limit=5&offset=0` | HTTP 200 • `firstIds`: `['325efc92-...', '59d15dc1-...']` • `next_offset`: `undefined` • `next_after_id`: `undefined` | Endpoint produksi masih memakai **kode versi lama** sebelum perbaikan paginasi. |
| `GET /api/hadist/items?limit=5&offset=5` | HTTP 200 • `firstIds`: `['325efc92-...', '59d15dc1-...']` | Parameter `offset=5` **diabaikan** oleh kode produksi lama → ID baris ke-1..5 tetap sama persis dengan `offset=0`! |

### Kesimpulan Kasus
1. **Perbaikan di Flutter bekerja dengan tepat.** Fitur *Stagnant / Duplicate Batch Guard* berhasil mendeteksi bahwa server produksi mengirim 2 batch identik berturut-turut, sehingga langsung berhenti aman di **1.6 MB** (tidak lagi boros kuota **40.7 MB / Batch 724** dan tidak crash **`Invalid argument(s): 1000`** seperti sebelumnya).
2. **Alasan proses belum bisa lanjut > 300 hadits:** Aplikasi Flutter mengarah ke `https://www.ulilalbab.fun/api`, sementara perubahan Next.js ([app/api/sync/delta/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/sync/delta/route.ts) dan [app/api/hadist/items/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts)) baru ada di workspace lokal dan **belum di-deploy ke `www.ulilalbab.fun`**.

---

## 2. Apakah Data Harus Dihapus Dulu Baru Download Ulang?

Jawabannya dibedakan untuk **data keseluruhan app** vs **cursor checkpoint Hadits**:

### A. Jangan Hapus Al-Qur'an & Brosur!
- **Al-Qur'an (114 surah)** dan **Brosur (1.536 naskah)** di SQLite lokal sudah lengkap (`Belum (0)`). Tidak perlu menghapus aplikasi atau clear app data.

### B. Untuk 300 Data Hadits + Cursor Sync di HP
- Secara database SQLite (`hadits`), tabel memakai **`ConflictAlgorithm.replace`**, sehingga mengunduh ulang ID yang sama **tidak akan membuat duplikasi baris** (data tetap aman).
- **Namun ada 1 jebakan teknis yang wajib diketahui:**
  1. Pada Batch ke-1 & ke-2 di kode Flutter saat ini, saat Batch 2 menerima data kembar (`newIdsInBatch == 0`), `pending_cursor` di tabel `sync_state` sempat ikut ter-update maju (`offset:300`) sebelum Batch 3 memicu `stagnantAborted`.
  2. Selain itu, server lama mengurutkan `created_at DESC` sedangkan server baru pada mode batch paginasi mengurutkan `id ASC`. Jika perangkat langsung melanjutkan dari `offset:300` di urutan baru (`id ASC`), 300 ID pertama menurut abjad UUID bisa terlewati (menyebabkan selisih ±150–300 hadits di akhir).
- **Solusi Terbaik (Otomatis, Tanpa Minta Pengguna Hapus Manual):**
  1. Di [offline_sync_manager.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart): **jangan pernah memajukan `pending_cursor`** ketika `newIdsInBatch == 0`, dan bila terjadi `stagnantAborted`, reset `pending_cursor = null` agar run berikutnya mulai bersih dari batch awal (`after_id` dari awal) dan menimpa aman (`ConflictAlgorithm.replace`) sampai lengkap `7.029 / 7.029`.
  2. Bila `offlineCount < serverTotal` dan `pending_cursor` masih berbentuk `offset:...` warisan kode lama sementara server baru mendukung `after_id`, jalankan ulang dari awal (`after_id` cursor) secara otomatis ketika selisih terdeteksi di akhir pass.
  3. (Untuk pengujian developer di HP sekarang): Setelah server produksi `www.ulilalbab.fun` selesai di-deploy, cukup tekan sync ulang (atau jika masih menyimpan `offset:300` dari build uji coba ini, reset state `hadist` sekali saja / perbarui kode cursor di atas lalu build ulang).

---

## 3. Cara Agar Kasus Ini TIDAK Terjadi Saat Build & Rilis Nyata

Agar ratusan ribu jamaah tidak pernah melihat pesan *"server mengembalikan data berulang"* ketika mengunduh APK rilis, terapkan **4 aturan wajib** berikut:

### 1. Aturan Urutan Rilis: Deploy Backend Dulu, Baru Build APK
Jangan pernah membangun dan membagikan APK produksi sebelum endpoint `www.ulilalbab.fun` terbaru benar-benar live dan terverifikasi.

### 2. Preflight API Verification Sebelum `flutter build apk` / `appbundle`
Wajib jalankan cek otomatis ke `https://www.ulilalbab.fun` sebelum membuild APK rilis (bisa dijadikan script preflight):
- Cek `/api/sync/delta?type=hadist&limit=5&cursor=0` → **Wajib HTTP 200 JSON** (bukan HTML 404) & memiliki `next_after_id`.
- Cek `/api/sync/delta?type=hadist&limit=5&after_id=<next_after_id>` → **Wajib HTTP 200 JSON** dengan array `items` berisi **ID yang berbeda**.
- Cek `/api/hadist/items?limit=5&offset=0` vs `offset=5` → **ID baris pertama harus berbeda**, `has_more === true`, dan `next_after_id` terisi.
- Cek `/api/hadist/items?limit=5&after_id=<next_after_id>` → **ID harus lanjut ke baris berikutnya**, tidak mengulang batch 1.

### 3. Perkeras Guard Cursor di Flutter Sebelum Build Rilis
Lakukan perbaikan defensif berikut pada [offline_sync_manager.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart) sebelum final build:
1. **Atomic Cursor Advance:** Hanya panggil `db.upsertSyncState('hadist', pendingCursor: ...)` **jika `newIdsInBatch > 0`**. Jika batch kosong/duplikat (`newIdsInBatch == 0`), jangan majukan cursor.
2. **Clean Recovery on Stagnation:** Jika `stagnantAborted == true`, bersihkan `clearPendingCursor: true` agar saat user mencoba sync ulang (misal setelah server baru live), proses langsung berjalan dari awal secara utuh lewat `after_id` tanpa menyisakan offset nyangkut.
3. **End-of-Sync Gap Audit:** Jika setelah `reachedTrueEnd` ternyata `finalOfflineTotal < serverTotal` (misal karena sisa cursor lama yang melompat), jangan tandai `isInitialComplete = true`; otomatis reset `clearPendingCursor: true` agar sync berikutnya menyapu kekurangannya lewat `after_id`.

### 4. Uji Coba End-to-End 1 Siklus Penuh Sebelum Distribusi APK
- Jalankan sinkronisasi penuh dari `0 → 7029 hadits` pada minimal 1 perangkat Android nyata setelah deploy backend.
- Pastikan progres mencapai **`100%` (`Selesai`)**, total hadits lokal sama dengan `total` server, dan coba matikan/nyalakan internet di tengah unduhan (~50%) untuk memastikan resume via `after_id` tetap utuh hingga 100%.

---

## 4. Ringkasan Tindakan Berurutan

1. **[Opsional cepat di Flutter]** Rapikan 3 poin cursor guard pada [offline_sync_manager.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart) agar cursor tidak pernah nyangkut di `offset:300` jika sempat terhenti.
2. **[Wajib]** **Deploy pembaruan Next.js ke server produksi `www.ulilalbab.fun`** (sekaligus jalankan migrasi SQL terbaru).
3. **[Wajib]** Verifikasi `/api/sync/delta` & `/api/hadist/items` di `www.ulilalbab.fun` sudah mengembalikan `HTTP 200` + ID berbeda antar batch (`after_id` / `offset`).
4. **Build ulang APK Flutter & uji sinkronisasi hingga 100%** (tidak perlu hapus Al-Qur'an maupun Brosur).
