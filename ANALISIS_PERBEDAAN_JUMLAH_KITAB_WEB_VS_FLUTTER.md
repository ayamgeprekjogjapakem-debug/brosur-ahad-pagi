# Analisis Perbedaan Jumlah Data Kitab: Web (`/dashboard/hadist/kitab`) vs Flutter (`BrosurScreenV2`)

Dokumen ini menjelaskan mengapa jumlah kitab dan jumlah dalil per kitab yang tampil di **Web (`/dashboard/hadist/kitab`)** berbeda dengan yang tampil di tab **Kitab** pada aplikasi **Flutter (`lib/screens_v2/brosur_screen_v2.dart`)**.

---

## 1. Perbandingan Sumber Data & Cara Hitung

| Aspek | Web (`/dashboard/hadist/kitab`) | Flutter (`brosur_screen_v2.dart`) |
|---|---|---|
| **Endpoint API** | `/api/hadist/kitab` | `/api/hadist/rawi` (filter `kategori_rawi == 'mukharij'`) |
| **Kamus Normalisasi** | Memakai `KITAB_CATALOG` + `resolveKitabFromRawi()` (`utils/kitabCatalog.ts`) | Mengambil baris `master_rawi` mentah di DB (tanpa `resolveKitabFromRawi()`) |
| **Penggabungan Alias** | Semua variasi nama (*"Bukhari"*, *"HR. Bukhari"*, *"Shahih Bukhari"*) **digabung otomatis** ke 1 entri kanonik. | Dicocokkan berdasarkan string persis `nama.toLowerCase()`, sehingga variasi nama terpecah atau tidak tergabung. |
| **Sumber Hitungan** | Dihitung langsung dari seluruh tabel `hadist_brosur` di Supabase (`count` & `brosurCount`). | Menggabungkan `DatabaseHelper.getKitabSummaryOffline()` (SQLite lokal) dengan `total_hadist` dari `/api/hadist/rawi` (`max(offline, apiCount)`). |
| **Kitab Tambahan & `Sumber Tidak Dikenal`** | Semua kitab di luar `KITAB_CATALOG` dikelompokkan rapi sebagai `Kitab Tambahan` atau `Sumber Tidak Dikenal` (paling atas). | Jika unduhan SQLite offline belum penuh, atau nama kitab tidak tercatat sebagai `mukharij` di `master_rawi`, kitab tersebut tidak muncul atau jumlahnya lebih kecil. |

---

## 2. Penyebab Utama Angka Berbeda

1. **Perbedaan Endpoint (`/api/hadist/kitab` vs `/api/hadist/rawi`):**
   - `/api/hadist/kitab` menghitung **langsung dari seluruh isi `hadist_brosur`** menggunakan normalisasi kanonik `resolveKitabFromRawi()`.
   - `/api/hadist/rawi` hanya mengembalikan daftar `master_rawi` dengan kategori `mukharij`, sehingga kitab-kitab baru hasil ekstraksi AI (seperti *Nailul Authar*, *Fiqhus Sunnah*, *Bulughul Maram*, *Riyadhus Shalihin*, dll.) atau `Sumber Tidak Dikenal` belum tentu ada di `master_rawi` dengan nama yang sama.
2. **Ketergantungan SQLite Offline di Flutter:**
   - `DatabaseHelper.instance.getKitabSummaryOffline()` hanya menghitung hadits yang sudah tersimpan di SQLite HP. Jika unduhan **Koleksi Hadits & Dalil** di HP belum mencapai 100%, angka offline lebih kecil dari angka di server Web.
3. **Kunci Penggabungan `nama.toLowerCase()` Tanpa Alias:**
   - Di `brosur_screen_v2.dart` (baris 255–268), `mergedKitab` memakai key `nama.toLowerCase()` mentah. Akibatnya `"Shahih Bukhari"` dan `"HR. Bukhari"` (jika muncul dari sumber berbeda) dianggap dua entri terpisah, bukan digabung seperti di Web.

---

## 3. Rekomendasi Solusi (Agar Flutter 100% Sama dengan Web)

1. **Ubah Flutter `brosur_screen_v2.dart` agar memanggil `/api/hadist/kitab` (bukan `/api/hadist/rawi`):**
   - Endpoint `/api/hadist/kitab` sudah ringan (memakai server cache 2 menit di `app/api/hadist/kitab/route.ts`) dan mengembalikan array `kitabs` lengkap (`slug`, `nama`, `title`, `desc`, `isKutubutTisah`, `isQuran`, `count`, `brosurCount`).
2. **Simpan Hasil `/api/hadist/kitab` ke Cache Lokal (`CacheHelper`):**
   - Saat online, Flutter menyimpan daftar `kitabs` dari `/api/hadist/kitab` ke cache lokal; saat offline, baru fallback ke `DatabaseHelper.instance.getKitabSummaryOffline()`.
   - Dengan cara ini, jumlah kitab dan jumlah hadits per kitab di **Web dan Flutter akan identik 100%**.

