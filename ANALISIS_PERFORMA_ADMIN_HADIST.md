# Analisis Penyebab Lambatnya `/admin/hadist` & Solusi Optimasi

Dokumen ini merangkum hasil audit kode pada `app/admin/hadist/page.tsx` dan endpoint terkait (`app/api/hadist/items/route.ts`, `app/api/hadist/sahabat/route.ts`) untuk menjelaskan mengapa halaman `http://localhost:3000/admin/hadist` terasa lambat saat dimuat, beserta solusi perbaikannya.

---

## 1. Akar Masalah Mengapa `/admin/hadist` Lambat

Saat halaman `/admin/hadist` pertama kali dibuka, browser langsung menembak **6 request berat secara bersamaan** dengan `cache: 'no-store'`, termasuk **2 kali full-scan tabel `hadist_brosur`** dan **1 kali full-scan tabel `brosur`**:

### 1. Mengambil Seluruh Isi `hadist_brosur` Tanpa Limit/Paginasi Server
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 353–369, `fetchHadistItems`)
- Saat `filterTahun === 'all'`, halaman memanggil:
  ```ts
  fetch('/api/hadist/items', { cache: 'no-store' })
  ```
  tanpa parameter `limit`, `offset`, maupun `compact=1`.
- Akibatnya, server menarik dan mengirim **seluruh ribuan baris dalil** (lengkap dengan teks Arab, terjemahan panjang, catatan, perawi, relasi brosur, dan kelompok) dalam satu respons JSON besar, sementara paginasi (`15 / halaman`) baru dipotong di sisi browser (`useMemo`).

### 2. `/api/hadist/sahabat` Melakukan Full-Scan `hadist_brosur` + `brosur` Kedua Kalinya
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 290) → `app/api/hadist/sahabat/route.ts` (baris 153–175)
- Endpoint `/api/hadist/sahabat` **tidak memiliki server cache** dan saat dipanggil langsung menjalankan:
  1. `SELECT id, brosur_id, rawi_teratas, rawi_kitab, perawi_sumber, kutipan_arab, terjemahan, status_hadist, created_at FROM hadist_brosur` (seluruh tabel!).
  2. `SELECT id, judul, tahun, slug FROM brosur WHERE id IN (...)` dengan ratusan/ribuan ID.
  3. Regex `extractSahabatFromTerjemahan()` di setiap baris dan mengembalikan array `items` penuh.
- Padahal `app/admin/hadist/page.tsx` (baris 318–326) hanya memakai `id`, `nama`, `riwayat`, dan `itemIds`!

### 3. Loop `while (true)` Menarik Seluruh Tabel `brosur` dari Client
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 291–307)
- Browser melakukan loop `.range(from, from + 999)` langsung ke Supabase untuk mengambil seluruh daftar brosur (`id, judul, tahun, slug`) hanya untuk mengisi dropdown filter **Tahun** dan **Brosur**.

### 4. Komputasi Berat `O(N × M)` di Main Thread Browser (`availablePerawiOptions`)
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 413–462)
- Setelah ribuan baris `hadistItems` diterima, `useMemo` menjalankan *nested loop* (`candidates` × `hadistItems`) yang memanggil regex `normalizeRawiBaseName()` dan `.toLowerCase().includes()` pada kolom `terjemahan` dan `perawi_sumber` untuk setiap item. Hal ini memblokir *main thread* UI sesaat setelah data selesai diunduh.

### 5. `editLogs` Tetap Di-fetch Saat Awal Meskipun Sidebar Riwayat Tertutup
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 337 & 340–351)
- `fetchLogs()` (`/api/hadist/logs?limit=30`) langsung dipanggil saat mount meskipun `showLogSidebar` bernilai `false`.

### 6. Pola `const supabase = createClient()` Tanpa `useMemo`
- **Lokasi:** `app/admin/hadist/page.tsx` (baris 261) — berpotensi membuat instance baru tiap render.

---

## 2. Rencana Solusi & Estimasi Dampak

