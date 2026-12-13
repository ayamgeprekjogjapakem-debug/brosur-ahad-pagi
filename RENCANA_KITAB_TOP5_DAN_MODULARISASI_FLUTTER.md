# Rencana Tampilan 5 Kitab Teratas, Total Sumber Kitab Rujukan (Web & Flutter), & Modularisasi Component-Based Flutter

Dokumen ini merangkum analisis kondisi saat ini serta rencana implementasi untuk:
1. Menampilkan **5 kitab teratas terlebih dahulu** di Flutter beserta tombol ekspansi untuk melihat seluruh daftar.
2. Menampilkan informasi **total sumber kitab rujukan** secara konsisten di **Web** dan **Flutter**.
3. Memecah `brosur_screen_v2.dart` (saat ini **1.464 baris** dalam satu `State` class) menjadi arsitektur **component-based** agar bersih, terstruktur, dan bebas *spaghetti code*.

---

## 1. Kondisi Saat Ini & Masalah

### A. Flutter (`lib/screens_v2/brosur_screen_v2.dart`)
- **Terlalu Panjang (Monolitik / Spaghetti Code)**:
  - File `brosur_screen_v2.dart` memiliki **1.464 baris** dalam satu class `_BrosurScreenV2State`.
  - Logika pengambilan data (`_loadLocalData`, `_reloadAllData`, `_performSearch`), UI search bar, segmented tab, strip terbitan terbaru, Tab Tahun, Tab Kitab, dan Tab Tema semuanya menumpuk di dalam satu method `build()`.
- **Tab Kitab (`_selectedTab == 1`, baris 896–1190)**:
  - Merender seluruh `_kitabList` sekaligus tanpa batasan awal (bisa puluhan item langsung memenuhi scroll layar).
  - Belum menampilkan ringkasan jumlah **total sumber kitab rujukan** pada header section *"Berdasarkan Kitab Rujukan"*.
- **Konvensi Folder Proyek**:
  - Di `lib/screens_v2/components/` sudah tersedia subfolder berbasis fitur seperti `ai_chat/` dan `quran/`. Pola yang sama sangat tepat digunakan untuk `components/brosur/`.

### B. Web (`app/dashboard/hadist/kitab/page.tsx`)
- Di halaman `/dashboard/hadist/kitab`:
  - Kartu statistik menampilkan `Al-Qur'an`, `Kutubut Tis'ah (9 Kitab)`, `Total Hadits / Kitab Terisi (kitabWithDataCount kategori aktif)`, dan `Tidak Dikenal`.
  - **Belum ada indikator eksplisit jumlah keseluruhan sumber kitab rujukan** (`kitabRows.length`, yaitu total seluruh entri sumber/kitab yang terdaftar di katalog + tambahan + tidak dikenal).

---

## 2. Rancangan Perubahan

### A. Flutter — Arsitektur Component-Based (`lib/screens_v2/components/brosur/`)

Membuat folder khusus `lib/screens_v2/components/brosur/` agar `brosur_screen_v2.dart` hanya bertugas sebagai *screen coordinator* (state utama & navigasi), bukan tempat menulis ratusan baris widget inline.

#### 1. `lib/screens_v2/components/brosur/kitab_card.dart`
Komponen stateless khusus untuk satu item kitab:
- **`QuranKitabCard`**: Kartu gradient hijau khusus `Al-Qur'anul Karim` (menampilkan total dalil & brosur terkait, tap ke `KitabQuranDetailScreenV2`).
- **`HadistKitabCard`**: Kartu standar untuk Kitab Hadits maupun `Sumber Belum Teridentifikasi` (menampilkan nama resmi kitab tanpa awalan `HR.`, nama Arab opsional, jumlah dalil & brosur terkait, serta tap ke `KitabDetailScreenV2`).

#### 2. `lib/screens_v2/components/brosur/brosur_kitab_section.dart`
Komponen terpisah khusus untuk **Tab Kitab** (`BrosurKitabSection`):
- **Header Ringkasan Total Sumber**:
  - Menampilkan judul *"Berdasarkan Kitab Rujukan"* disertai badge jumlah:
    - **`Total X Sumber`** (`kitabList.length` sumber rujukan yang terdata dari `/api/hadist/kitab` / SQLite offline).
    - Opsional sub-info jumlah yang aktif memiliki dalil bila berbeda dari total katalog.
