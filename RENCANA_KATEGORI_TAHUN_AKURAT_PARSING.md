# Rencana Perbaikan Akurasi Data, Persentase & Estimasi Parsing Kategori/Tahun

Target halaman: `http://localhost:3000/admin/data-brosur/kategori/tahun`  
Komponen utama: `app/admin/data-brosur/AdminDataBrosurView.tsx`

---

## 1. Penyebab Data Jumlah Tidak Akurat Saat Ini

Pada `fetchCounts()` (`AdminDataBrosurView.tsx` baris 286–307):
```ts
const { data } = await supabase.from('brosur').select('folder_id, tahun');
```
- Supabase PostgREST membatasi hasil `.select()` maksimal **1.000 baris** apabila tidak menggunakan pagination `.range(from, from + step - 1)`.
- Karena total brosur saat ini **> 1.549 edisi**, sekitar **549+ brosur tidak ikut terhitung** dalam `yearCounts` maupun `folderCounts`.
- Selain itu, `fetchCounts()` belum mengambil kolom `id`, sehingga belum bisa menghitung **jumlah sudah diparsing vs belum diparsing per kategori/tahun** secara akurat.

---

## 2. Rancangan Perbaikan

### A. Pastikan Data 100% Akurat (`fetchCounts` dengan Pagination `.range()`)
1. Ubah `fetchCounts()` agar melakukan loop `.range(from, from + 999)` sampai seluruh baris tabel `brosur` (`id, folder_id, tahun`) selesai diambil — sama seperti `fetchYears()` dan `fetchParsingStats()`.
2. Pastikan urutan eksekusi di `loadMetadata()` menghitung:
   - `folderCounts` (total brosur per koleksi)
   - `yearCounts` (total brosur per kategori/tahun)
   - `yearBrosurIdsMap` (`Record<string, string[]>`) agar setiap kategori/tahun bisa dicocokkan langsung dengan `parsingStats.parsedBrosurIds`.
3. Tambahkan ringkasan total di bar atas / sub-header tabel agar terlihat total keseluruhan edisi yang terhitung sama dengan `totalBrosurs`.

---

### B. Persentase Sudah Diparsing vs Belum Diparsing Per Kategori
Untuk setiap baris `year` (Kategori / Tahun):
- `total = yearCounts[year] || 0`
- `parsed = jumlah id di yearBrosurIdsMap[year] yang ada di parsingStats.parsedBrosurIds`
- `unparsed = Math.max(0, total - parsed)`
- `pct = total > 0 ? Math.round((parsed / total) * 100) : 0`

**Tampilan Kolom Baru (`Status Parsing`)**:
- Menampilkan **persentase & rincian angka**:
  - Contoh: **`78%`** (progress bar mini emerald)
  - Sub-label jelas: **`39 sudah • 11 belum`** (atau **`100% Selesai`** jika `unparsed === 0`, dan **`0% • N belum`** jika belum ada yang diparsing).

---

### C. Estimasi Jika Diparsing Per Kategori
Menambahkan kolom **`Estimasi Parsing`** yang dihitung otomatis dari `unparsed` (jumlah brosur yang belum diparsing pada kategori/tahun tersebut):
- Jika `total === 0`: `—` (Kosong)
- Jika `unparsed === 0`: badge hijau **`Sudah Lengkap`**
- Jika `unparsed > 0`:
  - **Estimasi Waktu DeepSeek AI** (~3 detik/brosur):
    - `< 60 detik` → mis. **`~33 dtk`**
    - `>= 60 detik` → mis. **`~2 mnt`** (atau `~1 jam 5 mnt` jika sangat banyak)
  - Disertai sub-info jumlah antrean: **`N brosur tersisa`** (dan catatan tooltip bahwa mode Regex Lokal instan `< 1 dtk/brosur`).

---

### D. Kolom Aksi Lebih Simpel & Bersih
Mengganti tombol teks panjang yang menumpuk menjadi bar ikon/aksi ringkas (`inline-flex items-center justify-end gap-1`):
1. **Lihat Brosur** (ikon `Eye` / `ArrowUpRight` → filter `/admin/data-brosur?tahun=...`)
2. **Parsing Kategori Ini** (ikon `Sparkles` → langsung menuju `/dashboard/hadist/generate?tahun=...` jika `unparsed > 0`, dengan tooltip *"Parsing N brosur tersisa di kategori ini"*)
3. **Tambah Brosur** (ikon `Plus` → `/admin/data-brosur/new?tahun=...`)
4. **Hapus** (ikon `Trash2` → muncul hanya jika `total === 0`)

---

## 3. Struktur Kolom Tabel Kategori / Tahun Setelah Pembaruan
1. **`#`** (Nomor urut)
2. **`Kategori / Tahun`** (Nama kategori/tahun + jenis `Edisi Tahunan` / `Kategori Teks` + slug `/bap/...` ringkas)
3. **`Total`** (Jumlah edisi akurat hasil full pagination)
4. **`Progress Parsing`** (Persentase `%`, progress bar mini, `X sudah • Y belum`)
5. **`Estimasi Parsing`** (Estimasi waktu DeepSeek AI untuk `Y belum`, atau `Sudah Lengkap`)
6. **`Aksi`** (Tombol ikon ringkas: Lihat, Parsing, Tambah, Hapus)

---

## 4. Checklist Implementasi
- [x] Perbaiki `fetchCounts()` di `AdminDataBrosurView.tsx` menggunakan pagination `.range()` agar seluruh `1.549+` brosur terhitung akurat dan membangun `yearBrosurIdsMap`.
- [x] Hitung `parsed`, `unparsed`, `pct`, dan estimasi waktu parsing per kategori/tahun.
- [x] Tambahkan kolom **Progress Parsing (`%` sudah vs belum)** dan **Estimasi Parsing** pada tabel Kategori / Tahun.
- [x] Sederhanakan kolom **Aksi** menjadi tombol ikon ringkas + tombol cepat ke `/dashboard/hadist/generate?tahun=...`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
