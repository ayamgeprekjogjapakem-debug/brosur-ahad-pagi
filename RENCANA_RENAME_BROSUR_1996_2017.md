# Rencana Pembaruan Judul Brosur di Database (`1996–2017`)

Sumber referensi: [daftar_kajian_dan_analisis_kelengkapan_1996_2017.md](file:///Users/rifqiwariyanto/Downloads/daftar_kajian_dan_analisis_kelengkapan_1996_2017.md)  
Target tabel: `brosur` (tampil di `/admin/data-brosur`)

---

## 1. Analisis Kecocokan Data
1. **Format di File Referensi**:
   - Baris daftar berbentuk `` - `YYYYMMDD` <Judul Kajian> `` (sebagian disertai catatan editorial `*(...)*`, mis. `*(tertulis "Z akat fitrah")*` atau `*(Catatan: jatuh pada hari Sabtu)*`).
   - Tahun yang tercakup di file referensi: **1996–1999**, **2009–2010**, **2013–2014**, dan **2017**.
   - Tahun yang **belum ada** di file referensi (sehingga tidak akan diubah): **1995**, **2000–2008**, **2011–2012**, **2015–2016** (seperti `20161218a 2007` pada tangkapan layar), dan **2018+**.
2. **Format di Database (`brosur`)**:
   - Kolom `judul` dan `slug` di database mengandung kode tanggal 8 digit `YYYYMMDD` (mis. `20170101a-2007`, `BAP-(Brosur-Ahad-Pagi)-2017-20170101a-2007...`).
   - Dengan mengekstrak pola tanggal `/(19\d{2}|20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/` dari `judul` atau `slug`, setiap baris brosur pada tahun-tahun di atas dapat dicocokkan **1:1** dengan judul resmi pada file `.md`.

---

## 2. Aturan Pembaruan yang Aman
1. **Format Judul Baru**:
   - **`YYYYMMDD <Judul Bersih>`** (contoh: `19960114 Shalat ke-2`, `20170101 Muhaasabah`), dengan menghapus catatan kurung `*(...)*` dari file `.md`.
   - *(Opsional: bila ingin tanpa kode tanggal di depan judul, format bisa diatur ke `<Judul Bersih>` saja; default yang disarankan adalah `YYYYMMDD <Judul Bersih>` agar urutan kronologis dan pencarian kode tanggal di `/admin/data-brosur` maupun Flutter tetap konsisten seperti `20180114 Ikhlash`.)*
2. **Jangan Ubah `slug`**:
   - Kolom **`slug` tetap dipertahankan** agar seluruh tautan publik `/bap/...`, indeks mesin pencari, dan data relasi di Web/Flutter tidak rusak (`404`).
3. **Penanganan Duplikat Tanggal (`a` / `b`)**:
   - Jika terdapat lebih dari satu brosur pada tanggal `YYYYMMDD` yang sama, skrip akan melaporkan daftar duplikat tersebut di laporan *dry-run* terlebih dahulu sebelum dieksekusi.
4. **Dry-Run Sebelum Eksekusi**:
   - Tahap 1: Jalankan mode **Dry-Run** (tanpa menulis ke database) untuk mencetak:
     - Total entri di `.md`
     - Jumlah baris `brosur` yang cocok & contoh perubahan (`judul lama` → `judul baru`)
     - Jumlah baris tahun 1996–2017 yang tidak ketemu pasangannya (jika ada)
   - Tahap 2: Setelah disetujui, jalankan **Update Batch** ke tabel `brosur` di Supabase dan simpan rekap hasilnya.

---

## 3. Penyimpanan di Supabase & Kebijakan `slug`

### A. Apakah Tersimpan Permanen di Supabase?
- **Ya.** Skrip akan langsung memperbarui tabel **`brosur`** di database **Supabase** (`supabase.from('brosur').update({ judul }).eq('id', row.id)`).
- Perubahan ini bersifat permanen di cloud Supabase dan langsung terbaca di:
  - Web: `/admin/data-brosur`, `/dashboard/hadist/generate`, halaman publik `/bap/...`, dan pencarian.
  - Flutter (`pustaka`): terbaca otomatis saat online / saat pengguna melakukan *pull-to-refresh* atau sinkronisasi database offline.

### B. Bagaimana dengan Kolom `slug`?
Ada dua pilihan penanganan `slug`:
1. **Opsi 1 (Direkomendasikan / Default) — `slug` Tidak Diubah**:
   - Hanya `judul` yang diperbarui (mis. `20170101 Muhaasabah`), sedangkan `slug` lama di Supabase **tetap dipertahankan**.
   - **Alasan**:
     - Tautan publik yang sudah tersebar (`/bap/2017/...`), bookmark pengguna, dan indeks Google **tidak akan error `404`**.
     - Sinkronisasi & cache offline di aplikasi Flutter (`SQLite`) yang sudah tersimpan di HP jamaah tetap cocok tanpa bentrok slug.
2. **Opsi 2 (Opsional) — `slug` Ikut Diubah (Mis. `20170101-muhaasabah`)**:
   - Bisa dilakukan jika memang ingin URL publik ikut rapi, **namun** tautan lama akan menjadi `404` kecuali rute `/bap/[tahun]/[slug]` ditambahkan fallback/redirect berdasarkan kode tanggal `YYYYMMDD`.
   - Karena itu, eksekusi awal disarankan memakai **Opsi 1** (ubah `judul` saja, `slug` tetap aman).

---

## 4. Checklist Eksekusi
- [x] Buat skrip Node (`scripts/rename-brosur-from-md.mjs`) dengan mode `--dry-run` dan `--apply`.
- [x] Jalankan `--dry-run` dan tinjau hasil pencocokan data 1996–2017 (`417` entri MD, `1.549` brosur di DB, `408` perlu diperbarui, `9` sudah sesuai).
- [x] Jalankan `--apply` untuk memperbarui kolom `judul` di tabel `brosur` Supabase (`408 berhasil, 0 gagal`, tanpa mengubah `slug`).
- [x] Verifikasi ulang dengan `--dry-run` (`0` tersisa perlu diperbarui).
