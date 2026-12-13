# Rencana Pengurutan Default Descending Terbaru di `/koleksi/[slug]`

Target halaman: `http://localhost:3000/koleksi/[slug]`  
File terkait:
- `utils/folderSortHelper.ts`
- `app/koleksi/[slug]/page.tsx`
- `app/koleksi/[slug]/KoleksiDetailClient.tsx`

---

## 1. Kondisi & Masalah Saat Ini
1. **Urutan dalam Tahun yang Sama Masih Ascending (`utils/folderSortHelper.ts` baris 92–95)**:
   - Pada `mode === 'default'`, setelah membandingkan `yearB - yearA`, kode saat ini melakukan `collator.compare(titleA, titleB)` (**Ascending**), sehingga edisi awal tahun (mis. `20250105`) muncul paling atas, bukan edisi **terbaru** (mis. `20251228`).
2. **Nilai `tahun` Non-Numerik (`NaN`) Merusak `sort()`**:
   - Jika ada brosur dengan `tahun` berupa teks kategori (bukan 4 digit angka), `Number(a.tahun || 0)` menghasilkan `NaN`, yang membuat hasil komparasi `yearB - yearA` menjadi `NaN`.
3. **Query di `app/koleksi/[slug]/page.tsx` (baris 134–139) Belum Memakai Pagination `.range()`**:
   - Koleksi besar (seperti *Brosur Ahad Pagi 1994–2025* yang berisi >1.000 brosur) akan terpotong di **1.000 baris** pertama oleh Supabase PostgREST.

---

## 2. Rancangan Perbaikan

1. **Perbarui `sortBrosursByFolderMode()` di `utils/folderSortHelper.ts`**:
   - Pada `mode === 'default'`:
     - **Prioritas 1 — Tahun Terbaru di Atas (Descending)**: ekstrak angka tahun secara aman (`parseYearNum`: `NaN` dianggap `0` agar tidak merusak `sort()`). Urutkan `yearB - yearA` sehingga tahun paling baru (`2026`, `2025`, `2024`, ...) selalu berada di paling atas.
     - **Prioritas 2 — Edisi Terbaru di Atas dalam Tahun yang Sama (Descending)**: gunakan komparasi `collator.compare(titleB, titleA)` (atau kode tanggal `YYYYMMDD` terbesar lebih dulu, dengan fallback `created_at` terbaru), sehingga brosur paling baru muncul paling atas.
2. **Full Pagination `.range()` di `app/koleksi/[slug]/page.tsx`**:
   - Ambil seluruh baris `brosur` pada `folder_id` menggunakan loop `.range(from, from + 999)` agar tidak ada brosur terbaru yang terpotong batas 1.000 baris, dengan `.order('tahun', { ascending: false }).order('judul', { ascending: false })`.
3. **Pastikan `availableYears` di `KoleksiDetailClient.tsx` Selalu Terurut Descending (`2026` → `2025` → ...)** dengan konversi `Number(b.tahun)` yang aman dari `NaN`.

---

## 3. Checklist Implementasi
- [x] Perbaiki `sortBrosursByFolderMode` (`default` = Tahun Descending, lalu Edisi/Judul Descending, aman dari `NaN`) di `utils/folderSortHelper.ts`.
- [x] Tambahkan full pagination `.range()` dan `.order('judul', { ascending: false })` di `app/koleksi/[slug]/page.tsx`.
- [x] Pastikan pengelompokan `availableYears` di `KoleksiDetailClient.tsx` aman dan terurut descending.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
