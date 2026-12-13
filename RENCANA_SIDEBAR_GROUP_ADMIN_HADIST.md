# Rencana Kelompok Sidebar Mandiri untuk `/admin/hadist` (Seperti `/dashboard/hadist`)

Dokumen ini merancang pemisahan menu hadits di `AdminSidebar` (`app/admin/components/AdminSidebar.tsx`) menjadi **kelompok/group sidebar tersendiri** seperti pola pada `/dashboard/hadist` (`DashboardSidebar.tsx`).

---

## 1. Kondisi Saat Ini
- Di `app/dashboard/components/DashboardSidebar.tsx` (baris 107–113), menu hadits sudah memiliki kelompok tersendiri berisi:
  - `Hadist Sumber Brosur` (`/dashboard/hadist`)
  - `Generator Ekstraksi` (`/dashboard/hadist/generate`)
  - `Kitab & Sumber` (`/dashboard/hadist/kitab`)
  - `Kelompok Tema` (`/dashboard/hadist/kelompok`)
  - `Sahabat / Perawi` (`/dashboard/hadist/sahabat`)
  - `Hadist 9 Imam` (`/dashboard/hadist9imam`)
- Di `app/admin/components/AdminSidebar.tsx`, hanya ada `Hadist Brosur` (`/admin/hadist`) dan `Hadist 9 Imam` (`/admin/hadist-9-imam`) yang masih digabung di dalam kelompok `KONTEN DAKWAH` bersama `Data Quran` dan `Kalender Kajian`.

---

## 2. Rancangan Perubahan

### A. Kelompok Sidebar Baru di `AdminSidebar.tsx`: `HADIST & DALIL`
Membuat group baru bernama **`HADIST & DALIL`** di `navGroups` (`AdminSidebar.tsx`), sejajar dengan `RINGKASAN`, `DATA BROSUR`, `KONTEN DAKWAH`, `KOMUNIKASI & JAMAAH`, dan `PENGATURAN & AKSES`:

1. **Hadist Sumber Brosur** → `/admin/hadist` (ikon `ScrollText`, `exact: true`)
2. **Generator Ekstraksi** → `/admin/hadist/generate` (ikon `Sparkles`)
3. **Kitab & Sumber** → `/admin/hadist/kitab` (ikon `BookMarked`)
4. **Kelompok Tema** → `/admin/hadist/kelompok` (ikon `Layers`)
5. **Sahabat / Perawi** → `/admin/hadist/sahabat` (ikon `Users`)
6. **Hadist 9 Imam** → `/admin/hadist-9-imam` (ikon `Library`)

Sementara di kelompok `KONTEN DAKWAH` kini fokus berisi:
- `Data Quran` (`/admin/data-quran`)
- `Kalender Kajian` (`/admin/kalender`)

---

### B. Halaman Rute `/admin/hadist/*` (Tetap di Dalam Admin Layout)
Agar saat mengklik sub-halaman hadits di `AdminSidebar` pengguna tetap berada di layout Admin (`AdminSidebar` + `AdminHeader`), dibuat wrapper tipis (re-export default component dari `/dashboard/hadist/*`):
- `app/admin/hadist/generate/page.tsx` → `export { default } from '../../../dashboard/hadist/generate/page';`
- `app/admin/hadist/kitab/page.tsx` → `export { default } from '../../../dashboard/hadist/kitab/page';`
- `app/admin/hadist/kelompok/page.tsx` → `export { default } from '../../../dashboard/hadist/kelompok/page';`
- `app/admin/hadist/sahabat/page.tsx` → `export { default } from '../../../dashboard/hadist/sahabat/page';`

> Dengan pendekatan wrapper ini, tidak ada duplikasi kode antara `/dashboard/hadist/*` dan `/admin/hadist/*`.

---

## 3. Checklist Implementasi
- [x] Buat wrapper page `app/admin/hadist/generate/page.tsx`, `kitab/page.tsx`, `kelompok/page.tsx`, dan `sahabat/page.tsx`.
- [x] Tambahkan kelompok **`HADIST & DALIL`** di `app/admin/components/AdminSidebar.tsx` dan keluarkan `Hadist Brosur` & `Hadist 9 Imam` dari `KONTEN DAKWAH`.
- [x] Perbarui `AdminHeader.tsx` agar judul header mengenali rute `/admin/hadist/*`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
