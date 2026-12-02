# Ringkasan Update Web (Next.js) & Aplikasi Mobile (Flutter)

Dokumen ini merangkum seluruh pembaruan terbaru yang telah diimplementasikan dan diverifikasi pada repository **`brosur-ahad-pagi` (Next.js)** dan **`pustaka` (Flutter)**.

---

## 1. Popup Khusus Guru Daerah (Bisa Diubah dari Admin + Default Baru)

Teks pada popup aktivasi kode akses kini dapat diatur dinamis melalui halaman Admin, dengan nilai default baru sesuai tampilan **Khusus Guru Daerah**.

### Default Tampilan Baru
* **Judul Popup:** `Khusus Guru Daerah`
* **Keterangan:** `Silakan masukkan Kode Akses yang sudah disampaikan pada Pertemuan Guru Daerah.`
* **Placeholder Input:** `Kode Akses (cth: MTA-XXXXXX)`
* **Tombol Verifikasi:** `Verifikasi Kode`

### Implementasi & File yang Diubah
* **Next.js (Helper & Storage):**
  * `utils/accessCodePopupConfig.ts` — Konstanta default (`DEFAULT_ACCESS_CODE_POPUP_CONFIG`), parser aman (`parseAccessCodePopupConfig`), dan serializer ke `system_settings` dengan key `access_code_popup_config`.
* **Next.js (Panel Admin):**
  * `app/dashboard/access-codes/page.tsx` *(sekaligus aktif pada route `/admin/kode-akses`)* — Penambahan panel **"Pengaturan Popup Aktivasi (Web & Flutter)"** berisi form edit judul, keterangan, placeholder input, label tombol, preview mini popup, tombol **Default Guru Daerah**, dan **Simpan Teks Popup**.
* **Next.js (Modal Publik Web):**
  * `app/components/AccessCodeModal.tsx` — Memakai default **Khusus Guru Daerah**, membaca cache lokal (`localStorage`), dan mengambil pembaruan terbaru dari `GET /api/settings?key=access_code_popup_config`.
* **Flutter:**
  * `lib/utils/folder_sort_helper.dart` (`AccessCodePopupConfig`) — Model & parser teks popup (dengan fallback default `Khusus Guru Daerah`).
  * `lib/utils/cache_helper.dart` (`getAccessCodePopupConfig`, `saveAccessCodePopupConfig`) — Penyimpanan cache lokal di Hive box `pustaka_cache`.
  * `lib/screens/access_code_screen.dart` — Memuat teks dari Hive terlebih dahulu agar instan (0 ms), lalu menyegarkan di latar belakang dari tabel `system_settings` Supabase / fallback API `https://www.ulilalbab.fun/api/settings?key=access_code_popup_config`.

---

## 2. Pengaturan Urutan Notulensi / Koleksi By Title (Ascending & Descending)

Admin dapat memilih urutan tampilan item di dalam koleksi (termasuk **Notulensi**) dari dashboard website, dan urutan tersebut langsung diterapkan di **Web Publik** maupun **Flutter**.

### Opsi Urutan yang Tersedia per Koleksi
* **Default (Tahun Terbaru):** Urut `tahun DESC`, lalu `judul ASC`.
* **By Judul: A → Z (Ascending):** Urut berdasarkan judul secara natural (*numeric-aware*, mis. nomor `2` sebelum `10`).
* **By Judul: Z → A (Descending):** Urut berdasarkan judul terbalik secara natural.

### Implementasi & File yang Diubah
* **Next.js (Helper Urutan):**
  * `utils/folderSortHelper.ts` — Helper `parseFolderSortPreferences`, `resolveFolderSortMode`, dan `sortBrosursByFolderMode` (`Intl.Collator('id', { numeric: true, sensitivity: 'base' })`), disimpan pada `system_settings` dengan key `folder_sort_preferences`.
* **Next.js (Panel Admin):**
  * `app/admin/data-brosur/AdminDataBrosurView.tsx` — Menambahkan pemilih **Urutan** langsung di setiap kartu koleksi pada tab **Koleksi Tematik** dan di modal **Tambah / Edit Koleksi**, serta menyinkronkan urutan saat tombol **Lihat Brosur** diklik.
  * `app/dashboard/data/page.tsx` — Menambahkan pemilih **Urutan Publik** di kartu tab **Master Koleksi**.
