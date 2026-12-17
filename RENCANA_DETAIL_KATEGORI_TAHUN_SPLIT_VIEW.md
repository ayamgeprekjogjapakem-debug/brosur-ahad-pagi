# Rencana Implementasi Detail Page `/admin/data-brosur/kategori/tahun/[tahun]` (Tabular + Pagination + Split-View Kiri/Kanan)

Dokumen ini merangkum desain dan langkah implementasi halaman detail per-tahun untuk `/admin/data-brosur/kategori/tahun`, lengkap dengan **tabel berpaginasi** serta tampilan **perbandingan Kiri (Brosur Asli) dan Kanan (Hasil Parsing)** untuk memudahkan pengecekan manual.

---

## 1. Tujuan & Alur Navigasi

```text
/admin/data-brosur/kategori/tahun
  └── Klik "Tahun 2011" atau tombol "Lihat Detail"
        └── /admin/data-brosur/kategori/tahun/2011
              ├── Header: Judul Tahun, total edisi, total dalil, filter & search
              ├── Bagian Atas: Tabel Daftar Brosur Tahun 2011 + Pagination
              └── Bagian Bawah / Split-View (untuk brosur terpilih):
                    ├── KIRI  : Naskah Brosur Asli (`brosur.konten` / `teks_bersih`)
                    └── KANAN : Hasil Parsing Per-Hadist (`hadist_brosur`)
```

---

## 2. Rincian Komponen & Fitur

### A. Tautan Masuk dari `/admin/data-brosur/kategori/tahun`
- Pada [AdminDataBrosurView.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/AdminDataBrosurView.tsx):
  - Nama kategori/tahun (mis. `Tahun 2011`) dibuat dapat diklik menuju `/admin/data-brosur/kategori/tahun/${encodeURIComponent(year)}`.
  - Tambahkan tombol/ikon **"Detail"** pada kolom **Aksi** yang mengarah ke rute yang sama.

### B. Halaman Detail `/admin/data-brosur/kategori/tahun/[tahun]/page.tsx`
1. **Header Kontekstual & Ringkasan Tahun:**
   - Tombol kembali ke `/admin/data-brosur/kategori/tahun`.
   - Badge statistik tahun tersebut: **Total Brosur**, **Sudah Terparsing**, **Belum Terparsing**, dan **Total Dalil Tertanam**.
   - Search judul brosur + filter status (`Semua`, `Sudah Parsing`, `Belum Parsing`, `Status Mentah`).

2. **Tabel Daftar Brosur + Pagination:**
   - Kolom tabel:
     - `#` (nomor urut baris)
     - `Judul Brosur` & `slug`
     - `Status Parsing` (`Ter-ekstrak` / `Belum Parsing`)
     - `Jumlah Dalil` (termasuk indikator jika ada dalil berstatus `mentah`)
     - `Waktu` (`Upload` / `Diedit`)
     - `Aksi` (tombol **Pilih / Bandingkan** untuk memuat brosur ke panel Split-View, plus link **Edit** & **Buka Publik**)
   - **Pagination:** Pilihan limit (`10` / `20` / `50` baris per halaman), tombol `Prev` / `Next`, dan informasi rentang baris (`Menampilkan 1–10 dari 46 brosur`).
   - Query daftar brosur menggunakan **SQL pagination** (`.eq('tahun', tahun).range(from, to)`) agar pemuatan halaman tetap cepat.

3. **Panel Split-View: Kiri Brosur Asli & Kanan Hasil Parsing:**
   - Secara default, brosur pertama pada halaman tabel otomatis dipilih (dan user bisa klik baris mana saja untuk mengganti brosur yang dibandingkan).
   - **Panel Kiri — Brosur Asli:**
     - Mengambil `konten` (HTML asli) dan `teks_bersih` dari tabel `brosur` khusus untuk 1 brosur terpilih.
     - Menyediakan tombol switch mode baca (**Render Asli HTML** vs **Teks Bersih**), serta tautan ke halaman publik `/bap/[tahun]/[slug]` dan editor `/admin/data-brosur/edit/[id]`.
     - Area scroll independen (`max-h-[680px] overflow-y-auto`) agar mudah dibandingkan sejajar dengan panel kanan.
   - **Panel Kanan — Hasil Parsing (`hadist_brosur`):**
     - Menampilkan daftar seluruh ayat/hadits hasil ekstraksi untuk brosur terpilih, berurutan sesuai indeksnya.
     - Setiap kartu dalil menampilkan:
       - Nomor urut dalil + badge `Al-Qur'an` / `Hadits` + `rawi_kitab` + badge status (`terverifikasi` hijau / `mentah` kuning).
       - Informasi takhrij (`Surah & Ayat` atau `Juz / Hal / No. Hadist`), `rawi_teratas`, dan `perawi_sumber`.
       - Teks Arab (`dir="rtl"`) dan terjemahan bahasa Indonesia.
       - Catatan (mis. `[Parsed Antigravity AI - Perlu Cek Manual]`).
     - Dilengkapi tombol cepat **"Tandai Terverifikasi"** (update `status_hadist` → `'terverifikasi'`) jika admin sudah selesai mengecek kecocokan kiri & kanan.

---

## 3. Keuntungan Arsitektur Ini
- **Ringan & Cepat:** Tabel tahunan memakai SQL `range()`, sedangkan `konten` HTML dan `hadist_brosur` hanya di-fetch untuk **1 brosur aktif** di panel Split-View.
- **Memudahkan Cek Manual:** Admin bisa langsung membandingkan naskah asli (kiri) dengan hasil parsing per-hadist/ayat (kanan) dalam satu layar dan langsung memverifikasi status `mentah` → `terverifikasi`.
