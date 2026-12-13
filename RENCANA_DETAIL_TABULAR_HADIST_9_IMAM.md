# Rencana Implementasi Detail & Tabular Runtut `/admin/hadist-9-imam`

Dokumen ini merangkum analisis kondisi saat ini serta rencana implementasi halaman detail **`/admin/hadist-9-imam/[slug]`** dengan tampilan **tabular runtut mulai dari Juz 1, Halaman 1, dan seterusnya**.

---

## 1. Kondisi Saat Ini & Temuan Database

1. **Routing & Tautan Saat Ini (`app/admin/hadist-9-imam/page.tsx`)**
   - Halaman daftar 9 Imam saat ini memakai slug panjang (`shahih-bukhari`, `shahih-muslim`, `sunan-abu-daud`, `sunan-tirmidzi`, `sunan-nasai`, `sunan-ibnu-majah`, `musnad-ahmad`, `muwatha-malik`, `sunan-darimi`).
   - Tombol **"Buka Kitab"** masih mengarah ke `/hadist/[book.slug]`, yang membaca tabel `hadist_chm` (saat ini masih **`0` baris** di Supabase).
   - Statistik pada kartu memanggil `/api/folders-hadist-stats` (juga membaca `hadist_chm`), sehingga angka selalu jatuh ke estimasi statis.