* **Next.js (Halaman Publik & API):**
  * `app/koleksi/[slug]/page.tsx` — Membaca `folder_sort_preferences` dari `system_settings` dan mengurutkan `initialBrosurList` sebelum dirender.
  * `app/koleksi/[slug]/KoleksiDetailClient.tsx` — Jika admin memilih `title_asc` atau `title_desc`, tampilan otomatis dibuka ke mode daftar (`semua`) agar item terurut langsung terlihat tanpa terhalang pengelompokan tahun, disertai bar indikator/switcher urutan.
  * `app/api/brosur-list/route.ts` — Mengikuti preferensi urutan admin pada `folder_sort_preferences` (serta mendukung query `?sort=title_asc|title_desc`).
* **Flutter:**
  * `lib/utils/folder_sort_helper.dart` (`FolderSortHelper`) — Parser preferensi folder (`parsePreferences`, `resolveMode`), pembanding judul natural (`naturalCompare`), dan pengurut daftar (`sortBrosurs`).
  * `lib/utils/cache_helper.dart` (`getFolderSortPreferences`, `saveFolderSortPreferences`) — Cache preferensi urutan folder secara offline di Hive.
  * `lib/screens_v2/brosur_collection_screen_v2.dart` — Memakai mode urutan dari cache/server (`system_settings` key `folder_sort_preferences` & fallback `/api/settings`), otomatis membuka tampilan daftar (`_viewAllMode = true`) saat mode `title_asc` / `title_desc` dipilih admin, dan menjaga urutan saat offline fallback, pencarian, atau filter status unduhan.

---

## 3. Pengembalian Endpoint `https://www.ulilalbab.fun` & Perbaikan Sync Hadits API

* **Pengembalian Endpoint ke `https://www.ulilalbab.fun`:**
  * **Flutter:** `lib/services/hadist_api_service.dart`, `lib/services/offline_sync_manager.dart`, `lib/services/pengumuman_service.dart`, `lib/screens_v2/ai_chat_screen_v2.dart`, `lib/screens_v2/ai_riwayat_screen_v2.dart`, `lib/screens_v2/brosur_screen_v2.dart`, `lib/utils/cache_helper.dart`, `lib/screens/access_code_screen.dart`, `lib/screens/splash_screen.dart`, `lib/screens/brosur_screen.dart`, `lib/screens/home_screen_tablet.dart`, `lib/screens/dummy/widgets/dashboard_brosur_services.dart`.
  * **Next.js & Dokumen:** `app/dashboard/ai-simulator/page.tsx`, `utils/aiProvider.ts`, `PANDUAN_METODE_PENCARIAN_HADITS_DAN_BROSUR.md`, `md/flutter/PANDUAN_SEARCH_HADIST_FLUTTER.md`.
* **Perbaikan Bug Download Hadits API:**
  * `app/api/sync/delta/route.ts` — Mengubah kondisi `if (!since && afterId)` menjadi `if (afterId)` agar keyset cursor tetap maju saat parameter `since` dikirim.
  * `app/api/sync/manifest/route.ts` — Mengembalikan HTTP `500` saat query hitung database gagal agar tidak mengirim `total: 0` palsu ke aplikasi.
  * `lib/services/offline_sync_manager.dart` — Penyimpanan rentang gagal presisi `{offset, limit}` (`parseFailedHadistSpans`), penjagaan cursor gagal pertama saat server HTTP `>= 500`, dan penyelesaian langsung saat sapuan penuh `/api/sync/delta` tuntas tanpa mengulang unduhan penuh.

---

## 4. Verifikasi & Langkah Lanjutan Deployment

### Hasil Verifikasi Terakhir
* [x] **Next.js Typecheck & Build** (`npx tsc --noEmit && npm run build`): Lulus (`exit code 0`, `143/143` halaman).
* [x] **Flutter Analyze** (`folder_sort_helper.dart`, `cache_helper.dart`, `access_code_screen.dart`, `brosur_collection_screen_v2.dart`, `folder_sort_and_popup_test.dart`): `No issues found!`.
* [x] **Flutter Unit Tests** (`test/folder_sort_and_popup_test.dart`, `test/offline_sync_adaptive_test.dart`, `test/search_fuzzy_and_highlight_test.dart`): **16/16 test lulus (`All tests passed!`)**.

### Checklist Rilis
* [ ] Commit & push perubahan repo `brosur-ahad-pagi` agar perubahan Admin & Web Publik aktif di `https://www.ulilalbab.fun`.
* [ ] Uji ubah teks Popup **Khusus Guru Daerah** di `/admin/kode-akses` lalu buka modal web & layar aktivasi Flutter.
* [ ] Uji ubah urutan koleksi **Notulensi** (`By Judul: A → Z` / `Z → A`) di `/admin/data-brosur/koleksi` lalu buka `/koleksi/<slug>` dan menu **Koleksi Tematik** di Flutter.
* [ ] Build ulang APK/AAB Flutter sebelum distribusi.
