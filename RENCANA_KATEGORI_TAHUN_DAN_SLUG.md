# Analisis Kondisi Saat Ini & Rencana Perubahan: Kategori/Tahun & Solusi Slug

Dokumen ini merangkum kondisi sistem saat ini (*As-Is*) dan rencana perubahan (*To-Be*) untuk:
1. Halaman **Kategori Tahun** di `/admin/data-brosur/tahun` → diubah tampilannya menjadi **List** dan strukturnya menjadi **`kategori/tahun`**.
2. **Standardisasi & Solusi Slug** pada admin (Tambah/Edit Brosur) serta resolver URL publik (`/bap/...`).

---

## 1. Kondisi Saat Ini (*As-Is*)

### A. Halaman `/admin/data-brosur/tahun`
- **Route & Navigasi:**
  - Halaman utama berada di `app/admin/data-brosur/tahun/page.tsx` yang merender `<AdminDataBrosurView initialTab="tahun" />`.
  - Di `app/admin/components/AdminSidebar.tsx` (baris 300–311), menu mengarah ke `/admin/data-brosur/tahun` dengan label **Kategori Tahun**.
  - Di `app/admin/data-brosur/AdminDataBrosurView.tsx` (baris 1113–1114), perpindahan tab memanggil `router.push('/admin/data-brosur/tahun')`.
- **Tampilan UI Saat Ini:**
  - Tab Tahun di `AdminDataBrosurView.tsx` (baris 2001–2069) dirender sebagai **Grid Kartu 4 Kolom** (`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5`).
  - Setiap kartu menampilkan ikon kalender, badge jumlah edisi (`{count} Edisi`), tombol hapus (jika `count === 0`), judul `Tahun {year}`, link `Lihat Brosur ({count})`, dan link `+ Brosur`.
- **Sumber Data Tahun:**
  - Diambil dari nilai unik `brosur.tahun` di Supabase digabung dengan `system_settings` (`key: 'custom_years'`).

### B. Penanganan `slug` Saat Ini
- **Format Slug di Database & Form Tambah:**
  - Di `app/admin/data-brosur/new/page.tsx` (baris 232 & 242) dan `app/dashboard/data/create/page.tsx` (baris 42 & 88), slug otomatis dibentuk dengan format:
    ```text
    BAP-(Brosur-Ahad-Pagi)-{tahun}-{judul-dibersihkan}
    ```
  - Pada data lama hasil impor di database (contoh record `20180114a_2007`), slug tersimpan sebagai:
    ```text
    BAP-(Brosur-Ahad-Pagi)-2018-20180114a-2007-20180114a-2007
    ```
- **Masalah pada Slug Saat Ini:**
  1. **Karakter tidak ramah URL & inkonsisten:** Mengandung huruf kapital (`BAP`), tanda kurung `( )`, dan sering terjadi pengulangan segmen tahun/ID (contoh `-2018-20180114a-2007-20180114a-2007`).
  2. **Ketidaksinkronan saat Edit:** Di `app/admin/data-brosur/edit/[id]/page.tsx`, saat admin mengubah `judul` atau `tahun`, `slug` tidak otomatis diperbarui dan tidak tersedia tombol *auto-generate* ulang yang bersih.
  3. **Link publik tidak seragam:** Di `app/bap/[year]/page.tsx` (baris 67–74), tautan dibuat dari `judul` yang di-slug-kan langsung (`cleanSlug`), sedangkan halaman Edit (`edit/[id]/page.tsx` baris 217) dan sebagian fitur *Share* mengarah ke `brosur.slug` mentah dari DB.
  4. **Lookup di `utils/brosurLookup.ts`:** Sudah cukup fleksibel menangani prefix `BAP-(Brosur-Ahad-Pagi)-` maupun `bap-brosur-ahad-pagi-`, namun normalisasi slug di sisi pembuatan/penyimpanan belum seragam.

---

## 2. Permasalahan yang Diselesaikan
1. **Tampilan Grid terlalu memakan tempat** untuk daftar tahun yang semakin banyak (1994–2026+); tampilan **List / Tabel** jauh lebih cepat dipindai, ringkas, dan konsisten dengan tab *Semua Brosur*.
2. **Struktur route `/admin/data-brosur/tahun`** perlu ditata menjadi **`/admin/data-brosur/kategori/tahun`** agar semantik URL lebih rapi (`kategori/tahun`) sambil tetap menjaga kompatibilitas jika ada akses ke `/admin/data-brosur/tahun`.
3. **Slug perlu disolusikan** agar bersih, huruf kecil semua (*lowercase*), bebas tanda kurung/simbol aneh, tidak duplikat segmen tahun/kode, serta sinkron antara Admin (Tambah/Edit), Database, dan URL Publik (`/bap/[year]/[slug]`).

---

## 3. Rencana Perubahan (*To-Be*)

