# Rencana Identifikasi & Eksekusi Optimasi Database serta API Hadist 9 Imam

Dokumen ini berisi hasil audit ketidakefisienan pada database Supabase (`hadist_brosur`, `hadist_chm`) dan endpoint API `/api/hadist/kitab/[slug]`, beserta langkah eksekusi SQL dan kode untuk mempercepat rendering halaman `/admin/hadist-9-imam/[slug]`.

---

## 1. Hasil Audit Database & API (Data Riil)

Dari pemeriksaan langsung terhadap tabel di Supabase dan kode API:

| Komponen / Metrik | Temuan Saat Ini | Dampak Performa |
|---|---|---|
| **Endpoint `GET /api/hadist/kitab/[slug]`** | Menarik **semua baris** kitab via loop `while (true)` (`1.000` baris/iterasi, mis. `muslim` = 4.551 baris / 5 query), lalu memecah `brosur_id` menjadi **7–10+ query** berurutan (`chunk = 150`), lalu sorting di JS. | **Sangat Lambat (multi-detik)** saat cache dingin atau `fresh=1` karena 12–15+ round-trip berurutan ke Supabase + transfer teks Arab/terjemahan ribuan baris. |
| **Total `hadist_brosur`** | **25.432 baris** (`kitab_slug` NULL = `0` baris). | Struktur `kitab_slug` sudah lengkap 100%, siap untuk SQL pagination langsung. |
| **Sinkronisasi `juz` vs `juz_num`** | **32 baris** memiliki teks `juz`, tetapi `juz_num` masih `NULL`. | Jika mengurutkan langsung pakai `juz_num` di SQL, 32 baris ini akan terdorong ke belakang (`NULLS LAST`) sebelum di-backfill. |
| **Sinkronisasi `halaman` vs `halaman_num`** | **0 baris** tidak sinkron (100% sinkron). | Kolom `halaman_num` aman langsung dipakai untuk `ORDER BY`. |
| **Sinkronisasi `no_hadist` vs `no_hadist_num`** | **10 baris** memiliki teks `no_hadist`, tetapi `no_hadist_num` masih `NULL`. | Perlu backfill 10 baris agar urutan nomor hadist presisi di SQL. |
| **Index Komposit Takhrij** | Query `ORDER BY juz_num, halaman_num, no_hadist_num` per `kitab_slug` memerlukan index komposit khusus. | Tanpa index komposit `(kitab_slug, juz_num, halaman_num, no_hadist_num)`, PostgreSQL melakukan sort memori pada ribuan baris. |
| **Tabel `hadist_chm` & `folders_hadist`** | `hadist_chm` = **`0` baris**; `folders_hadist` = **`2` baris**. | Tabel legacy kosong yang masih dipanggil oleh `/api/folders-hadist-stats` dan `/hadist`, tidak efektif untuk sumber data 9 Imam. |
| **Baris `kitab_slug = 'tidak-dikenal'`** | **2.504 baris** berstatus `'tidak-dikenal'`. | Tidak memperlambat 9 Imam, namun menjadi kandidat pemetaan kitab lanjutan agar data lebih bersih. |

---

## 2. Solusi & Langkah Eksekusi

### Langkah A: Eksekusi Optimasi API (`/api/hadist/kitab/[slug]`)
Ubah jalur `handleStandardKitabDetail` pada `app/api/hadist/kitab/[slug]/route.ts` agar menggunakan **SQL Pagination Langsung** (tidak lagi menarik seluruh 4.551 baris ke memori Node.js):

1. **Query Terpaginasi Langsung (`range`)**:
   - Filter langsung di Supabase: `.eq('kitab_slug', slugStr)` (atau `not('kitab_slug', 'in', ...)` untuk `'lainnya'`).
   - Jika ada filter `juz`, tambahkan `.eq('juz_num', Number(juzFilter))`.
   - Jika ada `search`, gunakan `.or(...)` dengan `ilike` pada `terjemahan`, `kutipan_arab`, `perawi_sumber`, `rawi_teratas`.
   - Urutkan langsung di PostgreSQL:
     ```ts
     .order('juz_num', { ascending: true, nullsFirst: false })
     .order('halaman_num', { ascending: true, nullsFirst: false })
     .order('no_hadist_num', { ascending: true, nullsFirst: false })
     .order('id', { ascending: true })
     .range(startIdx, startIdx + limit - 1)
     ```
   - Gunakan `{ count: 'exact' }` pada query tersebut agar total baris (`totalFiltered`) langsung didapat dalam **1 query tunggal**.

