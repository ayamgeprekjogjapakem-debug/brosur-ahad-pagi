# Rencana Integrasi AI Generator Penuh untuk Admin (`/admin/data-brosur/kategori/tahun`)

Target: Memastikan fitur **AI Generator Ekstraksi Dalil** yang diakses dari `http://localhost:3000/admin/data-brosur/kategori/tahun` **100% sama dengan Super Admin** (`/dashboard/hadist/generate`), memiliki **progress bar** jumlah brosur, dan **menyimpan ke database per brosur secara langsung** bila proses belum selesai atau dihentikan.

---

## 1. Kondisi & Masalah Saat Ini
1. **Akses Terblokir Redirect Role**:
   - Tombol `Sparkles` dan badge `Dalil Tertanam` di `/admin/data-brosur/kategori/tahun` (`AdminDataBrosurView.tsx`) saat ini mengarah ke `/dashboard/hadist/generate?tahun=...`.
   - Karena `app/dashboard/layout.tsx` (baris 38–41) otomatis me-redirect `role === 'admin'` kembali ke `/admin`, pengguna **Admin** tidak bisa membuka AI Generator tersebut.
2. **Fitur di Generator Super Admin (`app/dashboard/hadist/generate/page.tsx`) Sudah Lengkap**:
   - **Progress Bar Visual**: Menampilkan `current / total (persen%)`, progress bar bergerak, `Waktu Berjalan`, `Perkiraan Awal`, `Sisa (ETA)`, dan tombol **Hentikan**.
   - **Auto-Simpan Per Brosur (`autoSaveToDb = true`)**: Setiap 1 brosur selesai diekstrak oleh DeepSeek AI / Regex Lokal, API `/api/hadist/generate-ai` langsung menyimpan hasilnya ke tabel `hadist_brosur` di Supabase (`auto_save: true, replace_existing: true`).
   - **Aman Jika Terhenti / Token Habis**: Jika kuota AI habis (`isQuotaError`) atau tombol **Hentikan** diklik di tengah batch, semua brosur yang sudah berhasil diekstrak **tetap tersimpan di database**.

---

## 2. Rancangan Perubahan (Zero Duplication)

1. **Tambahkan Rute `/admin/data-brosur/generate` (Tanpa Menu Sidebar Baru)**:
   - Buat wrapper tipis di `app/admin/data-brosur/generate/page.tsx`:
     ```ts
     export { default } from '@/app/dashboard/hadist/generate/page';
     ```
   - Buat wrapper tipis detail brosur di `app/admin/data-brosur/generate/[id]/page.tsx`:
     ```ts
     export { default } from '@/app/dashboard/hadist/generate/[id]/page';
     ```
2. **Dukung Base Path Dinamis di `app/dashboard/hadist/generate/page.tsx`**:
   - Gunakan `usePathname()` untuk mendeteksi apakah halaman dibuka lewat `/admin/data-brosur/generate` atau `/dashboard/hadist/generate`, agar tautan detail brosur (`/admin/data-brosur/generate/[id]`) tidak membuang Admin keluar ke `/dashboard/...`.
3. **Arahkan Tombol di `/admin/data-brosur/kategori/tahun` ke `/admin/data-brosur/generate?tahun=...`**:
   - Perbarui tautan pada kolom **Dalil Tertanam** dan tombol **Aksi (`Sparkles`)** di `AdminDataBrosurView.tsx` agar langsung membuka `/admin/data-brosur/generate?tahun=...`.
4. **Perbarui `AdminHeader.tsx`**:
   - Tampilkan judul **"Generator Ekstraksi Dalil"** saat membuka `/admin/data-brosur/generate`.

---

## 3. Checklist Implementasi
- [x] Buat `app/admin/data-brosur/generate/page.tsx` dan `app/admin/data-brosur/generate/[id]/page.tsx`.
- [x] Sesuaikan `baseGeneratePath` via `usePathname()` di `app/dashboard/hadist/generate/page.tsx` (untuk link detail & navigasi).
- [x] Arahkan link pada `/admin/data-brosur/kategori/tahun` di `AdminDataBrosurView.tsx` ke `/admin/data-brosur/generate?tahun=...`.
- [x] Tambahkan judul rute di `AdminHeader.tsx`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
