# Laporan Audit Brosur yang Belum Terparsing Per-Hadist

Laporan ini merangkum hasil pengecekan langsung terhadap tabel `brosur` dan `hadist_brosur` di database Supabase untuk halaman `/admin/data-brosur/kategori/tahun`.

---

## 1. Ringkasan Global

| Metrik | Jumlah | Persentase |
|---|---:|---:|
| **Total Brosur di Database** | **1.551** | 100% |
| **Sudah Terparsing (`>= 1` dalil)** | **1.269** | 81,8% |
| **Belum Terparsing (`0` dalil)** | **282** | 18,2% |
| **Total Dalil Tertanam (`hadist_brosur`)** | **25.433** | — |

> **Kesiapan Naskah:** Dari **282 brosur** yang belum terparsing, hanya **1 brosur** yang `teks_bersih`-nya kosong/sangat pendek (`< 50` karakter). Sebanyak **281 brosur lainnya** memiliki teks naskah utuh (ribuan hingga puluhan ribu karakter) dan siap diekstrak.

---

## 2. Rincian Tahun yang Memiliki Brosur Belum Terparsing (16 Tahun)

| Tahun | Total Brosur | Sudah Terparsing | Belum Terparsing | Dalil Tertanam | Status |
|---|---:|---:|---:|---:|---|
| **2001** | 52 | 0 | **52** | 0 | Belum diparsing sama sekali |
| **2002** | 50 | 0 | **50** | 0 | Belum diparsing sama sekali |
| **2003** | 50 | 0 | **50** | 0 | Belum diparsing sama sekali |
| **2004** | 49 | 0 | **49** | 0 | Belum diparsing sama sekali |
| **2011** | 46 | 12 | **34** | 158 | Parsial (26,1%) |
| **2005** | 49 | 25 | **24** | 550 | Parsial (51,0%) |
| **2012** | 50 | 44 | **6** | 817 | Hampir selesai (88,0%) |
| **1952** | 26 | 22 | **4** | 222 | Hampir selesai (84,6%) |
| **1995** | 24 | 21 | **3** | 286 | Hampir selesai (87,5%) |
| **1951** | 8 | 5 | **3** | 5 | Parsial (62,5%) |
| **1997** | 51 | 49 | **2** | 878 | Hampir selesai (96,1%) |
| **2000** | 53 | 52 | **1** | 1.014 | Tinggal 1 brosur |
| **2006** | 51 | 50 | **1** | 1.136 | Tinggal 1 brosur |
| **2010** | 51 | 50 | **1** | 946 | Tinggal 1 brosur |
| **2013** | 51 | 50 | **1** | 1.037 | Tinggal 1 brosur |
| **2015** | 52 | 51 | **1** | 884 | Tinggal 1 brosur |
| **Total (16 Tahun)** | **683** | **401** | **282** | **7.957** | — |

*(Catatan: Seluruh tahun lainnya di luar 16 tahun di atas sudah terparsing 100%.)*

---

## 3. Prioritas Eksekusi di `/admin/data-brosur/kategori/tahun`

1. **Prioritas Cepat (Sisa 1–6 brosur):** Tahun `2000`, `2006`, `2010`, `2013`, `2015` (masing-masing 1 brosur), `1997` (2), `1951` (3), `1995` (3), `1952` (4), dan `2012` (6) — total **23 brosur** bisa diselesaikan cepat untuk melengkapi tahun-tahun tersebut menjadi 100%.
2. **Prioritas Menengah (Parsial):** Tahun `2005` (**24 brosur**) dan `2011` (**34 brosur**).
3. **Prioritas Besar (0% Terparsing):** Tahun `2001` (**52**), `2002` (**50**), `2003` (**50**), dan `2004` (**49**) — total **201 brosur** yang belum diekstrak sama sekali.

---

## 4. Rencana Parsing ke Database Per-Hadist & Normalisasi `$1` → `:`

### A. Apakah 282 Brosur Bisa Diparsing ke Database Per-Hadist?
**Bisa.** Dari **282 brosur** yang belum terparsing, **281 brosur** memiliki naskah `teks_bersih` yang lengkap sehingga siap diekstrak ke tabel `hadist_brosur`.

Dua cara eksekusi yang tersedia:
1. **Via UI Admin (`/admin/data-brosur/kategori/tahun`):**
   - Pilih tahun target (disarankan mulai dari tahun yang tinggal 1–6 brosur, lalu 2005, 2011, dan 2001–2004) dan jalankan **AI Generator (PiP Progress)** yang memanggil `POST /api/hadist/generate-ai`.
   - Setiap brosur yang selesai otomatis tersimpan ke `hadist_brosur` (aman jika terhenti di tengah proses).
2. **Via Skrip Batch Server/CLI (Opsional untuk 201 brosur tahun 2001–2004):**
   - Menjalankan antrean otomatis untuk daftar `brosur_id` yang belum memiliki baris di `hadist_brosur` dengan jeda aman (*rate-limit friendly*) agar seluruh 281 brosur selesai tanpa harus menunggu tab browser tetap terbuka.

### B. Audit & Penanganan Teks `$1` → `:`
Dari pengecekan langsung ke database Supabase saat ini:
- **`hadist_brosur`** (`terjemahan`, `kutipan_arab`, `perawi_sumber`, `catatan`): **`0` baris** mengandung `$1` maupun karakter `$`.
- **`brosur`** (`teks_bersih`, `konten`): **`0` baris** mengandung `$1` maupun karakter `$`.

Untuk pencegahan saat proses parsing 281 brosur berikutnya:
1. **Sanitasi Otomatis di Pipeline Parsing (`app/api/hadist/generate-ai/route.ts`):**
   - Tambahkan normalisasi `.replace(/\$1/g, ':')` pada hasil ekstraksi (`terjemahan`, `perawi_sumber`, `catatan`) sebelum disimpan ke `hadist_brosur`.
2. **Query Pengaman SQL (Jika ditemukan di masa depan):**
   ```sql
   UPDATE hadist_brosur
   SET
     terjemahan = REPLACE(terjemahan, '$1', ':'),
     perawi_sumber = REPLACE(perawi_sumber, '$1', ':'),
     catatan = REPLACE(catatan, '$1', ':')
   WHERE terjemahan LIKE '%$1%'
      OR perawi_sumber LIKE '%$1%'
      OR catatan LIKE '%$1%';
   ```

