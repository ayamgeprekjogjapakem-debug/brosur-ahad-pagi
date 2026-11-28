# Analisis Sumber Data Searching di Aplikasi Mobile (Flutter)

Dokumen ini menjawab apakah fitur pencarian di aplikasi mobile Flutter (**`pustaka`**) menggunakan **data hasil parsing Hadits (`/api/hadist/items` → tabel `hadist_brosur`)** atau **data teks brosur mentah (tabel `brosur`)**.

---

## Ringkasan Jawaban

| Layar / Jalur Pencarian | Sumber Data Utama | Menggunakan Data API Hadits Hasil Parsing (`hadist_brosur`)? | Keterangan |
| :--- | :--- | :---: | :--- |
| **1. Pencarian Utama Home & Drawer**<br>(`HomeScreenV2` / `HomeDrawer` → `HaditsSearchResultsScreen`) | SQLite `hadits` (`hadits_fts`) & `/api/hadist/items` | **YA (Utama)** | Mengambil & mencari data dari `hadist_brosur` (hasil parsing). *Catatan:* saat offline & hasil `hadits` kosong, ada fallback langkah ke-4 ke tabel `brosur` (`brosur_fts`). |
| **2. Tab Daftar Hadits Offline**<br>(`UpdateBrosurScreenV2` → `PusatDatabaseView`) | SQLite `hadits` / Hive `hadist_api_*` | **YA (100%)** | Memfilter koleksi hadits yang diunduh dari `/api/hadist/items`. |
| **3. Pencarian di Menu Brosur**<br>(`BrosurScreenV2` / `BrosurListScreen` → `SearchResultsScreen`) | SQLite `brosur` (`brosur_fts`) & Hive `brosur_*` | **TIDAK (Utama = Naskah Brosur)** | Mencari teks naskah brosur (`teks_polos` / HTML brosur). Hanya fallback ke `/api/hadist/items` bila lokal kosong & online. |
| **4. Pencarian Al-Qur'an**<br>(`QuranScreenV2` → `QuranSearchScreenV2`) | SQLite `ayat` (`ayat_fts`) | **TIDAK (Khusus Mushaf/Ayat)** | Mencari terjemahan 114 surah Al-Qur'an lokal. |

---

## 1. Sumber Data API Hadits yang Sudah Diparsing (`hadist_brosur`)

Pada backend Next.js (`app/api/hadist/items/route.ts`):
- Endpoint **`GET /api/hadist/items`** mengambil data dari tabel **`hadist_brosur`**, yaitu data dalil (Hadits & kutipan Al-Qur'an) yang **sudah diparsing** melalui generator (`/dashboard/hadist/generate`) dan dikelola di `/dashboard/hadist` & `/admin/hadist`.
- Field terstruktur yang dihasilkan: `kutipan_arab`, `terjemahan`, `rawi_kitab`, `perawi_sumber`, `rawi_teratas`, `juz`, `halaman`, `no_hadist`, `kelompok_hadist`, serta relasi `brosur`.
- Endpoint ini **hanya** ikut mencari ke tabel naskah mentah `brosur` bila parameter `include_brosur=1` dikirim.

Di Flutter, saat panggilan online maupun sinkronisasi dilakukan:
- **`HadistApiService.searchHadist`** (`lib/services/hadist_api_service.dart`): memanggil `https://www.ulilalbab.fun/api/hadist/items?search=<query>` **tanpa** `include_brosur=1`. Artinya respon API **100% murni dari `hadist_brosur` (hasil parsing)**.
- **`CacheHelperOffline.syncPopularHadistApiTopics`** (`lib/utils/cache_helper_offline.dart`): mengunduh data dari `/api/hadist/items` lalu menyimpannya ke SQLite tabel **`hadits`** (kolom `raw_json` berisi objek utuh hasil parsing + indeks FTS5 **`hadits_fts`**).

---

## 2. Alur Detail Pencarian Utama (`HaditsSearchResultsScreen`)

Saat pengguna mengetik kata kunci di **Home** (`HomeScreenV2` → `HaditsSearchResultsScreen`):

1. **Pencarian Offline-First (`DatabaseHelper.searchHaditsAndDalil`)**
   - **Langkah 1–3 (`Cache RAM` → `hadits_fts` AND/OR → `Vocab Fuzzy`)**:
     Mencari langsung ke tabel **`hadits`** dan **`hadits_fts`** di SQLite, yaitu salinan lokal dari **data API hadits yang sudah diparsing**.
   - **Fallback Hive (`getSavedHadistApiItems`)**:
     Jika SQLite tidak mengembalikan hasil, memeriksa cache `hadist_api_query_*` / `hadist_api_master_items` (juga hasil `/api/hadist/items`).
   - **Langkah 4 di SQLite (`includeBrosurFallback: true`)**:
     Apabila di tabel `hadits` lokal ditemukan **0 hasil**, `searchHaditsAndDalil` memiliki fallback terakhir ke **`searchBrosur(...)`** (tabel **`brosur` / `brosur_fts`**, yaitu potongan teks naskah brosur mentah hasil `stripHtml`, bukan hasil parsing `hadist_brosur`).

2. **Pencarian Server / Fallback Online (`HadistApiService.searchHadist`)**
   - Dijalankan otomatis jika pencarian lokal kosong dan perangkat online, atau saat pengguna menekan tombol **Cek Server**.
   - Mengambil langsung dari `/api/hadist/items?search=<query>` (**100% data hasil parsing `hadist_brosur`**), lalu menyimpannya ke tabel `hadits` SQLite untuk pencarian offline berikutnya.

---

## 3. Jalur Pencarian yang Masih Pakai Data Naskah Brosur (`SearchResultsScreen`)

Berbeda dari pencarian Home, pencarian dari halaman **Brosur** (`BrosurScreenV2`, `BrosurListScreen`, `YearListScreen`, `BrosurDetailScreen`) membuka `SearchResultsScreen` → `HomeProvider.performSearch` → `CacheHelper.searchBrosur`:
1. Mencari di **`DatabaseHelper.searchBrosur`** (tabel `brosur` / `brosur_fts` yang berisi HTML & `teks_polos` naskah brosur).
2. Jika kosong, mencari di **`CacheHelper.localSearchBrosur`** (Hive `brosur_*`).
3. Hanya jika lokal kosong dan perangkat online, memanggil `https://www.ulilalbab.fun/api/hadist/items?search=...`.

---

## 4. Catatan Penting (Rekomendasi Penyelarasan)

Jika Anda ingin pencarian utama di **`HaditsSearchResultsScreen`** **100% ketat hanya memakai data hasil parsing (`hadist_brosur`) tanpa pernah mencampur potongan teks naskah brosur mentah** bahkan saat offline:
- Pada `lib/screens_v2/hadits_search_results_screen.dart` pemanggilan `DatabaseHelper.instance.searchHaditsAndDalil(...)` cukup diberi **`includeBrosurFallback: false`** (seperti sebelumnya) dan pastikan pengguna sudah melakukan sinkronisasi data Hadits API di menu **Update / Pusat Database** agar tabel `hadits` lokal terisi penuh.
- Sebaliknya, jika `includeBrosurFallback: true` dipertahankan, pencarian offline akan tetap menampilkan cuplikan naskah brosur bila suatu dalil belum masuk ke tabel `hadits` lokal.
