# Rencana Penyelarasan Desain Tabular Data Brosur Mengikuti Gaya `/dashboard/hadist/generate`

Dokumen ini merancang penyesuaian desain tabular pada:
- `/admin/data-brosur`
- `/admin/data-brosur/koleksi`
- `/admin/data-brosur/kategori/tahun`

agar memiliki bahasa visual yang sama persis dengan tabel pada `/dashboard/hadist/generate?tahun=2026`.

---

## 1. Karakteristik Desain Tabular `/dashboard/hadist/generate`

Berdasarkan implementasi di `app/dashboard/hadist/generate/page.tsx`:
1. **Palet & Kontainer Utama (`slate` + `emerald`)**:
   - Latar halaman: `bg-slate-50/70 font-jakarta text-slate-800`
   - Card pembungkus tabel: `bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden`
2. **Header Tabel (`<thead>`)**:
   - `bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider`
   - Selalu memiliki kolom nomor urut **`#`** (`w-12 text-center`).
3. **Baris Tabel (`<tbody>`)**:
   - `divide-y divide-slate-100 text-xs`
   - Hover baris: `hover:bg-slate-50/80 transition-colors`
   - Nomor urut: `font-mono text-[11px] text-slate-400 text-center`
   - Kolom judul: `font-bold text-slate-900 hover:text-emerald-700`
   - Pill koleksi/kategori: `px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium` (atau badge emerald/blue untuk status aktif)
   - Badge jumlah dalil/hadits: `px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px]`
   - Tombol aksi seragam: `px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-emerald-700`
4. **Loader Menyatu di Dalam `<tbody>` (Anti-Layout Shift)**:
   - Saat memuat data, **header `<thead>` tetap tampil**, dan `<tbody>` menampilkan satu baris penuh (`colSpan`) dengan `<Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />` dan teks deskriptif (`Memuat daftar brosur...`, `Memuat koleksi tematik...`, `Memuat kategori & tahun...`) tanpa data dummy.
5. **Footer Paginasi Menyatu di Bawah Tabel**:
   - Berada di dalam card tabel yang sama (bukan terpisah):
   - `p-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500`
   - Kiri: `Menampilkan X–Y dari Z item` + selector jumlah per halaman.
   - Kanan: tombol `Prev`, badge `currentPage / totalPages`, dan tombol `Next`.

---

## 2. Penerapan ke Tiga Halaman `/admin/data-brosur`

### A. `/admin/data-brosur` (Daftar Brosur)
- **Kolom `<thead>`**:
  1. `#` (Nomor urut berdasarkan halaman)
  2. `Tahun` (`w-24 font-bold text-slate-700`)
  3. `Judul Brosur` (Judul bold `text-slate-900` + slug ringkas di bawahnya + quick-link edit)
  4. `Koleksi` (Pill koleksi + tombol cepat ubah koleksi)
  5. `Dalil` (Badge jumlah hadits gaya `bg-blue-50 text-blue-700 border-blue-200` atau status `0`)
  6. `Status` (`Sudah Diparsing` / `Belum Diparsing`)
  7. `Aksi` (`Lihat`, `Edit`, `Parsing`, `Hapus` dengan tombol `border-slate-200`)
- **Footer Paginasi**: Dipindahkan ke dalam card tabel dengan gaya `bg-slate-50/70 border-t border-slate-100`.

### B. `/admin/data-brosur/koleksi` (Koleksi Tematik)
- **Kolom `<thead>`**:
  1. `#` (Nomor urut)
  2. `Nama Koleksi` (Ikon + nama bold `text-slate-900` + slug `/koleksi/...` + deskripsi)
  3. `Status` (Pill toggle `Aktif` / `Nonaktif`)
  4. `Urutan Publik` (Dropdown urutan `Default`, `A → Z`, `Z → A`)
  5. `Brosur` (Badge `N brosur` gaya `bg-blue-50 text-blue-700 border-blue-200`)
  6. `Aksi` (`+ Brosur`, `Edit`, `Hapus`)
- **Loader & Footer**: `<tbody>` loader saat `metadataLoading`, dan footer paginasi menyatu di bawah tabel.

### C. `/admin/data-brosur/kategori/tahun` (Kategori / Tahun)
- **Kolom `<thead>`**:
  1. `#` (Nomor urut)
  2. `Kategori / Tahun`
  3. `Slug URL Publik`
  4. `Jumlah Edisi` (Badge `N edisi` gaya `bg-blue-50 text-blue-700 border-blue-200`)
  5. `Aksi` (`Lihat Brosur`, `+ Brosur`, `Hapus`)
- **Loader & Footer**: `<tbody>` loader saat `metadataLoading`, dan footer paginasi menyatu di bawah tabel.

---

## 3. Checklist Implementasi
- [x] Selaraskan kontainer, palet `slate`, `<thead>` (dengan kolom `#`), dan `<tbody>` di **Daftar Brosur** (`/admin/data-brosur`).
- [x] Selaraskan kontainer, palet `slate`, `<thead>` (dengan kolom `#`), dan `<tbody>` di **Koleksi Tematik** (`/admin/data-brosur/koleksi`).
- [x] Selaraskan kontainer, palet `slate`, `<thead>` (dengan kolom `#`), dan `<tbody>` di **Kategori / Tahun** (`/admin/data-brosur/kategori/tahun`).
- [x] Pindahkan **Loader** ke dalam `<tbody>` (`colSpan`) agar header tabel tetap stabil saat loading.
- [x] Satukan **Footer Paginasi** ke dalam card tabel (`border-t border-slate-100 bg-slate-50/70`) di ketiga halaman.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
