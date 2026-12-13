# Analisis Log `GET /dashboard/data/edit/...` Berulang & Kinerja `proxy.ts`

Dokumen ini menjelaskan penyebab munculnya log `GET /dashboard/data/edit/20180114a_2007 200 in ~500ms (next.js: ..., proxy.ts: ..., application-code: ...)` secara beruntun di terminal development, serta jumlah pola serupa yang ditemukan di codebase.

---

## 1. Apa Penyebab Log Tersebut Muncul Cepat & Beruntun?

Ada **3 faktor utama** yang terlihat langsung dari baris log:

```text
GET /dashboard/data/edit/20180114a_2007 200 in 505ms (next.js: 12ms, proxy.ts: 451ms, application-code: 41ms)
```

### A. Pemicu Request `GET` Berulang ke Server Dev
1. **Prefetching `<Link>` / Fast Refresh (HMR) di `next dev`:**
   - Saat berpindah/membuka halaman daftar atau ketika file proyek sedang diedit (HMR/Turbopack aktif), Next.js melakukan *re-fetch* / *prefetch* RSC untuk route target.
   - Jika ada aksi reload/navigasi atau *Fast Refresh* berulang, setiap request masuk ke server secara antre satu per satu.
2. **Pola `const supabase = createClient()` tanpa `useMemo` + `[..., supabase]` di `useEffect`:**
   - Di `app/dashboard/data/edit/[id]/page.tsx` (baris 26 & 54):
     ```tsx
     const supabase = createClient();
     useEffect(() => {
       ...
     }, [id, supabase]);
     ```
   - Meskipun `@supabase/ssr` melakukan caching internal di browser, secara pola React hal ini kurang ideal (berbeda dengan `app/bap/page.tsx` baris 61 yang membungkusnya dengan `useMemo(() => createClient(), [])`).

### B. Mengapa `proxy.ts` Memakan Waktu ~242ms – 544ms per Request?
- Dari log terlihat **80%–90% waktu request** habis di `proxy.ts`:
  - `proxy.ts` memanggil `updateSession(request)` di `utils/supabase/middleware.ts`.
  - Di dalam `updateSession`, untuk **setiap request** `/dashboard/*` dan `/admin/*`, server melakukan panggilan jaringan sinkron ke Supabase:
    1. `supabase.auth.getUser()` (validasi token ke Supabase Auth)
    2. `supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle()` (query database `profiles`)
- Setelah lolos `proxy.ts`, `app/dashboard/layout.tsx` (Server Component) **memanggil ulang** `supabase.auth.getUser()`, `resolveServerUserAccess(user)`, dan `app_settings` (`application-code: 24ms–152ms`).
- Karena setiap request selesai dalam **~0.3–0.6 detik**, antrean request berikutnya langsung tercatat rapat dan cepat di terminal.

---

## 2. Ada Berapa Pola Serupa di Dalam Code Kita?

Berdasarkan hasil pemindaian langsung pada direktori `app/` dan `proxy.ts`:

### A. Pola `createClient()` di Body Komponen Client + Masuk ke Dependency `useEffect([..., supabase])`
Ditemukan **12 file** (total **14 `useEffect`**) yang menggunakan pola `const supabase = createClient()` tanpa `useMemo` lalu memasukkannya ke dependency array `useEffect`:

1. `app/dashboard/data/edit/[id]/page.tsx` (baris 54)
2. `app/admin/data-brosur/edit/[id]/page.tsx` (baris 132)
3. `app/dashboard/data/folder/edit/[id]/page.tsx` (baris 43)
4. `app/dashboard/data/create/page.tsx` (baris 67 & 78)
5. `app/admin/data-brosur/new/page.tsx` (baris 134 & 153)
6. `app/dashboard/hadist/analisis/[id]/page.tsx` (baris 60)
7. `app/dashboard/hadist/generate/[id]/page.tsx` (baris 72)
8. `app/dashboard/ai-kajian/page.tsx` (baris 89 & 151)
9. `app/dashboard/components/DashboardHeader.tsx` (baris 54)
10. `app/admin/components/AdminSidebar.tsx` (baris 52)
11. `app/admin/components/AdminHeader.tsx` (baris 34)
12. `app/login/page.tsx` (baris 83)

*(Catatan: `app/bap/page.tsx` baris 192 & 284 juga memiliki `supabase` di `useEffect`, namun sudah memakai `useMemo(() => createClient(), [])` di baris 61).*

### B. Pola `const supabase = createClient()` Tanpa `useMemo` Secara Umum
- Secara keseluruhan di Client Components (tidak semuanya masuk ke `useEffect`), terdapat **~40+ pemanggilan** `createClient()` langsung di body komponen (sebagian besar di `app/dashboard/*` dan `app/admin/*`).