### A. Perubahan Route & Tampilan `kategori/tahun`
1. **Route Baru + Kompatibilitas:**
   - Buat halaman `/admin/data-brosur/kategori/tahun/page.tsx` (`app/admin/data-brosur/kategori/tahun/page.tsx`) yang merender `<AdminDataBrosurView initialTab="tahun" />`.
   - Ubah `app/admin/data-brosur/tahun/page.tsx` menjadi redirect permanen/otomatis ke `/admin/data-brosur/kategori/tahun` (agar bookmark/link lama tetap berjalan).
   - Perbarui `AdminSidebar.tsx` dan `AdminDataBrosurView.tsx` (`handleTabChange` dan pengecekan `pathname.includes('/data-brosur/kategori/tahun') || pathname.includes('/data-brosur/tahun')`).
2. **Ubah Tampilan Tahun Menjadi List (Tabular):**
   - Ganti grid 4 kolom di `AdminDataBrosurView.tsx` menjadi **List / Tabel** dengan baris-baris yang bersih:
     - **Kolom Tahun** (contoh: `Tahun 2026` + subteks slug/kategori `/bap/2026`)
     - **Kolom Jumlah Edisi** (badge `{count} Edisi`)
     - **Kolom Aksi** (tombol `Lihat Brosur`, tombol `+ Tambah Brosur`, tombol `Hapus` khusus tahun kosong `count === 0`)
   - Tetap pertahankan kotak pencarian tahun, total kategori tahun, tombol `Tambah Tahun`, dan paginasi.

### B. Solusi Standardisasi Slug
1. **Helper Terpusat (`utils/slug.ts` atau di `utils/brosurLookup.ts`):**
   - Buat fungsi `slugifyText(text: string): string` (lowercase, ganti non-alfanumerik menjadi `-`, rapikan `-` ganda & trim `-` di awal/akhir).
   - Buat fungsi `buildBrosurSlug(judul: string, tahun?: string | number): string`:
     - Menghasilkan slug bersih tanpa tanda kurung `( )`, tanpa prefix panjang `BAP-(Brosur-Ahad-Pagi)-` yang berulang, dan tanpa duplikasi tahun jika judul sudah diawali tanggal/tahun (misal `20180114 Ikhlash` → `20180114-ikhlash` atau `2018-20180114-ikhlash` sesuai standar URL bersih).
     - Format yang direkomendasikan:
       - Jika sudah ada route `/bap/[year]/[slug]`, maka bagian `[year]` sudah ada di URL path. Oleh karena itu `[slug]` cukup bersih dari judul/kode edisi (contoh: `20180114-ikhlash` atau `andad-menurut-ibnu-abbas`), sehingga URL publiknya rapi:
         `/bap/2018/20180114-ikhlash`
2. **Integrasi di Form Tambah & Edit Admin:**
   - **Tambah Brosur (`app/admin/data-brosur/new/page.tsx` & `app/dashboard/data/create/page.tsx`):**
     - Gunakan `buildBrosurSlug(judul, tahun)` untuk auto-generate slug yang bersih.
     - Validasi unik/sanitasi slug sebelum simpan ke Supabase.
   - **Edit Brosur (`app/admin/data-brosur/edit/[id]/page.tsx`):**
     - Tambahkan tombol **"Buat Slug Otomatis"** di sebelah input slug agar admin bisa memperbarui slug lama yang berantakan menjadi slug bersih kapan saja.
     - Tambahkan sanitasi otomatis pada input slug (spasi/simbol otomatis menjadi `-`, huruf kecil) dan preview tautan publik `/bap/${tahun}/${slug}`.
3. **Kompatibilitas Penuh URL Publik (`utils/brosurLookup.ts`):**
   - Pastikan `findBrosurBySlugAndYear` tetap dapat menemukan data baik diakses lewat:
     - Slug bersih baru (`/bap/2018/20180114-ikhlash`)
     - Slug lama di DB (`/bap/2018/BAP-(Brosur-Ahad-Pagi)-2018-...`)
     - Slug versi huruf kecil tanpa tanda kurung (`/bap/2018/bap-brosur-ahad-pagi-2018-...`)
   - Pastikan `app/bap/[year]/page.tsx` dan `MainSidebar.tsx` menggunakan fungsi slug yang konsisten dengan `brosur.slug` / `buildBrosurSlug`.

---

## 4. Daftar File yang Akan Disentuh Saat Implementasi

| File | Tujuan Perubahan |
|---|---|
| `app/admin/data-brosur/kategori/tahun/page.tsx` | Route baru untuk halaman Kategori/Tahun |
| `app/admin/data-brosur/tahun/page.tsx` | Redirect kompatibilitas ke `/admin/data-brosur/kategori/tahun` |
| `app/admin/components/AdminSidebar.tsx` | Update href & active state menu ke `/admin/data-brosur/kategori/tahun` |
| `app/admin/data-brosur/AdminDataBrosurView.tsx` | Ubah grid kartu tahun menjadi tampilan List/Tabel & update route tab |
| `utils/slug.ts` *(baru)* | Helper terpusat `slugifyText` & `buildBrosurSlug` |
| `app/admin/data-brosur/new/page.tsx` | Gunakan `buildBrosurSlug` untuk auto-slug bersih |
| `app/dashboard/data/create/page.tsx` | Gunakan `buildBrosurSlug` untuk auto-slug bersih |
| `app/admin/data-brosur/edit/[id]/page.tsx` | Tambah tombol generate ulang slug & sanitasi slug saat edit |
| `utils/brosurLookup.ts` | Pastikan lookup mendukung format slug baru & lama secara mulus |