2. **Data Riil di Tabel `hadist_brosur` (Supabase)**
   - Tabel `hadist_brosur` sudah menyimpan **13.600 baris** hadist untuk 9 Imam dengan `kitab_slug` pendek sesuai `KITAB_CATALOG` (`utils/kitabCatalog.ts`):

   | No | Kitab | `kitab_slug` di DB | Total Baris | Punya `juz_num` | Punya `halaman_num` |
   |---:|---|---|---:|---:|---:|
   | 1 | Shahih Bukhari | `bukhari` | 3.708 | 2.699 | 2.735 |
   | 2 | Shahih Muslim | `muslim` | 4.551 | 3.894 | 3.900 |
   | 3 | Sunan Abu Dawud | `abu-daud` | 1.327 | 970 | 988 |
   | 4 | Sunan At-Tirmidzi | `tirmidzi` | 1.730 | 1.278 | 1.279 |
   | 5 | Sunan An-Nasa'i | `nasai` | 361 | 270 | 271 |
   | 6 | Sunan Ibnu Majah | `ibnu-majah` | 714 | 615 | 621 |
   | 7 | Musnad Ahmad | `ahmad` | 989 | 646 | 649 |
   | 8 | Al-Muwaththa' Imam Malik | `malik` | 152 | 99 | 99 |
   | 9 | Sunan Ad-Darimi | `darimi` | 68 | 61 | 61 |
   | **Total** | **9 Kitab (Kutubut Tis'ah)** | — | **13.600** | **10.532** | **10.603** |

3. **Kesiapan API (`/api/hadist/kitab/[slug]`)**
   - Endpoint `GET /api/hadist/kitab/[slug]` (`app/api/hadist/kitab/[slug]/route.ts`) sudah mendukung:
     - Filter `kitab_slug`, `juz`, `search`, dan `kelompok_id`.
     - Daftar `availableJuz` untuk navigasi per juz.
     - Pengurutan (`sort`) berjenjang: **`juz` ASC → `hal` ASC → `no` ASC** (item tanpa nomor juz/halaman diletakkan di bagian paling akhir).
     - Pagination (`page`, `limit`).

---

## 2. Rencana Perubahan & Implementasi

### A. Penyesuaian Halaman Indeks `/admin/hadist-9-imam` (`app/admin/hadist-9-imam/page.tsx`)
1. **Sinkronisasi Slug dengan Database:**
   - Ubah `slug` masing-masing kitab pada `NINE_BOOKS` agar sama persis dengan `kitab_slug` di `hadist_brosur` & `KITAB_CATALOG`:
     - `bukhari`, `muslim`, `abu-daud`, `tirmidzi`, `nasai`, `ibnu-majah`, `ahmad`, `malik`, `darimi`.
2. **Tautan Klik ke Halaman Detail Admin:**
   - Ubah link kartu / tombol **"Buka Kitab"** dari `/hadist/${book.slug}` menjadi **`/admin/hadist-9-imam/${book.slug}`** (misalnya `/admin/hadist-9-imam/bukhari`).
   - Pertahankan tombol **"Buka Portal Pembaca"** (`/hadist`) di header jika admin ingin membuka tampilan publik.
3. **Statistik Riil per Kitab:**
   - Ambil data jumlah hadist riil per kitab dari `GET /api/hadist/kitab` (atau gabungkan dengan `bookStats`), sehingga kartu menampilkan jumlah data terindeks yang sebenarnya (misal `3.708 hadist` untuk `bukhari`) bukan hanya estimasi statis.

### B. Pembuatan Halaman Detail Tabular `/admin/hadist-9-imam/[slug]/page.tsx`
1. **Resolver Slug Fleksibel:**
   - Mendukung slug pendek (`bukhari`, `muslim`, `abu-daud`, `tirmidzi`, `nasai`, `ibnu-majah`, `ahmad`, `malik`, `darimi`) sekaligus alias slug panjang (`shahih-bukhari` → `bukhari`, `muwatha-malik` → `malik`, dll.) agar tidak terjadi 404 jika link lama diakses.
2. **Header Kitab & Ringkasan:**
   - Breadcrumb / tombol kembali ke `/admin/hadist-9-imam`.
   - Nama Kitab, nama Imam penyusun, deskripsi singkat, serta badge jumlah total hadist di database dan jumlah juz yang tersedia.
3. **Toolbar Filter & Kontrol Urutan:**
   - **Filter Juz:** Dropdown / tombol pilihan cepat (`Semua Juz`, `Juz 1`, `Juz 2`, ...) yang diambil dari `availableJuz` API.
   - **Pencarian:** Input search untuk mencari teks terjemahan, teks Arab, nama perawi/sahabat, judul brosur, maupun nomor juz/halaman/hadist.
   - **Limit per Halaman:** Pilihan `20`, `50`, atau `100` baris per halaman.
4. **Tabel Runtut (Urut Juz 1 → Halaman 1 → No. Hadist):**
   - Data ditampilkan dalam format **tabular bersih** dengan kolom:
     - **No.** (nomor urut baris sesuai pagination)
     - **Juz** (badge `Juz 1`, `Juz 2`, dst.; `-` jika tidak tercantum)
     - **Halaman** (angka `Hal. 1`, `Hal. 2`, dst. secara menaik/ascending)
     - **No. Hadist** (nomor hadist jika tersedia di naskah)
     - **Naskah Hadist (Arab & Terjemahan)** (cuplikan teks Arab + terjemahan dengan tombol lihat detail lengkap via modal)
     - **Perawi / Sumber** (`rawi_teratas` dan `perawi_sumber`)
     - **Brosur Terkait** (judul & tahun brosur asal kutipan)
   - **Modal Detail Baris:** Saat baris atau tombol detail diklik, tampilkan teks Arab lengkap, terjemahan utuh, catatan, referensi takhrij (`Juz / Hal / No`), dan tautan ke brosur asalnya.
5. **Pagination:**
   - Navigasi halaman (`Sebelumnya`, nomor halaman, `Berikutnya`) beserta informasi rentang data (`Menampilkan 1–20 dari 3.708 hadist`).

### C. Penyesuaian Pendukung (Header & API)
1. **Header Admin (`app/admin/components/AdminHeader.tsx`):**
   - Pastikan path `/admin/hadist-9-imam/[slug]` tetap menampilkan judul kontekstual (misalnya `Detail Hadist 9 Imam`).
2. **API (`/api/hadist/kitab/[slug]`):**
   - Verifikasi apakah kolom `juz_num` dan `halaman_num` dari `hadist_brosur` sudah dimanfaatkan agar pengurutan numerik (`Juz 1 Hal 1`, `Juz 1 Hal 2`, ...) konsisten meskipun format teks aslinya bervariasi.

---

## 3. Ringkasan Alur Halaman

```text
/admin/hadist-9-imam
  └── Klik "Buka Kitab" (mis. Shahih Bukhari)
        └── /admin/hadist-9-imam/bukhari
              ├── Fetch: GET /api/hadist/kitab/bukhari?page=1&limit=20
              ├── Default Sort: Juz ASC (1, 2, ...) → Halaman ASC (1, 2, ...) → No. Hadist ASC
              ├── Filter: Pilih Juz (1..N) + Search + Limit per halaman
              └── Tabel Runtut + Modal Detail + Pagination
```
