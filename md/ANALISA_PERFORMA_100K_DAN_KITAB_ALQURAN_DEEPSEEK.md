# Analisa Performa (< 2 Detik, Skala 100 Ribu Pengguna) & Fitur Master Kitab–Al-Qur'an–DeepSeek

Dokumen ini berisi **analisa teknis menyeluruh** atas kelambatan 4 halaman dashboard hadits, strategi arsitektur untuk **~100.000 pengguna** dengan target waktu muat **< 2 detik**, serta rancangan fitur **Reverse Re-Generate Kitab → Brosur (DeepSeek)**, penyesuaian **Kelompok (`Tidak Dikenal` & `Al-Qur'an`)**, dan **Kategori `Al-Qur'an` komplit default paling atas + Note Brosur** di Master Kitab.

> **Status:** Terimplementasi di kode Next.js & Flutter + terverifikasi `tsc`, `next build`, `flutter analyze`, & `flutter test` (menunggu eksekusi migrasi SQL di Supabase VPS & deploy produksi).

---

## 1. Akar Masalah Performa & Hambatan Skala 100.000 Pengguna

Hasil inspeksi kode langsung pada halaman dan endpoint API saat ini menunjukkan pola bottleneck yang seragam:

| Halaman | Akar Masalah Saat Ini (Teramati di Kode) | Dampak Saat Beban Naik ke 100 Ribu Pengguna |
|---|---|---|
| `/dashboard/hadist`<br>([page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/page.tsx#L38-L66)) | 1. Memanggil `GET /api/hadist/items` **tanpa `limit` dan `offset`**.<br>2. Di [items/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts#L660-L724), server melakukan loop `while (true)` per `1.000` baris (`~8` query berantai untuk `7.000+` hadits), lalu meloop lagi chunk per `150` `brosur_id` ke tabel `brosur` & `folders`.<br>3. Browser menerima JSON raksasa **~10 MB**, menghitung chart di React, lalu memotong hanya **10 baris/halaman** (`slice`).<br>4. Memanggil `/api/hadist/kelompok` secara terpisah yang juga melakukan full-scan `hadist_brosur`.<br>5. Bug minor: tautan `"Lihat Rincian Sanad"` mengarah ke `/dashboard/hadist/rawi` (seharusnya `/dashboard/hadist/rijal`), dan Pie Chart masih memakai angka perkiraan `0.55` / `0.28`. | Setiap pembukaan/filter memicu ~15–20 query Postgres & transfer ~10 MB JSON. Pada 500–1.000 request bersamaan, connection pool Supabase & RAM Node.js langsung habis / timeout. |
| `/dashboard/hadist/kitab` & `/kitab/[slug]`<br>([kitab/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/page.tsx#L30-L89), [[slug]/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/%5Bslug%5D/page.tsx#L68-L142)) | 1. Belum ada endpoint agregat khusus kitab.<br>2. Halaman daftar kitab mengunduh **seluruh 7.000+ item `hadist_brosur`** hanya untuk menghitung `count` per `rawi_kitab` lalu membuang datanya.<br>3. Halaman detail kitab `[slug]` juga mengunduh seluruh `7.000+` item tanpa filter kitab di SQL, lalu memfilter `resolveKitabFromRawi()` dan mengurutkan regex `Juz → Hal → No` di sisi browser.<br>4. Baris `rawi_kitab` bertuliskan `Al-Qur'an` dibuang (`if (raw.includes('qur')) continue`), sehingga kategori `Al-Qur'an` tidak muncul di Master Kitab. | Transfer ~10 MB per klik halaman daftar maupun detail kitab; CPU browser/server boros, tidak bisa memakai SQL index `LIMIT`/`OFFSET`. |
| `/dashboard/hadist/rijal`<br>([rawi/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/rawi/route.ts#L83-L179)) | 1. `GET /api/hadist/rawi` menarik seluruh `master_rawi` DAN melakukan full-scan seluruh `hadist_brosur` (`while (true)` per `1.000` baris).<br>2. Menghitung `total_hadist` memakai **nested loop $O(R \times H)$** (`for rawi` × `for 7.000 hadits` dengan `.includes()`). Untuk 300 rawi × 7.000 hadits = **2,1 juta pemindaian string per request**.<br>3. `Cache-Control: no-store` memaksa komputasi diulang dari nol tiap user membuka halaman.<br>4. Detail modal rawi memanggil `/api/hadist/items?rawi_kitab=...` tanpa `limit` dengan `.ilike('%...%')`. | Latensi server 3–10 detik per request dan CPU Node.js spike tinggi bila diakses banyak pengguna bersamaan. |
| `/dashboard/hadist/kelompok`<br>([kelompok/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/kelompok/route.ts#L34-L125)) | 1. `GET /api/hadist/kelompok` meloop `while (true)` men-scan semua baris `hadist_brosur` (`id, kelompok_id, brosur_id`) ke memori Node.js hanya untuk menghitung jumlah hadits & brosur per tema.<br>2. Modal detail kelompok di [kelompok/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kelompok/page.tsx#L232-L247) memanggil `/api/hadist/items?kelompok_id=...` tanpa `limit`. | Full-table scan berulang di DB pada setiap refresh halaman + tidak ada cache. |

---

## 2. Arsitektur Target: Tampil < 2 Detik & Siap 100.000 Pengguna

Agar ke-4 halaman dashboard sekaligus endpoint publik tetap responsif **< 2 detik** (target API **< 150 ms**, FCP/data **< 600–1.200 ms**) saat melayani ~100.000 pengguna, diperlukan **4 pilar optimasi**:

### Pilar 1 — Skema Kolom Terstruktur & Indeks PostgreSQL (Zero Full-Scan)
Tambahkan migrasi SQL baru pada `hadist_brosur` & ekstensi `pg_trgm`:
1. Kolom terstruktur pada `public.hadist_brosur` (otomatis terisi trigger `BEFORE INSERT OR UPDATE` + backfill 1x):
   - `kitab_slug TEXT` (misal `'al-quran'`, `'bukhari'`, `'muslim'`, `'tidak-dikenal'`, dst.)
   - `juz_num INT`, `halaman_num INT`, `no_hadist_num INT` (agar sorting `Juz → Halaman → Nomor` langsung dieksekusi indeks B-Tree PostgreSQL, bukan regex JS)
   - `quran_surah_id INT`, `quran_ayat_mulai INT`, `quran_ayat_selesai INT` (agar pencocokan ayat `quran_ayat` ↔ `hadist_brosur` berjalan konstan dalam hitungan milidetik)
2. Indeks Performa:
   - `CREATE INDEX idx_hadist_kitab_sort ON hadist_brosur (kitab_slug, juz_num NULLS LAST, halaman_num NULLS LAST, no_hadist_num NULLS LAST, id);`
   - `CREATE INDEX idx_hadist_quran_ref ON hadist_brosur (sumber_jenis, quran_surah_id, quran_ayat_mulai, quran_ayat_selesai) WHERE quran_surah_id IS NOT NULL;`
   - `CREATE INDEX idx_hadist_kelompok_created ON hadist_brosur (kelompok_id, created_at DESC, id);`
   - `CREATE EXTENSION IF NOT EXISTS pg_trgm;` + GIN trigram index pada `terjemahan`, `rawi_kitab`, `rawi_teratas`, dan `kutipan_arab_gundul` untuk pencarian `%term%` sub-20ms.

### Pilar 2 — Agregasi di PostgreSQL (RPC) Menggantikan Loop Node.js
Gantikan semua loop `while (true)` di Node.js dengan fungsi SQL `SECURITY DEFINER` yang sangat cepat:
- `get_hadist_dashboard_summary()`: 1 query mengembalikan total entri, total hadits, total Al-Qur'an, total terverifikasi, tanpa kelompok, distribusi top kitab, dan komposisi sumber (~5–15 ms).
- `get_kitab_summary()`: `GROUP BY kitab_slug` + hitung jumlah hadits & brosur unik langsung di Postgres.
- `get_kelompok_summary()`: `LEFT JOIN` `kelompok_hadist` dengan agregat `COUNT(*)` dan `COUNT(DISTINCT brosur_id)` di Postgres.
- `get_rawi_summary()`: agregasi jumlah hadits per `master_rawi` di Postgres (atau trigger counter tercache) tanpa nested loop $O(R \times H)$ di Node.js.

### Pilar 3 — Server-Side Pagination Sejati (`LIMIT / OFFSET / Keyset`)
- Semua tabel UI (`/dashboard/hadist`, `/kitab/[slug]`, modal `rijal`, modal `kelompok`) **wajib mengirim `limit` & `page`/`offset`** ke API (`default limit = 15..25`).
- Payload per request turun dari **~10 MB → ~15–40 KB** (~250–600x lebih ringan!).
- Gunakan `search` dengan debounce 300ms + `AbortController` agar pengetikan cepat tidak menumpuk request usang.

### Pilar 4 — Multi-Layer Caching & Perlindungan Trafik 100 Ribu Pengguna
- **Next.js Cache + Edge CDN (`Cache-Control: public, s-maxage=60, stale-while-revalidate=300` untuk API katalog/statistik & `unstable_cache` dengan tags `hadist-stats`, `kitab-summary`, `quran-data`):**
  - 100.000 pengguna yang mengakses data katalog Al-Qur'an, Kitab, Kelompok, dan Rawi akan dilayani dari cache (< 50 ms) tanpa membebani Postgres.
  - Setiap operasi mutasi Admin (`POST`/`PUT`/`DELETE` pada `/api/hadist/*` dan `/api/quran/*`) langsung memanggil `revalidateTag(...)` sehingga dashboard admin tetap selalu melihat data terbaru dalam hitungan milidetik.
- **Database Al-Qur'an Lokal (`quran_surah` & `quran_ayat`)**:
  - Endpoint `/api/quran/*` dan `/dashboard/hadist/kitab/al-quran` membaca `quran_surah` & `quran_ayat` langsung dari Supabase (di-cache agresif karena teks mushaf statis) dengan fallback auto-seed dari EQuran jika ada surah yang belum terisi — tidak bergantung latensi external API `equran.id` saat trafik tinggi.
- **Connection Pooling & Rate Limiting**:
  - Aktifkan Supabase Supavisor Transaction Pooler untuk runtime serverless Next.js dan pasang rate-limit pada endpoint berat (`/api/hadist/generate-ai`, search publik) agar kuota AI dan DB terlindungi.

---

## 3. Analisa & Rancangan Fitur Khusus `/dashboard/hadist/kitab` & `/kelompok`

### A. Temuan Kekurangan Pipeline Saat Ini ([generate-ai/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/generate-ai/route.ts#L472-L522))
Pada fungsi `POST /api/hadist/generate-ai`, saat hasil DeepSeek disimpan (`dbPayload`), **4 kolom penting saat ini TIDAK ikut ditulis ke DB**:
1. `sumber_jenis` (`'hadist' | 'quran'`) — akibatnya ayat Al-Qur'an pun tersimpan dengan nilai default tabel `'hadist'`!
2. `nama_surat` — selalu `NULL` dari hasil AI.
3. `no_ayat` — selalu `NULL` dari hasil AI (angka surat:ayat justru masuk ke `no_hadist`).
4. `kelompok_id` — selalu `NULL` dari hasil DeepSeek sehingga setiap hasil generate baru otomatis masuk status **"Belum Dikelompokkan"**.

Selain itu di [kitab/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/page.tsx#L54) dan [kitab/[slug]/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/%5Bslug%5D/page.tsx#L79), baris dengan `rawi_kitab` mengandung `'qur'` dilewati, sehingga **Al-Qur'an tidak ada di Master Kitab sama sekali**.

### B. Desain Fitur 1: Kategori `Al-Qur'an` Default Paling Atas + Detail Mushaf Komplit & Note Brosur
1. **Urutan Default Master Kitab (`/dashboard/hadist/kitab`):**
   - **Posisi #1 (Default Paling Atas, `rank: 0`):** **Al-Qur'an Al-Karim** (`slug: 'al-quran'`) dengan badge khusus emas/emerald, menampilkan total `114 Surah • 6.236 Ayat` serta jumlah **ayat yang dirujuk di brosur** + jumlah brosur terkait.
   - **Posisi #2 – #10 (`rank: 1–9`):** Kutubut Tis'ah (Bukhari s/d Darimi).
   - **Posisi #11+:** Kitab Mu'tabarah & kitab tambahan lain yang ada di DB.
   - **Paling Bawah (tetap selalu tersedia & ditandai jelas):** **`Sumber Tidak Dikenal`** (`slug: 'tidak-dikenal'`) agar admin mudah mengaudit & mereverse ke brosurnya.
2. **Halaman Detail `/dashboard/hadist/kitab/al-quran`:**
   - Memuat daftar **114 Surah** secara instan dari `quran_surah` + jumlah rujukan brosur per surah.
   - Secara default menampilkan **Al-Qur'an komplit berurutan dari Surah 1 (Al-Fatihah) → Surah 114 (An-Nas), Ayat 1 → Ayat akhir** dengan navigasi cepat:
     - Pemilih **Surah (1–114)** atau mode **Semua Surah (Pagination / Load per Surah atau per 50 ayat)** agar halaman selalu terbuka **< 2 detik**.
     - Filter tampilan opsional: **Semua Ayat Komplit** (default) | **Hanya Ayat yang Ada di Brosur**.
   - **Tampilan Setiap Ayat:**
     - Nomor Surah:Ayat (`QS. 1:1`, dst.), Teks Arab, Transliterasi Latin, Terjemahan Kemenag (`quran_ayat`).
     - **Bila ayat tersebut sesuai dengan kutipan di `hadist_brosur` (termasuk pencocokan rentang seperti `2:183-185`):**
       - Baris/kartu ayat disorot khusus (border/latar emerald lembut + badge **"Dirujuk di N Brosur"**).
       - Menampilkan **Note Brosur** yang rapi: Judul Brosur (klik ke `/bap/[tahun]/[slug]`), Edisi/Tahun, **Kelompok/Tema (`kelompok_hadist`)**, catatan konteks dari brosur, serta tombol **"Re-Generate Brosur (DeepSeek)"** atau **"Sesuaikan Tema/Ayat"** bila referensi ayat perlu dikoreksi.
   - **Penjamin Kelengkapan Data Al-Qur'an (6.236 Ayat):**
     - Menyediakan tombol/endpoint server `/api/hadist/kitab/al-quran/ensure-seed` untuk memastikan seluruh 114 surah (`quran_surah` & `quran_ayat`) terisi lengkap di Supabase agar tidak bergantung API eksternal setiap kali dibuka.

### C. Desain Fitur 2: Reverse Ulang Tiap Kitab → Ke Brosurnya → Generate Ulang dengan DeepSeek
Tujuan: Dari kitab mana pun — terutama `Sumber Tidak Dikenal`, kitab yang takhrij-nya kurang lengkap, atau `Al-Qur'an` yang nomor surat/ayatnya belum terikat — admin dapat **melacak balik (`reverse lookup`) ke brosur sumbernya** dan memproses ulang dengan DeepSeek agar kitab, nomor surat/ayat, juz/hal/no, perawi, dan **kelompok (`kelompok_id`)** menjadi akurat.

Alur yang dirancang:
1. **Endpoint Reverse Lookup & Re-Generate (`POST /api/hadist/kitab/reverse-sync` & `GET /api/hadist/kitab/[slug]`):**
   - Dari `kitab_slug` (misal `tidak-dikenal`, `al-quran`, `muslim`, dll.), kumpulkan daftar unik **`brosur_id`** yang menyumbang entri di kitab tersebut beserta jumlah item yang bermasalah/perlu disesuaikan dari brosur itu.
   - Mode **Preview Reverse**: tampilkan modal/panel **"Brosur Sumber Terkait"** pada halaman detail `/dashboard/hadist/kitab/[slug]` (berisi daftar brosur asal: Judul, Tahun, jumlah entri dari kitab ini, daftar kutipan ringkasnya).
   - Mode **Eksekusi Re-Generate DeepSeek**:
     - Admin dapat memilih **1 brosur**, **beberapa brosur terpilih**, atau **semua brosur di kitab tersebut** (dieksekusi bertahap lewat antrean batch client dengan progress bar + tombol Batal, sama seperti generator agar aman dari serverless timeout!).
     - Memanggil [`POST /api/hadist/generate-ai`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/generate-ai/route.ts) dengan `skip_if_unchanged: false`, `auto_save: true`, `replace_existing: true`.
2. **Peningkatan Prompt & Saver DeepSeek (`generate-ai/route.ts`):**
   - Muat daftar nama tema aktif dari tabel `kelompok_hadist` dan sisipkan sebagai pilihan referensi ke prompt DeepSeek agar DeepSeek langsung mengembalikan `"kelompok_nama"` yang valid.
   - Untuk item `"tipe": "quran"`, DeepSeek wajib mengisi terstruktur `"nama_surat"`, `"no_ayat"` (format `"183"` atau `"183-185"`), dan `"surah_id"` (`1..114`), lalu backend mencocokkan ke tabel `quran_surah` sehingga `sumber_jenis = 'quran'`, `rawi_kitab = "Al-Qur'an"`, `nama_surat`, `no_ayat`, `quran_surah_id`, `quran_ayat_mulai`, `quran_ayat_selesai` terisi presisi!
   - Otomatis me-resolve `kelompok_id` dari `"kelompok_nama"` (atau fallback keyword matching bila model mengosongkan) dan menyimpannya langsung saat `insert` ke `hadist_brosur`.

### D. Desain Fitur 3: Penyesuaian Kelompok `Sumber Tidak Dikenal` & `Al-Qur'an`
Agar kategori `Sumber Tidak Dikenal` dan `Al-Qur'an` mudah disesuaikan baik dari halaman **Master Kitab** maupun **Kelompok / Tema**:
1. Di **Detail Kitab (`tidak-dikenal`, `al-quran`, & semua kitab)**:
   - Setiap baris memiliki aksi cepat **Edit / Sesuaikan**: ubah **Kitab / Jenis (`Hadits` vs `Al-Qur'an`)**, **Surah & Ayat** (jika Al-Qur'an), **Juz / Halaman / Nomor**, serta **Kelompok / Tema (`kelompok_id`)** melalui endpoint `PATCH`/`PUT /api/hadist/items` tanpa harus keluar halaman.
   - Aksi **Bulk Sesuaikan**: centang beberapa item di kitab `tidak-dikenal` lalu pindahkan massal ke kitab target (misal `Bukhari`, `Muslim`, `Al-Qur'an`) atau tetapkan kelompok tematiknya sekaligus.
2. Di **Kelompok / Tema (`/dashboard/hadist/kelompok`) & `/api/hadist/kelompok`**:
   - Tambahkan **Filter Sumber** di detail tema maupun ringkasan: termasuk akses cepat ke item **"Tanpa Kelompok (`none`)"**, **`Al-Qur'an`**, dan **`Sumber Tidak Dikenal`** untuk di-assign ke tema atau diklasifikasi ulang dengan AI.
   - Seed tema standar juga mempertimbangkan kelengkapan tema untuk dalil Al-Qur'an & Hadits yang belum terkelompokkan.

---

## 4. Checklist Eksekusi Lengkap (Bertahap & Terukur)

### Fase 1 — Database & Fondasi Performa (Target < 20ms Query)
- [x] **Buat Migrasi SQL Baru** ([20261130000010_perf_indexes_kitab_quran_rpc.sql](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/supabase/migrations/20261130000010_perf_indexes_kitab_quran_rpc.sql)):
  - Tambah kolom terstruktur pada `hadist_brosur`: `kitab_slug`, `juz_num`, `halaman_num`, `no_hadist_num`, `quran_surah_id`, `quran_ayat_mulai`, `quran_ayat_selesai`.
  - Buat fungsi trigger normalisasi kolom di atas saat `INSERT/UPDATE` + `UPDATE` backfill 1 kali untuk data eksisting.
  - Tambah indeks komposit (`kitab_slug`, sort numerik, `quran_surah_id`, `kelompok_id`) + ekstensi `pg_trgm` GIN index untuk pencarian cepat.
  - Buat PostgreSQL RPC agregasi: `get_hadist_dashboard_summary()`, `get_kitab_summary()`, `get_kelompok_summary()`, dan `get_rawi_summary()`.

### Fase 2 — API Backend Cepat (< 200ms) + Cache & Endpoint Kitab/Al-Qur'an
- [x] **Endpoint Baru `GET /api/hadist/kitab`** ([kitab/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/kitab/route.ts)):
  - Mengembalikan ringkasan seluruh kitab dengan **`Al-Qur'an` selalu berada di posisi paling atas** (`rank: 0`), diikuti Kutubut Tis'ah, kitab tambahan, dan `Sumber Tidak Dikenal` di bagian akhir (memakai RPC `get_kitab_summary()` + singleflight cache 60s + header `s-maxage=60, stale-while-revalidate=300` + fallback aman).
- [x] **Endpoint Baru `GET /api/hadist/kitab/[slug]`** ([kitab/[slug]/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/kitab/%5Bslug%5D/route.ts)):
  - Jika `slug === 'al-quran'`: mendukung query per `surah_id` (1–114), mode komplit vs `brosur_only`, serta menempelkan `brosur_notes` yang cocok rentang ayatnya ke `quran_ayat` secara berurutan + auto-seed surah bila ayat belum lengkap.
  - Jika kitab hadits biasa / `tidak-dikenal`: query terpaginasi (`page`, `limit`, `search`, `juz`, `kelompok_id`) urut `Juz → Hal → No`, **plus** mengembalikan daftar `related_brosurs` untuk fitur **Reverse Re-Generate DeepSeek**.
- [x] **Endpoint Seed Al-Qur'an (`POST /api/hadist/kitab/al-quran/ensure-seed`)** ([ensure-seed/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/kitab/al-quran/ensure-seed/route.ts)):
  - Mengecek kelengkapan `quran_surah` (114) & `quran_ayat` di Supabase dan mengisi surah yang kurang secara paralel dari `equran.id`.
- [x] **Optimasi `/api/hadist/items`, `/api/hadist/kelompok`, & `/api/hadist/rawi`:**
  - Tambah `summary_only=dashboard`, filter `rawi_kitab=tidak-dikenal` / `al-quran`, `PATCH` single/bulk penyesuaian, dan `invalidateHadistCaches()` di [items/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts).
  - Ubah `GET /api/hadist/kelompok` ([kelompok/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/kelompok/route.ts)) & `GET /api/hadist/rawi` ([rawi/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/rawi/route.ts)) memakai PostgreSQL RPC + singleflight cache 60s + `PUBLIC_CACHE_HEADERS` + cache invalidation pada mutasi.
- [x] **Upgrade DeepSeek Extractor (`POST /api/hadist/generate-ai`)** ([generate-ai/route.ts](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/generate-ai/route.ts)):
  - Menyertakan daftar `kelompok_hadist` aktif pada prompt agar DeepSeek mengembalikan `kelompok_nama` + terstruktur `nama_surat` & `no_ayat`.
  - Penyimpanan (`auto_save`) kini menulis lengkap `sumber_jenis`, `nama_surat`, `no_ayat`, dan `kelompok_id` sekaligus memanggil `invalidateHadistCaches()`.

### Fase 3 — Pembaruan UI 4 Halaman Dashboard (< 2 Detik Load)
- [x] **`/dashboard/hadist`** ([page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/page.tsx)):
  - KPI & Chart memakai `summary_only=dashboard` (RPC ringan ~2 KB), tabel memakai server-side pagination (`limit=15`), Pie Chart memakai persentase riil, dan link diperbaiki ke `/dashboard/hadist/rijal`.
- [x] **`/dashboard/hadist/kitab`** ([kitab/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/page.tsx)):
  - Memanggil `GET /api/hadist/kitab`, menaruh **Kategori `Al-Qur'an` default paling atas (`★`)**, dan menyediakan filter khusus `Al-Qur'an` serta pintasan audit `Sumber Tidak Dikenal`.
- [x] **`/dashboard/hadist/kitab/[slug]`** ([[slug]/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kitab/%5Bslug%5D/page.tsx)):
  - Mode `al-quran`: Pemilih 114 Surah + ayat komplit berurutan dengan **Note Brosur**, toggle `Semua Ayat Komplit` / `Ada Note Brosur`, modal `Sesuaikan`, serta sinkronisasi 114 surah.
  - Mode Hadits & `tidak-dikenal`: Server pagination `20/hal`, modal **Reverse Brosur & Re-Generate DeepSeek** (satuan & batch semua brosur), plus Edit cepat & **Bulk Sesuaikan** via `PATCH /api/hadist/items`.
- [x] **`/dashboard/hadist/rijal`** ([rijal/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/rijal/page.tsx)):
  - Memakai RPC cached summary & server pagination `limit=25` pada modal detail perawi.
- [x] **`/dashboard/hadist/kelompok`** ([kelompok/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/kelompok/page.tsx)):
  - Memakai RPC cached summary, server pagination `limit=30` di modal detail, serta pintasan audit & penyesuaian langsung untuk **`Al-Qur'an`**, **`Sumber Tidak Dikenal`**, dan **`Belum Bertema`**.

### Fase 4 — Verifikasi Teknis & Langkah Deploy
- [x] `npx tsc --noEmit` lulus (exit code `0`).
- [x] `npm run build` lulus (`Compiled successfully in 17.8s`, `Finished TypeScript in 11.7s`, `143/143` halaman).
- [x] `flutter analyze` pada 6 file Flutter terkait: 0 error, 0 warning (`1` pre-existing `info` deprecation `cacheExtent` di `detail_quran_screen_v2.dart:613`).
- [x] `flutter test test/offline_sync_adaptive_test.dart test/search_fuzzy_and_highlight_test.dart` lulus (`+11: All tests passed!`).
- [ ] **Jalankan Migrasi SQL [20261130000010_perf_indexes_kitab_quran_rpc.sql](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/supabase/migrations/20261130000010_perf_indexes_kitab_quran_rpc.sql) di Supabase SQL Editor VPS** & pastikan 114 surah `quran_ayat` sudah ter-seed (bisa klik `"Sinkronkan 114 Surah Lengkap"` di `/dashboard/hadist/kitab/al-quran`).
- [ ] **Deploy Next.js ke server produksi (`www.ulilalbab.fun`)** dan uji waktu muat < 2 detik + uji end-to-end Reverse DeepSeek & build APK Flutter pada perangkat nyata.

---

## 5. Implementasi di Flutter (Tampilan Komplit, Menarik & 100% Offline)

**Ya, sangat bisa!** Aplikasi Flutter sudah menyimpan **114 Surah / 6.236 Ayat Al-Qur'an** di SQLite (`surah` & `ayat`), daftar lengkap **`brosur`**, serta indeks **`hadits` + `hadits_fts`** di [`database_helper.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart). Artinya fitur tampilan Web dapat dihadirkan ke jamaah di Flutter secara **100% offline dengan waktu muat < 0.3 detik**.

### Pembagian Peran yang Sehat (Web Admin vs Aplikasi Jamaah)
- **Web Dashboard Admin (Next.js):** Menangani aksi tulis & AI berat (*Reverse Re-Generate DeepSeek*, edit/reassign massal kitab & kelompok, seed Al-Qur'an ke Supabase).
- **Aplikasi Flutter (100rb Jamaah):** Menerima hasil rapi tersebut secara delta (`after_id` & `updated_at`) saat sync, lalu menyajikan pengalaman baca **mushaf komplit + note brosur, kitab urut juz/halaman/nomor, dan tema** secara instan dari SQLite lokal.

### Peningkatan UI & Fitur yang Bisa Diimplementasikan di Flutter

1. **Tab Kitab di [brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart#L921-L1010) & [`_buildKitabSummaryIsolate`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart#L1817-L1879):**
   - **Kartu `Al-Qur'an` Default Paling Atas (`Pinned Hero Card`):** Menempatkan `Al-Qur'an Al-Karim` di posisi #1 paling atas sebelum daftar `HR. Muslim`, `HR. Bukhari`, dst., dengan desain gradient emerald-emas, ikon Mushaf, serta badge informatif `114 Surah • 6.236 Ayat • X ayat dirujuk brosur`.
   - **Pengelompokan Bagian Visual:** Memisahkan daftar kitab menjadi grup jelas: **Al-Qur'an (Utama)** → **Kutubut Tis'ah** → **Kitab Mu'tabarah Lainnya** → **Sumber Belum Teridentifikasi** (di paling bawah dengan badge status rapi).
   - **Konsumsi API Baru Saat Online (`GET /api/hadist/kitab`):** Tidak menarik 7.000 item sekaligus, cukup ringkasan ringan (~2 KB) agar pembaruan instan dan hemat kuota.

2. **Detail Kategori `Al-Qur'an` Komplit + Note Brosur di Flutter (`KitabQuranDetailScreenV2` / mode khusus di [kitab_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_detail_screen_v2.dart)):**
   - Mengetuk kategori `Al-Qur'an` membuka **Indeks 114 Surah berurutan (1–114)** lengkap dengan jumlah **Note Brosur** yang merujuk masing-masing surah, ditambah search bar surah/ayat.
   - Saat memilih surah (atau mode baca berurutan Surah 1→114), seluruh **ayat Al-Qur'an komplit** dimuat urut dari tabel SQLite `ayat` (Arab + Latin + Terjemahan Kemenag) — bukan hanya ayat yang terpotong.
   - **Note Brosur Otomatis pada Ayat Terkait:** Ayat yang cocok dengan `hadits` bertipe `quran` (`quran_surah_id` & `quran_ayat_mulai..selesai` atau `nama_surat` + `no_ayat`) ditandai **highlight emerald + badge `"Dibahas di N Brosur"`**.
   - Di bawah ayat tersebut muncul kartu ringkas **Note Brosur** (Judul Brosur, Tahun/Edisi, Badge Kelompok/Tema, cuplikan catatan dalil) yang bisa langsung diketuk untuk membuka naskah asli [`DetailBrosurScreenV2`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/detail_brosur_screen_v2.dart).
   - Tersedia filter toggle: **Semua Ayat Komplit** (default) vs **Ayat yang Punya Note Brosur**.

3. **Integrasi Badge Note Brosur di Pembaca Al-Qur'an Utama ([detail_quran_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/detail_quran_screen_v2.dart#L486)):**
   - Saat pengguna membaca Al-Qur'an seperti biasa, lakukan query 1 kali per surah ke SQLite lokal `hadits` untuk memetakan ayat mana saja dalam surah aktif yang pernah dibahas di Brosur Ahad Pagi.
   - Tampilkan **pill kecil `"N Brosur MTA"`** di [`QuranAyatCard`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/detail_quran_screen_v2.dart#L486) pada ayat yang cocok; jika diketuk, muncul `BottomSheet` daftar brosur & link buka langsung ke `DetailBrosurScreenV2` — membuat aplikasi Qur'an & Brosur terasa menyatu (nilai tambah besar bagi jamaah!).

4. **Detail Kitab Hadits Lebih Komplit & Menarik ([kitab_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_detail_screen_v2.dart)):**
   - Menambahkan **filter chip Tema/Kelompok** berdampingan dengan **filter Juz** agar jamaah bisa menyaring hadits dalam satu kitab berdasarkan tema sekaligus terurut rapi `Juz → Halaman → Nomor Hadits`.
   - Kartu hadits dilengkapi badge **`Kelompok/Tema`**, **`Perawi Utama / Sahabat`**, **`Juz • Hal • No`** yang konsisten, serta daftar chip **Brosur Rujukan** di bagian bawah kartu.

### Fase 5 — Checklist Implementasi Flutter (Selesai)
- [x] **Query & Isolate Mapping SQLite ([database_helper.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart)):**
  - Memperbarui [`_buildKitabSummaryIsolate`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/database/database_helper.dart) agar selalu menaruh `Al-Qur'an` paling atas (`is_quran: true`) dan `Sumber Tidak Dikenal` paling bawah.
  - Menambahkan `getQuranSurahBrosurCounts()`, `getQuranBrosurNotesForSurah()`, serta helper Isolate (`_countQuranBrosursBySurahIsolate`, `_mapQuranNotesForSurahIsolate`) untuk memetakan `surah_id + nomor_ayat` (termasuk rentang ayat) ke catatan brosur lokal 100% offline.
- [x] **Update `BrosurScreenV2` Tab Kitab ([brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/brosur_screen_v2.dart)):**
  - Menampilkan Hero Card **`Al-Qur'anul Karim`** paling atas dengan navigasi ke [KitabQuranDetailScreenV2](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_quran_detail_screen_v2.dart).
- [x] **Tambah Tampilan Komplit Al-Qur'an + Note Brosur ([kitab_quran_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_quran_detail_screen_v2.dart) & [detail_quran_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/detail_quran_screen_v2.dart)):**
  - Layar `KitabQuranDetailScreenV2` menyajikan indeks 114 Surah + ayat komplit berurutan beserta Note Brosur dan filter toggle `Note Brosur`.
  - Menambahkan pill `"N Brosur MTA"` di [`QuranAyatCard`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/components/quran/quran_ayat_card.dart) dan BottomSheet brosur terkait di `DetailQuranScreenV2`.
- [x] **Perkaya Filter Kitab Hadits ([kitab_detail_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/kitab_detail_screen_v2.dart)):**
  - Menambahkan filter chip **Kelompok/Tema** (`_selectedTema`) berdampingan dengan filter Juz (`_selectedJuz`) serta diverifikasi lewat `flutter analyze` dan `flutter test`.