### C. Route yang Melewati `proxy.ts` (`updateSession`)
- **Seluruh route** di aplikasi (kecuali `_next/static`, `_next/image`, `favicon.ico`, dan file gambar) melewati `proxy.ts` (`utils/supabase/middleware.ts`), dengan pengecekan `auth.getUser()` + query `profiles` aktif di semua halaman `/dashboard/*`, `/admin/*`, dan `/login`.

### D. Pola `router.refresh()` dan `setInterval()` (Sumber Re-request Periodik)
- **`router.refresh()` (6 titik):**
  - `app/admin/components/AdminSidebar.tsx` (baris 95)
  - `app/dashboard/components/DashboardSidebar.tsx` (baris 86)
  - `app/dashboard/arsip/page.tsx` (baris 144, 212, 229)
  - `app/login/page.tsx` (baris 106)
- **`setInterval()` (7 titik):**
  - `app/admin/kalender/page.tsx` (baris 105 — jam 1 detik)
  - `app/dashboard/kalender/page.tsx` (baris 145 — jam 1 detik)
  - `app/dashboard/arsip/page.tsx` (baris 41 — polling status)
  - `app/dashboard/hadist/generate/page.tsx` (baris 169 — timer proses)
  - `app/dashboard/hadist9imam/upload/page.tsx` (baris 130 — progress upload)
  - `app/ai-pustaka/page.tsx` (baris 447 & 450 — timer loading AI)

---

## 3. Rekomendasi Optimasi (Jika Ingin Dipercepat & Dirapikan)
1. **Bungkus `createClient()` dengan `useMemo`** (atau hapus `supabase` dari dependency array `useEffect`) pada **12 file** di atas agar tidak memicu re-fetch saat re-render/HMR.
2. **Kurangi duplikasi query auth di `proxy.ts` + `layout.tsx`:**
   - Saat ini `proxy.ts` sudah memanggil `getUser()` + `profiles`, lalu `app/dashboard/layout.tsx` & `app/admin/layout.tsx` memanggil `getUser()` + `resolveServerUserAccess()` lagi.
   - `proxy.ts` dapat meneruskan header role/user terverifikasi (atau cukup `getClaims()` / caching singkat) atau membiarkan `layout.tsx` tidak mengulang query yang sama jika tidak diperlukan, sehingga latency per request bisa turun drastis dari ~500ms.

---

## 4. Simpulan Implementasi Optimasi (Selesai Diterapkan)

1. **Memoize `createClient()` di Seluruh 12 File Client (`useMemo(() => createClient(), [])`):**
   - Diterapkan pada:
     - `app/dashboard/data/edit/[id]/page.tsx`
     - `app/admin/data-brosur/edit/[id]/page.tsx`
     - `app/dashboard/data/folder/edit/[id]/page.tsx`
     - `app/dashboard/data/create/page.tsx`
     - `app/admin/data-brosur/new/page.tsx`
     - `app/dashboard/hadist/analisis/[id]/page.tsx`
     - `app/dashboard/hadist/generate/[id]/page.tsx`
     - `app/dashboard/ai-kajian/page.tsx`
     - `app/dashboard/components/DashboardHeader.tsx`
     - `app/admin/components/AdminSidebar.tsx`
     - `app/admin/components/AdminHeader.tsx`
     - `app/login/page.tsx`
   - Efek: Referensi `supabase` kini stabil antar-render sehingga `useEffect(..., [..., supabase])` tidak memicu *re-fetch* akibat pembuatan instance baru saat re-render/HMR.

2. **Menghilangkan Query Auth & `profiles` Ganda antara `proxy.ts` dan Layout:**
   - `utils/supabase/middleware.ts`:
     - Membersihkan header `x-verified-user-*` dari request masuk (mencegah *header spoofing*), lalu meneruskan identitas terverifikasi (`x-verified-user-email`, `x-verified-user-role`, `x-verified-user-active`) setelah verifikasi di `updateSession` berhasil.
     - Melewati panggilan `supabase.auth.getUser()` pada route publik jika pengunjung belum memiliki cookie sesi `sb-*`.
   - `app/dashboard/layout.tsx` dan `app/admin/layout.tsx`:
     - Membaca header terverifikasi dari `proxy.ts` terlebih dahulu sehingga tidak mengulang query `auth.getUser()` + `profiles` di setiap perpindahan halaman (dengan fallback otomatis ke `getUser()` + `resolveServerUserAccess()` bila header belum tersedia).

3. **Verifikasi:**
   - `npx tsc --noEmit` berjalan sukses dengan exit code `0` (tanpa error TypeScript).

