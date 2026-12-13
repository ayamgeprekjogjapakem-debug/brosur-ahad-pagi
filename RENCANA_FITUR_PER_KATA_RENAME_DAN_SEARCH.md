# Panduan & Rencana Implementasi: Ayat Per Kata, Rename Brosur, dan Perbaikan Search (Web & Flutter)

Dokumen ini merinci arsitektur, alur data, dan langkah implementasi untuk **3 fitur/perbaikan** di **Web (Next.js)** dan **Aplikasi Mobile (Flutter)**.

---

## 1. Opsi Ayat Per Kata (Word-by-Word Quran)

Menampilkan rincian **kata demi kata** pada setiap ayat Al-Qur'an (lafal Arab per kata + transliterasi + arti bahasa Indonesia per kata), serta bisa diaktifkan/nonaktifkan dari pengaturan pembaca.

### A. Sumber Data
- **API Quran.com v4 (`words=true&word_fields=text_uthmani,transliteration,translation`):**
  - Contoh endpoint per surah/halaman:
    `https://api.quran.com/api/v4/verses/by_chapter/{surah_id}?language=id&words=true&word_fields=text_uthmani&per_page=50&page={page}`
- **Struktur Cache / DB Lokal:**
  - **Web (Next.js):** buat endpoint proxy/cache `/api/quran/words?surah_id=...&page=...` memakai `getOrSetCachedValue` (cache 24 jam) agar hemat request dan cepat.
  - **Flutter:** simpan cache per surah/ayat ke SQLite (`OfflineDatabaseHelper`) atau Hive box agar tetap terbaca saat offline setelah dibuka pertama kali.

### B. Implementasi Web (Next.js)
- **Pengaturan (`app/quran/page.tsx`):**
  - Tambahkan tab/opsi **`Per Kata`** di Drawer Pengaturan (`Arabic | Terjemahan | Per Kata`) dan toggle **`Tampilkan Arti Per Kata`**.
  - Simpan preferensi ke `localStorage` (`quran_reader_settings`).
- **Tampilan Ayat (`Per Ayat`):**
  - Saat mode Per Kata aktif, render kata-kata Arab RTL berurutan (`flex-row-reverse flex-wrap gap-2.5`); tiap kata berupa kartu kecil/chip interaktif berisi:
    - Teks Arab kata (`Scheherazade New` / `Amiri`)
    - Transliterasi opsional
    - Arti singkat di bawahnya
  - Hover/tap pada kata menampilkan tooltip/arti lebih jelas.

### C. Implementasi Flutter (`pustaka`)
- **Pengaturan (`lib/providers/settings_provider.dart` & `font_settings_screen_v2.dart`):**
  - Tambahkan boolean `_showWordByWord` (default `false`) yang disimpan ke Hive `settingsBox`.
- **Tampilan (`lib/screens_v2/quran_screen_v2.dart`):**
  - Tambahkan toggle cepat **"Per Kata"** di toolbar surah.
  - Gunakan `Wrap(textDirection: TextDirection.rtl, alignment: WrapAlignment.start, spacing: 10, runSpacing: 12)` untuk menyusun widget kolom kecil (`Arab` + `Arti Kata`) secara otomatis rata kanan dan membungkus baris rapi.

---

## 2. Rename Brosur (Ubah Judul & Sinkronisasi Lintas Platform)

Memungkinkan admin mengubah `judul` brosur secara cepat dan aman tanpa merusak relasi dalil, URL, maupun data offline di Flutter.

### A. Aturan Relasi & Database (Supabase)
- **Kunci Relasi Tetap `brosur.id`:**
  - Tabel `hadist_brosur` dan `brosur_chunks` merujuk ke `brosur(id)`, bukan `judul`.
  - Mengubah `judul` tidak memutus dalil hadits/ayat, kelompok tema, maupun Note Brosur di `/quran`.
- **Opsi Slug Saat Rename:**
  - *Disarankan:* **pertahankan `slug` lama** (atau buat redirect/alias) agar link publik `/bap/[year]/[slug]` yang sudah terlanjur dibagikan tidak mati, sementara `findBrosurBySlugAndYear` di `utils/brosurLookup.ts` tetap mendukung pencarian berdasarkan `judul` baru maupun `slug`/`id`.
- **Trigger `updated_at`:**
  - Pastikan tabel `brosur` memperbarui kolom `updated_at = NOW()` saat `UPDATE` agar endpoint `/api/sync/delta` mendeteksi perubahan judul.

### B. Implementasi Web (Next.js)
- [x] **Inline Edit Judul** di `/dashboard/hadist/generate` dan halaman detail `/dashboard/hadist/generate/[id]`.
- [ ] **Endpoint Khusus Rename (`PATCH /api/brosur/rename`):**
  - Validasi judul baru tidak kosong, update `brosur.judul` (+ opsional `slug`), invalidasi cache hadits (`invalidateHadistCaches()`), dan opsional kirim push notifikasi topik `hadits_update`.
- [ ] **Bulk Rename / Rapikan Judul Otomatis:**
  - Fitur di `/dashboard/hadist/generate` atau `/admin/data-brosur` untuk merapikan judul berkode (misalnya `20170101a 2007`) menjadi format standar `YYYYMMDD - Topik Brosur`.