---

## 5. Dukungan Kategori/Tahun Berupa Teks Bebas (Contoh: Judul Kategori)

Jika kolom/input **Tahun** ingin dibuka agar bisa diisi **teks bebas** (tidak hanya angka 4 digit `1950–2100`, tetapi juga judul kategori seperti `"Kajian Ramadhan"`, `"Khusus Pemuda"`, `"Tematik Zakat"`, atau `"2026"`), berikut analisis dampak dan solusi teknisnya:

### A. Kondisi Tipe Data Saat Ini
- Di database Supabase, kolom `brosur.tahun` saat ini bertipe **integer** (contoh data: `2026`, `1995`). Jika langsung diisi teks seperti `"Kajian Ramadhan"`, Supabase akan menolak dengan error *invalid input syntax for type integer*.
- Di `AdminDataBrosurView.tsx` (`handleSaveYear`), input divalidasi ketat `parseInt(...)` antara `1950–2100`.
- Di `app/bap/[year]/page.tsx` (baris 24), query memakai `.eq('tahun', parseInt(year))`.
- Di `utils/brosurLookup.ts` (baris 18), filter tahun hanya aktif jika `yearParam` lolos regex `/^\d{4}$/`.

### B. Dua Opsi Arsitektur Penyimpanan
1. **Opsi 1 — Ubah `brosur.tahun` menjadi `TEXT` (1 Kolom Fleksibel Angka & Teks):**
   - **Migrasi DB:**
     ```sql
     ALTER TABLE brosur ALTER COLUMN tahun TYPE text USING tahun::text;
     ```
     *(Opsional tambah kolom `tahun_slug` atau generate slug dari nilai `tahun` saat runtime/simpan).*
   - **Kelebihan:** Semua brosur cukup memakai 1 field `Kategori / Tahun` (bisa diisi `"2026"` maupun `"Kajian Ramadhan"`).
   - **Catatan:** Perlu memastikan filter/sorting di halaman lain (seperti `/bap`, `/dashboard/hadist/generate`, dan API/query Flutter) menangani `tahun` sebagai `string` (bukan `int.parse` paksa).
2. **Opsi 2 — Tetap Pisahkan `tahun` (Integer) + `kategori_slug` / `folders` (Tanpa Mengubah Tipe Integer `tahun`):**
   - Jika kategori teks ingin tetap kompatibel 100% dengan aplikasi Flutter yang sudah mengasumsikan `brosur.tahun` adalah `int`, maka kategori teks disimpan di `folders` / kolom teks terpisah, sedangkan `tahun` tetap angka opsional.

### C. Solusi Slug Saat Kategori/Tahun Berupa Teks
Jika **Kategori/Tahun** bisa berupa judul teks (misal `"Kajian Ramadhan"`), maka **dua level slug** harus dibersihkan agar URL valid dan rapi:
1. **Slug Kategori/Tahun (`categorySlug`):**
   - `"2026"` → `2026`
   - `"Kajian Ramadhan"` → `kajian-ramadhan`
   - `"Khusus Pemuda MTA"` → `khusus-pemuda-mta`
2. **Slug Judul Brosur (`brosurSlug`):**
   - `"Keutamaan Puasa Syawal"` → `keutamaan-puasa-syawal`
3. **Hasil URL Publik (`/bap/[kategori-atau-tahun]/[slug-brosur]`):**
   - Untuk tahun angka: `/bap/2026/20260104-judul-brosur`
   - Untuk kategori teks: `/bap/kajian-ramadhan/keutamaan-puasa-syawal`

### D. Penyesuaian UI Admin (`/admin/data-brosur/kategori/tahun`)
- **Modal Tambah / Edit Kategori/Tahun:**
  - Hapus batasan `1950–2100`; ganti menjadi input teks bebas (`"2026"` atau `"Kajian Ramadhan"`) dengan preview otomatis **Slug Kategori** di bawahnya (misal: `Slug URL: /bap/kajian-ramadhan`).
- **Tampilan List:**
  - Kolom **Kategori / Tahun**: menampilkan nama (`Tahun 2026` atau `Kajian Ramadhan`) beserta badge slug-nya (`2026` / `kajian-ramadhan`).
  - Kolom **Jumlah Edisi**: `{count} Edisi`.
  - Kolom **Aksi**: `Lihat Brosur`, `+ Brosur`, `Edit Nama/Slug`, dan `Hapus` (jika kosong).
- **Form Tambah/Edit Brosur:**
  - Dropdown/input **Kategori / Tahun** menampilkan daftar angka tahun & kategori teks yang sudah terdaftar, lalu preview tautan publik langsung mengikuti slug kategori + slug brosur:
    `/bap/{slug-kategori}/{slug-brosur}`