- **Tampilan 5 Teratas Dahulu (Top-5 Preview + Expandable)**:
  - Secara default (`_showAll = false`), hanya menampilkan **5 item teratas** (`kitabList.take(5)`).
  - Jika `kitabList.length > 5`, di bagian bawah daftar ditampilkan tombol bersih (pill/outlined button):
    - Saat ringkas: **"Lihat Semua ($total Sumber Rujukan)"** dengan ikon panah bawah.
    - Saat diperluas: **"Tampilkan 5 Teratas"** dengan ikon panah atas.
- **Empty State**:
  - Menangani tampilan kosong / sedang memuat secara terenkapsulasi di dalam komponen ini.

#### 3. Pembersihan `brosur_screen_v2.dart` (Tahap Lanjutan Opsional / Bertahap)
Agar `brosur_screen_v2.dart` makin ramping dan konsisten component-based, blok UI besar lainnya juga siap dipisah ke `lib/screens_v2/components/brosur/`:
- `brosur_latest_strip.dart` — Strip Terbitan Terbaru (saat ini baris ~672–813).
- `brosur_tahun_tab.dart` — Grid daftar tahun brosur (saat ini baris ~815–895).
- `brosur_tema_tab.dart` — Koleksi Tematik Brosur & Tema Dalil (saat ini baris ~1192–1455).

> Pada implementasi tahap ini, prioritas utama adalah memindahkan seluruh blok **Tab Kitab** (~295 baris) keluar dari `brosur_screen_v2.dart` ke `components/brosur/brosur_kitab_section.dart` dan `components/brosur/kitab_card.dart`.

---

### B. Web — Penambahan Info Total Sumber Kitab Rujukan (`app/dashboard/hadist/kitab/page.tsx`)

1. **Badge / Counter Total Sumber Kitab Rujukan di Header**:
   - Menambahkan pill ringkasan di header (sebelah judul *Koleksi Al-Qur'an & Kitab Hadits* atau di bar statistik):
     - Contoh: **`Total {kitabRows.length} Sumber Kitab Rujukan`** (dan saat filter aktif, menampilkan `{filteredRows.length} dari {kitabRows.length} sumber`).
2. **Konsistensi Angka dengan Flutter**:
   - Baik Web (`/dashboard/hadist/kitab`) maupun Flutter (`BrosurKitabSection`) sama-sama membaca sumber tunggal `/api/hadist/kitab`, sehingga angka **Total Sumber Kitab Rujukan** (`kitabs.length`) di Web dan Flutter akan **selalu sama persis**.

---

## 3. Ringkasan Struktur File Setelah Implementasi

```text
FLUTTER (pustaka):
lib/screens_v2/
├── brosur_screen_v2.dart                     # Jauh lebih ringkas; memanggil BrosurKitabSection
└── components/
    └── brosur/
        ├── kitab_card.dart                   # QuranKitabCard & HadistKitabCard
        └── brosur_kitab_section.dart         # Header total sumber + Top 5 + tombol Lihat Semua

WEB (brosur-ahad-pagi):
app/dashboard/hadist/kitab/page.tsx           # Menampilkan badge/info Total Sumber Kitab Rujukan
```

---

## 4. Checklist Implementasi

- [ ] Buat `lib/screens_v2/components/brosur/kitab_card.dart` (`QuranKitabCard`, `HadistKitabCard`).
- [ ] Buat `lib/screens_v2/components/brosur/brosur_kitab_section.dart` dengan:
  - [ ] Header info **Total N Sumber Kitab Rujukan**.
  - [ ] Default tampil **5 teratas** (`take(5)`).
  - [ ] Tombol toggle **"Lihat Semua (N Sumber)"** / **"Tampilkan 5 Teratas"**.
- [ ] Refaktor Tab Kitab di `lib/screens_v2/brosur_screen_v2.dart` agar menggunakan `BrosurKitabSection` (menghapus ~270 baris kode inline).
- [ ] Tambahkan tampilan **Total Sumber Kitab Rujukan** di `app/dashboard/hadist/kitab/page.tsx`.
- [ ] Verifikasi dengan `flutter analyze` dan `npx tsc --noEmit`.
