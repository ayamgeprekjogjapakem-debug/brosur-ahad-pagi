# Analisis Penyebab Render & Request `GET` Berulang di `/admin` dan `/dashboard`

Berdasarkan log terminal (`GET /dashboard/hadist 200 ...`, `GET /bap/2017 200 ...` muncul 6–7x berturut-turut dengan `proxy.ts: 600–882ms`) serta audit kode di `app/admin/`, `app/dashboard/`, `proxy.ts`, dan `utils/supabase/middleware.ts`, berikut daftar penyebab dan solusi perbaikannya.

---

## 1. Penyebab Utama Request `GET` Berulang (6–15x Berturut-turut)

### A. `<Link>` Next.js Melakukan Prefetch Otomatis Massal (Tanpa `prefetch={false}`)
- **Lokasi**:
  - `app/admin/components/AdminSidebar.tsx` & `app/dashboard/components/DashboardSidebar.tsx` (belasan `<Link>` di sidebar).
  - `app/admin/data-brosur/AdminDataBrosurView.tsx` (tabel Daftar Brosur, Koleksi, Kategori/Tahun — 10–100 baris masing-masing memiliki `<Link href="/bap/...">`, `<Link href="/admin/data-brosur/edit/...">`, `<Link href="/dashboard/hadist/...">`).
  - `app/dashboard/hadist/page.tsx` & `app/dashboard/hadist/generate/page.tsx` (setiap baris tabel memiliki `<Link>` ke `/bap/...`, `/dashboard/hadist/...`).
- **Mengapa terjadi**:
  - Di Next.js App Router, `<Link>` secara default memicu request background `GET <href>` (RSC prefetch) saat link masuk ke viewport / di-hover / setelah komponen re-render.
  - Ketika tabel menampilkan 10–15 baris yang beberapa di antaranya mengarah ke `/bap/2017/...` atau `/dashboard/hadist...`, Next.js langsung menembakkan **6–10 request `GET` paralel ke server** sekaligus — terlihat di log terminal sebagai deretan `GET /bap/2017 200` atau `GET /dashboard/hadist 200` berulang.

### B. `proxy.ts` (`utils/supabase/middleware.ts`) Melakukan Auth Round-Trip di Setiap Prefetch (600–882ms / Request)
- **Lokasi**: `proxy.ts` dan `utils/supabase/middleware.ts` baris `48–80`.
- **Mengapa terjadi**:
  - Baris `53–55`: `if (hasAuthCookie || isDashboardRoute || isAdminRoute || isLoginRoute)` membuat **rute publik seperti `/bap/2017` sekalipun** tetap memanggil `await supabase.auth.getUser()` ke server Supabase apabila browser admin sedang memiliki cookie `sb-*`!
  - Untuk rute `/admin/*` dan `/dashboard/*`, setelah `getUser()`, middleware juga melakukan query ke tabel `profiles`.
  - Akibatnya, setiap request prefetch `<Link>` (6–10x sekaligus) tertahan di `proxy.ts` selama **600–882ms**, membuat terminal penuh log lambat dan server terasa berat.

---

## 2. Titik Lain di `/admin` dan `/dashboard` yang Memicu Re-Render Berulang

1. **`setInterval` 1 Detik di Root Halaman Kalender**:
   - `app/admin/kalender/page.tsx` (baris `105`) & `app/dashboard/kalender/page.tsx` (baris `145`):
     ```ts
     const timer = setInterval(() => setNow(new Date()), 1000);
     ```
   - Memperbarui state `now` di root halaman setiap **1 detik** memaksa seluruh tree komponen halaman kalender (termasuk daftar & link) me-render ulang 60 kali per menit.
2. **Polling `setInterval` & `router.refresh()` di `app/dashboard/arsip/page.tsx`**:
   - Baris `41`, `144`, `212`, `229` memicu refresh server component yang mengulang request `GET` melalui `proxy.ts` + `DashboardLayout`.
3. **Query `app_settings` Berulang di `AdminLayout` & `DashboardLayout`**:
   - `app/admin/layout.tsx` (baris `69–73`) dan `app/dashboard/layout.tsx` (baris `70–74`) melakukan query `app_settings` (`ai_enabled`) di setiap request RSC (termasuk request prefetch!).
4. **`createClient()` Tanpa `useMemo` di Beberapa Halaman Client**:
   - Beberapa halaman client (`admin/data-quran`, `dashboard/data`, dll.) memanggil `createClient()` langsung di body komponen tanpa `useMemo`, sehingga referensi objek berubah di setiap render.

---

## 3. Rencana Solusi (Agar Terminal Bersih & Navigasi Instan)

### Prioritas 1 — Hentikan Prefetch Massal `<Link>`
- Tambahkan `prefetch={false}` pada `<Link>` di dalam baris tabel & daftar dinamis (`AdminDataBrosurView.tsx`, `dashboard/hadist/page.tsx`, `dashboard/hadist/generate/page.tsx`, serta link eksternal/jarang diklik di `AdminSidebar.tsx` & `DashboardSidebar.tsx`).
- Dengan `prefetch={false}`, Next.js **hanya melakukan `GET` saat link benar-benar diklik**, bukan 6–15x otomatis saat tabel tampil!

### Prioritas 2 — Ringankan `proxy.ts` (`utils/supabase/middleware.ts`)
- Pada rute publik (`/bap/*`, `/quran`, `/`, `/koleksi/*`), **tidak perlu** memanggil `supabase.auth.getUser()` hanya karena ada `hasAuthCookie` — cukup jalankan `getUser()` + cek `profiles` pada rute yang memang butuh proteksi/redirect (`/admin/*`, `/dashboard/*`, `/login`).
- Ini langsung menghilangkan `600–882ms` beban `proxy.ts` pada seluruh akses & link `/bap/*`.

### Prioritas 3 — Isolasi Timer & Memoize Client
- Pisahkan jam digital `setInterval(..., 1000)` di `admin/kalender/page.tsx` & `dashboard/kalender/page.tsx` ke komponen kecil terpisah (`<LiveClock />`) agar tidak me-render ulang seluruh halaman setiap detik.
- Cache query `app_settings` (`ai_enabled`) di `AdminLayout` & `DashboardLayout` (mis. `unstable_cache` 60 detik) agar tidak menembak Supabase di setiap navigasi.

---

## 4. Checklist Implementasi
- [x] Tambahkan `prefetch={false}` pada `<Link>` di tabel/daftar `AdminDataBrosurView.tsx`, `dashboard/hadist/generate/page.tsx`, `AdminSidebar.tsx`, dan `DashboardSidebar.tsx`.
- [x] Optimasi `utils/supabase/middleware.ts` agar rute publik (`/bap/*`, dll.) tidak memanggil `supabase.auth.getUser()`.
- [x] Isolasi `<LiveClockText />` pada `admin/kalender/page.tsx` & `dashboard/kalender/page.tsx`.
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
