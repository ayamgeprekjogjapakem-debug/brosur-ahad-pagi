# Rencana Popup & PiP (Floating Mini Progress) AI Generator di `/admin/data-brosur/kategori/tahun`

Target halaman: `http://localhost:3000/admin/data-brosur/kategori/tahun`  
Komponen baru (modular): `app/admin/data-brosur/components/CategoryGeneratePipModal.tsx`

---

## 1. Tujuan Fitur
Agar Admin bisa langsung menjalankan **AI Generator Ekstraksi Dalil** untuk satu kategori/tahun **tanpa meninggalkan halaman `/admin/data-brosur/kategori/tahun`**, dilengkapi:
1. **Popup Modal** dengan konfigurasi (Engine, Status, Auto-Simpan DB) & **Progress Bar** real-time.
2. **Mode PiP (Picture-in-Picture / Floating Mini Widget)** di pojok kanan bawah sehingga proses ekstraksi tetap berjalan sementara Admin terus melihat atau mengelola tabel di halaman yang sama.
3. **Auto-Simpan Per Brosur ke Supabase**: Setiap 1 brosur selesai diekstrak langsung disimpan ke database, sehingga bila proses dihentikan atau kuota AI habis di tengah jalan, seluruh hasil yang sudah terekstrak **tetap tersimpan**.

---

## 2. Rancangan UI & Alur Kerja

### A. Pemicu dari Tabel `/admin/data-brosur/kategori/tahun`
- Tombol ikon **`Sparkles`** pada baris kategori/tahun membuka **Popup Modal AI Generator** untuk kategori/tahun tersebut (sementara link **Lihat / Buka Halaman Penuh** tetap tersedia di dalam popup menuju `/admin/data-brosur/generate?tahun=...`).

### B. Popup Modal AI Generator
1. **Header**:
   - Judul: `Ekstraksi AI Dalil — Tahun/Kategori <X>`
   - Tombol **Minimize ke PiP** (`Minimize2`) dan **Tutup** (`X` — jika proses sedang berjalan, menutup/minimize akan otomatis mengecilkan ke PiP agar proses tidak hilang).
2. **Pengaturan Ringkas (Sebelum Mulai)**:
   - Pilihan Engine: **DeepSeek AI** vs **Regex Lokal**
   - Status Hasil: **Terverifikasi** / **Mentah**
   - Target: **Hanya yang belum diparsing (`N` brosur)** atau **Semua brosur (`M` brosur)**
   - Info jaminan: *"Auto-Simpan DB aktif per brosur — bila terhenti atau kuota habis, hasil yang sudah diparsing tetap tersimpan."*
3. **Area Progress Bar (Saat Berjalan / Selesai)**:
   - Bar persentase (`0% – 100%`) dengan warna emerald/amber
   - Counter: **`current / total brosur`** • **`savedDalils dalil tersimpan`** • **`failedCount gagal`**
   - Nama brosur yang sedang diproses + estimasi sisa waktu (`ETA`)
   - Tombol **Hentikan** (membatalkan antrean berikutnya secara aman tanpa menghapus hasil yang sudah tersimpan)

### C. Mode PiP (Floating Mini Progress Widget)
- Posisi: `fixed bottom-5 right-5 z-50 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl p-3.5`
- Isi PiP:
  - Header mini: ikon `Sparkles` berputar + judul `Ekstraksi <Kategori>` + persentase **`XX%`**
  - Progress bar mini (`h-1.5 rounded-full`)
  - Sub-info: `current / total brosur • savedDalils dalil tersimpan`
  - Tombol aksi cepat: **Buka Popup (`Maximize2`)**, **Hentikan (`Square`)**, atau **Tutup (`X`)** setelah selesai.
- **Auto-Refresh Tabel**: Begitu proses batch selesai/dihentikan, callback `onCompleted()` memanggil `fetchCounts()` & `fetchParsingStats()` sehingga kolom **Dalil Tertanam** dan **Progress Parsing (%)** di tabel `/admin/data-brosur/kategori/tahun` langsung ikut ter-update.

---

## 3. Checklist Implementasi
- [x] Buat komponen modular `app/admin/data-brosur/components/CategoryGeneratePipModal.tsx` (Popup Modal + Floating PiP + worker `/api/hadist/generate-ai` dengan auto-save per brosur).
- [x] Sambungkan tombol `Sparkles` pada tabel `/admin/data-brosur/kategori/tahun` di `AdminDataBrosurView.tsx` untuk membuka Popup / PiP tersebut.
- [x] Pastikan `onCompleted` me-refresh `fetchCounts()` & `fetchParsingStats()` di `AdminDataBrosurView.tsx`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
