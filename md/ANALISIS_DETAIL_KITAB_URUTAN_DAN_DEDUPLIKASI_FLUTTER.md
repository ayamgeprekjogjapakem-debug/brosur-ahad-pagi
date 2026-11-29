# Analisis Detail Kitab di Flutter (`KitabDetailScreenV2`): Urutan Juz-Halaman-Nomor, Penggabungan Duplikat & Letak Brosur

Dokumen ini menjawab **"apakah bisa?"** serta menjelaskan implementasi lengkap fitur detail kitab pada tab **Kitab** di [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart) menuju layar baru [kitab_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_detail_screen_v2.dart).

---

## 1. Jawaban Singkat: **Sangat Bisa & Sudah Diimplementasikan**

Data `hadist_brosur` (dan salinan offline-nya di SQLite tabel `hadits.raw_json`) sudah menyimpan field takhrij terstruktur (`juz`, `halaman`, `no_hadist`, `perawi_sumber`, `kutipan_arab`, `terjemahan`, `rawi_teratas`) beserta relasi `brosur` (`id`, `slug`, `judul`, `tahun`). Dengan demikian pengurutan numerik, penggabungan duplikat, dan pelacakan letak di brosur mana saja dapat dijalankan **langsung di aplikasi (Offline-First & Online)**.

---

## 2. Alur Kerja Detail Kitab (`KitabDetailScreenV2`)

### A. Sumber Data (`Offline-First` + Pull-to-Refresh)
1. Saat sebuah kitab di tap pada tab **Kitab** (misal `HR. Bukhari`), `BrosurScreenV2` membuka `KitabDetailScreenV2(kitabName: ..., namaArab: ...)`.
2. Layar langsung memuat seluruh entri kitab tersebut dari SQLite lokal (`DatabaseHelper.instance.getHaditsByFilterOffline(rawiKitab: ..., limit: 3000)`).
3. Bila data lokal masih kosong atau pengguna menarik layar ke bawah / menekan ikon **Reload**, layar mengambil data terbaru dari `GET /api/hadist/items?rawi_kitab=...` melalui `HadistApiService.searchHadist`.

### B. Penggabungan Hadits Ganda (*Deduplication*) + Pengumpulan Lokasi Brosur
Satu hadits yang sama sering dikutip ulang di beberapa brosur yang berbeda. Pada metode `_processRawItems`:
- **Ekstraksi Nomor Takhrij (`_extractTakhrijNumbers`):**
  Membaca `juz`, `halaman`, dan `no_hadist`; bila salah satunya kosong di kolom terpisah, sistem otomatis mengekstraknya dari pola teks `perawi_sumber` / `terjemahan` (`Juz ...`, `Hal. ...`, `No. ...`).
- **Kunci Penggabungan (`_buildDedupKey`):**
  1. Bila memiliki kombinasi `(no + juz/hal)` → dikunci berdasarkan `takhrij:<kitab>|j=<juz>|h=<hal>|n=<no>`.
  2. Bila nomor/juz/halaman belum lengkap tetapi teks Arab cukup panjang (`>= 25` huruf) → dikunci berdasarkan **teks Arab yang sudah dinormalisasi tanpa harakat** (`SearchHelper.normalizeArabic`).
  3. Fallback → nomor hadits (`no:<kitab>|<no>`) atau prefix terjemahan terbersihkan.
- **Hasil Penggabungan (`_MergedKitabHadits`):**
  - Entri kembar digabung menjadi **1 kartu hadits unik** dengan metadata terlengkap (mengambil matan Arab/terjemahan paling panjang & mengisi `juz`/`hal`/`no` yang kosong).
  - Semua brosur yang mengutip hadits tersebut dikumpulkan ke dalam `entry.brosurs` (unik berdasarkan `slug` & `judul`, diurutkan dari tahun terbit terbaru ke terlama).

### C. Pengurutan Ketat: `Juz → Halaman → Nomor Hadits`
Daftar hadits unik diurutkan secara numerik:
1. **`Juz`** terkecil ke terbesar (entri tanpa juz ditempatkan setelah yang ber-juz).
2. **`Halaman`** terkecil ke terbesar.
3. **`Nomor Hadits`** terkecil ke terbesar.
4. Tie-breaker berdasarkan urutan abjad terjemahan.

### D. Interaksi Saat Hadits Diklik → Muncul Letak di Brosur Mana Saja
- Setiap kartu menampilkan badge **`Juz X`**, **`Hal. Y`**, **`No. Z`** dan badge jumlah kemunculan **`N Brosur`** (ditandai khusus bila muncul di `> 1` brosur, lengkap dengan filter chip `Muncul >1 Brosur` dan filter `Juz`).
- Saat kartu diklik (`_showBrosurLocationsSheet`), muncul **Bottom Sheet** berisi:
  - Ringkasan takhrij, matan Arab RTL, terjemahan lengkap, dan tombol **Detail** ke `DetailHaditsScreenV2`.
  - Daftar **"Letak di Brosur (N Brosur)"** berisi kartu brosur lengkap dengan **tahun** dan **judul brosur**.
  - Mengetuk salah satu brosur langsung membuka `DetailBrosurScreenV2` pada brosur tersebut beserta highlight & auto-scroll ke posisi haditsnya.

---

## 3. File Terkait
- [kitab_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_detail_screen_v2.dart) — Layar detail kitab dengan dedup, sorting `Juz → Hal → No`, filter, dan modal daftar lokasi brosur.
- [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart) — Menghubungkan tap item pada tab **Kitab** langsung ke `KitabDetailScreenV2`.