| Prioritas | Perbaikan | Dampak |
|---|---|---|
| **P0 (Utama)** | **Server-Side Pagination & Filter pada `/api/hadist/items`:** Kirim `limit`, `offset`, `search`, `kelompok_id`, `rawi_kitab`, `status_hadist`, `sumber_jenis` ke API sehingga tiap muat hanya mengambil 15–30 baris, bukan ribuan baris. | Payload & waktu muat turun drastis (**~90%+ lebih cepat**). |
| **P0 (Utama)** | **Cache + Mode Ringkas pada `/api/hadist/sahabat`:** Tambahkan `getOrSetCachedValue` (TTL 5 menit) di `app/api/hadist/sahabat/route.ts` dan dukung `?summary=1` yang hanya mengembalikan `id, nama, riwayat, itemIds` (tanpa tarik teks Arab/terjemahan/brosur penuh). | Menghilangkan 1x full-scan `hadist_brosur` + `brosur` di setiap buka halaman. |
| **P1** | **Pindahkan Filter Perawi & Sahabat ke Query / Metadata Ringan:** Hindari *nested loop* `O(N × M)` di client (`availablePerawiOptions`), cukup gunakan daftar `rawiMasterList` atau hitung di server dengan cache. | Menghilangkan UI *lag/freeze* saat data masuk. |
| **P1** | **Cache Dropdown Brosur & Tahun:** Ganti loop `while(true)` client menjadi endpoint ringan dengan cache server (atau `getOrSetCachedValue`). | Mengurangi query berulang ke Supabase dari browser. |
| **P2** | **Lazy-load `fetchLogs()` & Memoize `createClient()`:** Jalankan `fetchLogs()` hanya saat tombol **Riwayat Edit** dibuka, dan bungkus `createClient()` dengan `useMemo`. | Mengurangi request awal saat halaman dibuka. |

---

## 3. Hasil Implementasi Optimasi (Selesai Diterapkan)

1. **Endpoint `/api/hadist/sahabat` dengan Server Cache & Mode Ringkas (`app/api/hadist/sahabat/route.ts`):**
   - Menambahkan `getOrSetCachedValue` (TTL 5 menit) dan parameter `?summary=1`.
   - Saat dipanggil dengan `?summary=1` oleh `/admin/hadist`, endpoint hanya mengambil kolom minimal (`id, rawi_teratas, rawi_kitab, perawi_sumber, terjemahan`) tanpa query `brosur` maupun kolom `kutipan_arab`, sehingga menghilangkan full-scan ganda saat halaman dibuka.
2. **Endpoint Baru `/api/hadist/brosur-options` (`app/api/hadist/brosur-options/route.ts`):**
   - Menggantikan loop `while (true)` di browser untuk mengambil daftar `brosur` (`id, judul, tahun, slug`) menggunakan `getOrSetCachedValue` (TTL 5 menit).
3. **Optimasi Client `/admin/hadist` (`app/admin/hadist/page.tsx`):**
   - Memakai `/api/hadist/items?compact=1` (dengan `fresh=1` hanya saat tombol Refresh ditekan) untuk memangkas ukuran payload JSON dari field `null`/kosong.
   - Mengubah komputasi `availablePerawiOptions` dari *nested loop* `O(N × M)` menjadi 1 kali iterasi `O(N)` sehingga main thread browser tidak lagi lag saat data masuk.
   - Menjadikan `fetchLogs()` **lazy-load** (baru dipanggil saat sidebar Riwayat Edit dibuka).
   - Membungkus `createClient()` dengan `useMemo(() => createClient(), [])`.
4. **Invalidasi Cache Otomatis (`app/api/hadist/items/route.ts`):**
   - Menambahkan `invalidateHadistCaches()` pada seluruh jalur `DELETE` (`reset_all` dan hapus draft `mentah`) agar cache tetap sinkron.
5. **Verifikasi:**
   - `npx tsc --noEmit` selesai dengan exit code `0` (tanpa error TypeScript).