2. **Fetch `brosur` Hanya untuk Halaman Aktif**:
   - Ambil `brosur_id` unik dari **maksimal 20–100 baris** hasil `range` saja, lalu jalankan **1 query** `.from('brosur').select('id, judul, tahun, slug').in('id', uniqueIds)`.
   - Menghilangkan 7–10+ query waterfall ke tabel `brosur`.

3. **Metadata Ringan (`availableJuz` & `totalAllInKitab`)**:
   - Cache daftar `availableJuz` dan `totalAllInKitab` secara terpisah (`10 menit`) dengan query ringan yang hanya mengambil kolom `juz_num` (atau via RPC `DISTINCT juz_num`), **tanpa** mengambil `kutipan_arab` dan `terjemahan`.
   - Untuk `related_brosurs` (yang hanya dibutuhkan fitur Reverse DeepSeek, bukan tabel admin), muat hanya jika parameter `?include_brosurs=1` diminta agar endpoint utama tetap super ringan.

---

### Langkah B: Eksekusi SQL di Supabase (Index & Backfill Data)

Jalankan skrip SQL berikut di **Supabase SQL Editor** untuk menambal 42 baris `NULL` dan menambahkan index komposit:

```sql
-- 1. Backfill juz_num untuk 32 baris yang teks `juz`-nya sudah terisi
UPDATE hadist_brosur
SET juz_num = NULLIF(substring(juz FROM '(\d+)'), '')::integer
WHERE juz IS NOT NULL
  AND juz <> ''
  AND juz_num IS NULL
  AND substring(juz FROM '(\d+)') IS NOT NULL;

-- 2. Backfill no_hadist_num untuk 10 baris yang teks `no_hadist`-nya sudah terisi
UPDATE hadist_brosur
SET no_hadist_num = NULLIF(substring(no_hadist FROM '(\d+)'), '')::integer
WHERE no_hadist IS NOT NULL
  AND no_hadist <> ''
  AND no_hadist_num IS NULL
  AND substring(no_hadist FROM '(\d+)') IS NOT NULL;

-- 3. Index komposit untuk sorting runtut Juz -> Halaman -> No. Hadist per kitab
CREATE INDEX IF NOT EXISTS idx_hadist_brosur_kitab_takhrij
ON hadist_brosur (
  kitab_slug,
  juz_num ASC NULLS LAST,
  halaman_num ASC NULLS LAST,
  no_hadist_num ASC NULLS LAST,
  id ASC
);

-- 4. Index pendukung untuk filter kelompok per kitab
CREATE INDEX IF NOT EXISTS idx_hadist_brosur_kitab_kelompok
ON hadist_brosur (kitab_slug, kelompok_id);
```

---

### Langkah C: Pembersihan / Efisiensi Lanjutan (Opsional)
1. **Tabel `hadist_chm` (`0` baris):**
   - Pastikan seluruh halaman admin/publik yang menampilkan 9 Imam mengarah ke `hadist_brosur` (melalui `/api/hadist/kitab`), bukan ke `hadist_chm` yang kosong.
2. **Pemetaan `kitab_slug = 'tidak-dikenal'` (2.504 baris):**
   - Dapat dijalankan script normalisasi berkala memakai `resolveKitabFromRawi()` agar baris yang sebenarnya berasal dari Bukhari/Muslim/dll. ikut masuk ke `kitab_slug` masing-masing.

---

## 3. Target Hasil Setelah Eksekusi
- **Jumlah query per buka halaman `/admin/hadist-9-imam/[slug]`:** Turun dari **12–15+ query** menjadi **2 query utama** (1 query `hadist_brosur` terpaginasi + 1 query `brosur` untuk ≤ 20 ID).
- **Ukuran payload dari Supabase ke Next.js:** Turun dari **4.500+ baris teks Arab/terjemahan** menjadi **20 baris** saja.
- **Waktu muat API:** Dari beberapa detik menjadi **< 500 ms** (dan `< 50 ms` saat cache aktif).
