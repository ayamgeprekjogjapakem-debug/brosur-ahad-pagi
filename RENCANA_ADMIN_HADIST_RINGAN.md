# Rencana Menyamakan `/admin/hadist` dengan `/dashboard/hadist` & Optimasi Load Ringan

Dokumen ini merancang perubahan untuk mengubah halaman `http://localhost:3000/admin/hadist` agar identik dengan `http://localhost:3000/dashboard/hadist`, sekaligus membuat proses muat (*initial load*) menjadi jauh lebih ringan.

---

## 1. Kondisi Saat Ini
1. **`app/admin/hadist/page.tsx` (1.894 baris)**:
   - Masih memakai implementasi lama yang terpisah dari `/dashboard/hadist/page.tsx` (598 baris).
   - Ukuran kode lebih dari 3x lipat lebih besar dan berbeda tampilannya dengan `/dashboard/hadist`.
2. **`app/dashboard/hadist/page.tsx` (598 baris)**:
   - Sudah menggunakan server-side pagination (`limit=15&offset=...`) dan ringkasan `summary_only=dashboard`.
   - Namun masih ada beban *initial load* yang bisa diringankan:
     - **Import statis `recharts`** (`BarChart`, `PieChart`, dll.) di top-level ikut terunduh dan ter-compile dalam bundle utama halaman sebelum daftar hadits tampil.
     - **`createClient()`** dipanggil langsung di body komponen (baris 34) tanpa `useMemo`, sehingga dibuat ulang tiap render.
     - **`dashSummary`** selalu di-fetch ulang setiap kali pindah halaman lalu kembali ke `/admin/hadist` atau `/dashboard/hadist`.

---

## 2. Rancangan Perubahan

### A. Samakan `/admin/hadist` dengan `/dashboard/hadist`
- Ubah `app/admin/hadist/page.tsx` menjadi wrapper tipis:
  ```ts
  export { default } from '@/app/dashboard/hadist/page';
  ```
- Seluruh sub-rute `/admin/hadist/generate`, `/admin/hadist/kitab`, `/admin/hadist/kelompok`, `/admin/hadist/sahabat` juga sudah menggunakan pola wrapper yang sama, sehingga seluruh modul Hadist di Admin dan Dashboard **100% seragam dan bebas duplikasi**.

### B. Optimasi Load Lebih Ringan (`app/dashboard/hadist/page.tsx`)
1. **Lazy-Load Grafik (`recharts`) dengan `next/dynamic`**:
   - Ekstrak bagian `BarChart` & `PieChart` ke komponen terpisah `app/dashboard/hadist/components/HadistDashboardCharts.tsx`.
   - Muat komponen tersebut menggunakan `dynamic(() => import('./components/HadistDashboardCharts'), { ssr: false, loading: ... })` sehingga bundle `recharts` tidak menghambat render awal tabel/daftar hadits.
2. **Cache Ringkasan `dashSummary` di `sessionStorage` (TTL 60 detik)**:
   - Saat halaman dibuka kembali, statistik ringkasan langsung tampil instan dari cache `sessionStorage` sambil tetap bisa di-refresh manual (`fresh=1`) atau saat TTL habis.
3. **Memoize Supabase Client**:
   - Ubah `const supabase = createClient();` menjadi `const supabase = useMemo(() => createClient(), []);`.
4. **Opsional Toggle / Deferred Charts**:
   - Daftar item hadits (`fetchHadistItems`) langsung menjadi prioritas render utama dengan `itemsPerPage = 15`.

---

## 3. Checklist Implementasi
- [x] Ekstrak grafik `recharts` dari `app/dashboard/hadist/page.tsx` ke `app/dashboard/hadist/components/HadistDashboardCharts.tsx`.
- [x] Load `HadistDashboardCharts` via `next/dynamic(..., { ssr: false })` di `app/dashboard/hadist/page.tsx`.
- [x] Memoize `createClient()` dan tambahkan cache `sessionStorage` (TTL 60 detik) untuk `dashSummary`.
- [x] Ubah `app/admin/hadist/page.tsx` menjadi wrapper `export { default } from '@/app/dashboard/hadist/page'`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
