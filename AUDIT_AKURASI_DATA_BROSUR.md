# Audit Akurasi Data Halaman `/admin/data-brosur`

Dokumen ini merangkum hasil pemeriksaan menyeluruh pada `app/admin/data-brosur/AdminDataBrosurView.tsx` untuk memastikan seluruh angka, filter, dan paginasi pada `/admin/data-brosur` **100% akurat**.

---

## 1. Temuan Ketidaksesuaian Data Saat Ini

### 1. `totalBrosurs` Dipakai Ganda (Global vs Hasil Filter) — Kartu `Belum Diparsing` Menjadi Salah
- **Lokasi**: `AdminDataBrosurView.tsx` baris `388`, `523`, `1245`, `1302`.
- **Masalah**:
  - `totalBrosurs` dipakai untuk dua hal sekaligus: angka di kartu ringkasan **Total Brosur** dan `count` hasil filter untuk paginasi tabel.
  - Saat filter aktif (mis. filter `Tahun = 2025` atau `Koleksi`), `totalBrosurs` berubah menjadi jumlah hasil filter (mis. `52`), sementara `parsingStats.parsedBrosurIds.size` tetap angka global (mis. `1.200+`).
  - Akibatnya, perhitungan kartu **Belum Diparsing** (`Math.max(0, totalBrosurs - parsingStats.parsedBrosurIds.size)`) menjadi **`0`**, padahal masih ada brosur yang belum diparsing.

### 2. Filter `Belum Diparsing` (`filterParsing === 'belum'`) Tidak Akurat Saat `parsedBrosurIds > 150`
- **Lokasi**: `AdminDataBrosurView.tsx` baris `443–456` dan `518–523`.
- **Masalah**:
  - Filter SQL `.not('id', 'in', ...)` dibatasi hanya berjalan bila `parsedIds.length <= 150`.
  - Karena jumlah brosur yang sudah diparsing saat ini **jauh di atas 150**, filter SQL dilewati, lalu `data.filter(...)` baru dijalankan di client setelah mengambil 10 baris per halaman.
  - Dampaknya:
    - Halaman tabel bisa tampil kosong atau hanya 1–3 baris meski `itemsPerPage = 10` dan masih ada data di halaman berikutnya.
    - Total halaman dan info `Menampilkan 1–10 dari 1.549 brosur` tidak mencerminkan jumlah brosur yang benar-benar belum diparsing.

### 3. Jumlah `Dalil` pada Fallback Query Tidak Akurat
- **Lokasi**: `AdminDataBrosurView.tsx` baris `508–511`.
- **Masalah**:
  - Ketika fallback query aktif, `hadist_brosur` diisi array dummy 1 elemen (`[{ id: 'parsed' }]`), sehingga jumlah dalil tampil `1 dalil` padahal brosur tersebut mungkin memiliki belasan dalil.
  - Padahal `fetchParsingStats()` sudah membaca seluruh baris `hadist_brosur` dan bisa sekaligus membangun `hadistCountByBrosurId` (`Record<string, number>`).

### 4. Kartu Ringkasan Menampilkan Angka `0` Sebelum `fetchParsingStats()` Selesai
- **Lokasi**: `AdminDataBrosurView.tsx` baris `1245–1305`.
- **Masalah**:
  - Saat `metadataLoading` masih `true`, kartu **Sudah Diparsing** dan **Belum Diparsing** sempat menampilkan `0` / angka penuh sebelum data selesai dimuat.

---

## 2. Rencana Perbaikan

1. **Pisahkan State `globalTotalBrosurs` dan `filteredTotalBrosurs`**:
   - `globalTotalBrosurs`: selalu berisi total seluruh brosur di database (diisi saat `loadMetadata()` dan di-update saat tambah/hapus brosur).
   - `totalBrosurs` (hasil filter): khusus untuk tabel dan paginasi sesuai filter aktif.
   - Kartu ringkasan atas (**Total Brosur**, **Sudah Diparsing**, **Belum Diparsing**) selalu konsisten memakai angka global `globalTotalBrosurs` dan `parsingStats.parsedBrosurIds.size`.

2. **Perbaiki Filter `Belum Diparsing` Agar 100% Akurat & Penuh Per Halaman**:
   - Simpan `allBrosurMeta` (`{ id, tahun, folder_id }[]`) dari `fetchCounts()` (yang sudah mem-paginate seluruh baris `brosur`).
   - Saat `filterParsing === 'belum'`:
     - Ambil daftar ID yang memenuhi `filterTahun`, `filterFolder`, dan `!parsedBrosurIds.has(id)` (ditambah filter `searchTerm` bila ada).
     - Hitung `total` yang akurat dari daftar tersebut, lalu ambil slice ID sesuai halaman (`from..to`, mis. 10–100 ID) dan query `.in('id', pageIds)` dengan urutan yang dipilih (`sortBy`).
   - Hasilnya: setiap halaman selalu terisi penuh (`10/20/50`), `total` akurat, dan paginasi akurat.

3. **Simpan `hadistCountMap` di `fetchParsingStats()`**:
   - Gunakan `hadistCountMap[b.id]` untuk kolom **Dalil** bila `b.hadist_brosur` berasal dari fallback atau ingin memastikan akurasi.

4. **Tampilkan Indikator Loading Ringkas di Kartu Statistik**:
   - Saat `metadataLoading === true`, tampilkan `Memuat...` pada angka kartu **Total Brosur**, **Sudah Diparsing**, dan **Belum Diparsing**.

---

## 3. Checklist Implementasi
- [x] Tambah state `globalTotalBrosurs` dan `hadistCountMap` di `AdminDataBrosurView.tsx`.
- [x] Perbarui perhitungan 3 kartu statistik atas agar memakai `globalTotalBrosurs` & tampilkan status loading saat `metadataLoading`.
- [x] Perbaiki filter `filterParsing === 'belum'` menggunakan query ID berpaginasi (`orderedUnparsedIds` + `pageIds`) tanpa batas 150 ID.
- [x] Gunakan `hadistCountMap` sebagai sumber akurat jumlah dalil di tabel Daftar Brosur.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