### C. Implementasi Flutter (`pustaka`)
- **Delta Sync (`lib/services/offline_sync_manager.dart`):**
  - Saat notifikasi `hadits_update` diterima atau pengguna membuka `UpdateBrosurScreenV2`, tarik pembaruan dari `/api/sync/delta?since=...`.
  - Jalankan `INSERT OR REPLACE` / `UPDATE` pada tabel lokal `brosur` (`judul`, `tahun`, `slug`, `updated_at`) berdasarkan `id`.
- **UI Refresh:**
  - Pastikan daftar brosur di `BrosurScreen`, hasil pencarian global, dan label *"Dirujuk dalam Brosur"* pada `DetailHaditsScreenV2` / `QuranScreenV2` membaca judul terbaru dari SQLite setelah sync selesai.

---

## 3. Perbaikan Pencarian (*Searching Ada yang Tidak Ditemukan*)

Mengatasi kasus ketika pengguna mencari kata kunci tertentu tetapi hasilnya kosong (`0 hasil`) padahal datanya ada di database.

### A. Akar Masalah Umum
1. **Perbedaan Ejaan / Transliterasi Indonesia–Arab:**
   - Pengguna mengetik `"sholat"`, `"rizki"`, `"takwa"`, `"romadhon"`, `"wudlu"`, sementara di naskah tertulis `"shalat"`, `"rezeki"`, `"taqwa"`, `"ramadhan"`, `"wudhu"`.
2. **Harakat & Karakter Khusus Arab:**
   - Teks Arab di database mengandung harakat/tashkil atau hamzah berbeda (`أ / إ / آ / ا`), sedangkan pencarian mengetik huruf gundul.
3. **Salah Ketik (*Typo*) & Pencarian Multi-Kata:**
   - Query 2–3 kata gagal saat memakai `ILIKE '%kata1 kata2%'` secara berurutan karena kata tersebut terpisah kalimat di dalil.
4. **Cakupan Kolom & Paginasi:**
   - Pencarian hanya memeriksa `terjemahan`, lupa memeriksa `catatan`, `perawi_sumber`, `kutipan_arab_gundul`, atau `brosur.judul`; atau data terpotong batas default 1000 baris PostgREST.

### B. Implementasi Web (Next.js)
- **Normalisasi & Fuzzy Per Kata (`utils/fuzzySearch.ts`):**
  - Terapkan `normalizeFuzzyText` (hapus harakat & tanda baca) + `phoneticNormalize` (`sh/s`, `kh/k`, `dz/z`, `dh/d`, `th/t`, `oo/u`, `aa/a`, `o/a`) + `levenshteinDistance`.
- **API Pencarian Dalil (`/api/hadist/items` & `/api/hadist-search`):**
  - Pecah query multi-kata menjadi token independen (`AND` antar token, `OR` lintas kolom `terjemahan`, `kutipan_arab_gundul`, `rawi_kitab`, `perawi_sumber`, `rawi_teratas`, `catatan`, `brosur.judul`).
  - Jika hasil exact/token = 0, jalankan fallback **sinonim/koreksi ejaan** dan **fuzzy match** agar tidak langsung mengembalikan kosong, serta tampilkan saran *"Apakah maksud Anda: ..."*.
- **Pencarian Ayat Al-Qur'an (`/api/hadist/kitab/al-quran`):**
  - Pastikan pencarian bisa berjalan lintas 114 surah (bukan hanya surah yang sedang aktif) jika user mencari dari halaman global `/quran`.

### C. Implementasi Flutter (`pustaka`)
- **Pencarian Offline SQLite (`lib/services/offline_database_helper.dart`):**
  - Simpan kolom `kutipan_arab_gundul` (tanpa harakat) dan `search_normalized` (lowercase tanpa tanda baca) pada tabel lokal `hadits` dan `brosur`.
  - Buat fungsi `normalizeSearchTokens(query)` di Dart untuk mengubah variasi ejaan (`sholat` → `shalat`, `wudlu` → `wudhu`, `romadhon` → `ramadhan`) lalu query SQLite `WHERE ... LIKE '%token1%' AND ... LIKE '%token2%'`.
- **Fallback Online & Saran:**
  - Jika pencarian offline di SQLite menghasilkan `0` baris dan perangkat sedang online, otomatis tawarkan atau fallback ke `/api/hadist/items?search=...` yang memiliki AI intent & fuzzy matcher server.

---

## Ringkasan Checklist Prioritas

| No | Item | Status Web (Next.js) | Status Flutter (`pustaka`) |
|----|------|----------------------|----------------------------|
| 1 | Opsi Ayat Per Kata (Word-by-Word) | `[x]` API `/api/quran/words` + UI Per Kata (`/quran`) | `[x]` Setting `showWordByWord` di `SettingsProvider` (`[ ]` UI `Wrap` di layar surah) |
| 2 | Rename Brosur + Sinkronisasi | `[x]` Inline edit + `PATCH /api/brosur/rename` + invalidasi cache | `[x]` Delta sync `updated_at` → tabel lokal `brosur` |
| 3 | Perbaikan Search Tidak Ditemukan | `[x]` Fuzzy per kata `/quran` + cakupan kolom `catatan`/`nama_surat`/`no_hadist`/`no_ayat` di `/api/hadist/items` | `[x]` Ekspansi varian ejaan + `raw_json` di `database_helper.dart` |