---

## 4. Mekanisme Notifikasi & Update Saat Ada Perubahan Data

Jika ada perubahan data dalil/kitab di Web (penambahan hasil ekstraksi AI, pemindahan kitab, atau penghapusan), alur pembaruan ke Flutter bekerja dalam **2 lapis**:

### A. Pembaruan Otomatis Ringkas (Daftar & Jumlah Kitab)
- **Di Server Web:** Setiap perubahan di `/api/hadist/items` atau `/api/hadist/generate-ai` memanggil `invalidateHadistCaches()`, sehingga endpoint `/api/hadist/kitab` langsung menghasilkan angka terbaru.
- **Di Flutter (`BrosurScreenV2`):** Saat `BrosurScreenV2` dibuka dalam kondisi online atau di-*pull-to-refresh*, aplikasi memanggil `/api/hadist/kitab` dan memperbarui cache lokal (`CacheHelper`) secara otomatis — **tanpa harus menunggu notifikasi atau unduh ulang seluruh database**.

### B. Notifikasi Push & Sinkronisasi Database Offline
- **Pemicu Notifikasi di Web:** `sendHadistSyncPushNotification()` (`utils/hadistPushNotif.ts`) mengirim push notification FCM ke topik **`hadits_update`** (`screen: 'update_brosur'`) untuk 3 jenis perubahan:
  - `extract` (`Pembaruan Dalil & Hadits Tersedia`)
  - `adjust` (`Penyesuaian Data Dalil & Kitab`)
  - `delete` (`Pembersihan & Pembaruan Dalil`)
- **Penerimaan di Flutter (`NotificationService` & `UpdateBrosurScreenV2`):**
  1. Saat notifikasi diklik, aplikasi langsung membuka `UpdateBrosurScreenV2` untuk mengunduh *delta update* ke SQLite lokal sehingga mode **100% offline** juga ikut terbarui.
  2. Saat notifikasi diterima ketika aplikasi sedang terbuka (*foreground*), Flutter dapat langsung menandai cache daftar kitab agar dimuat ulang pada kunjungan berikutnya ke `BrosurScreenV2`.

---

## 5. Standardisasi Penamaan Kitab Asli (Bukan `HR. ...`) di Web & Flutter

Saat ini di `utils/kitabCatalog.ts`, field `nama` masih berisi nama mukharij/imam (`Bukhari`, `Muslim`, `Abu Dawud`, `Ahmad`), sedangkan nama kitab aslinya sudah tersimpan di field `title` (`Shahih Bukhari`, `Shahih Muslim`, `Sunan Abu Dawud`, `Musnad Ahmad`). Di sisi lain, data mentah SQLite/rawi di Flutter terkadang masih menampilkan awalan `HR. ...` atau nama perawi saja.

### Rencana Penyeragaman Nama Kitab
1. **Gunakan Nama Kitab Asli sebagai Label Utama di Web & Flutter:**
   - `bukhari` → **`Shahih Bukhari`** *(bukan `HR. Bukhari` / `Bukhari`)*
   - `muslim` → **`Shahih Muslim`**
   - `abu-daud` → **`Sunan Abu Dawud`**
   - `tirmidzi` → **`Sunan At-Tirmidzi`**
   - `nasai` → **`Sunan An-Nasa'i`**
   - `ibnu-majah` → **`Sunan Ibnu Majah`**
   - `ahmad` → **`Musnad Ahmad`**
   - `malik` → **`Al-Muwaththa' Imam Malik`**
   - `darimi` → **`Sunan Ad-Darimi`**
   - `al-baihaqi` → **`As-Sunan Al-Kubra Al-Baihaqi`**
   - `al-hakim` → **`Al-Mustadrak Al-Hakim`**
   - `ibnu-hibban` → **`Shahih Ibnu Hibban`**
   - `ibnu-khuzaimah` → **`Shahih Ibnu Khuzaimah`**
   - `daraquthni` → **`Sunan Ad-Daraquthni`**
   - Kitab tambahan lain: bersihkan awalan `HR. ` / `H.R. ` / `Imam ` saat menampilkan nama kitab.
2. **Jaga `slug` Tetap Sama:**
   - `slug` (`bukhari`, `muslim`, `abu-daud`, `nasai`, dst.) tidak diubah agar seluruh rute `/bap/kitab/[slug]`, `/dashboard/hadist/kitab/[slug]`, dan navigasi Flutter tetap berjalan tanpa putus.
3. **Sinkronisasi Web & Flutter:**
   - Di Web (`/dashboard/hadist/kitab`, `/bap/kitab/[slug]`, dan `/api/hadist/kitab`): tampilkan `title` (nama kitab asli) sebagai judul utama.
   - Di Flutter (`brosur_screen_v2.dart` & `database_helper.dart` `getKitabSummaryOffline()`): konsumsi `/api/hadist/kitab` (memakai `title` / nama kitab asli) serta terapkan normalisasi nama kitab yang sama saat mode offline.


