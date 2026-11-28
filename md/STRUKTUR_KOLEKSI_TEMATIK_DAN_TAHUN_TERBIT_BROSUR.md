# Struktur Data Koleksi Tematik & Tahun Terbit Brosur (Multi-Tema & Multi-Tahun)

Dokumen ini menjelaskan arsitektur relasi antara **Koleksi Tematik (`folders`)**, **Tahun Terbit (`brosur.tahun`)**, dan **Naskah Brosur (`brosur`)**, khususnya ketika **satu tema terbit di tahun yang berbeda-beda** atau **satu tahun memuat berbagai tema berbeda**.

---

## 1. Prinsip Utama Struktur Data

Di database (`supabase/init.sql`), **Koleksi Tematik (`folders`)** dan **Tahun Terbit (`brosur.tahun`)** adalah **dua dimensi yang saling bebas (orthogonal)** dan bertemu di tabel `brosur`:

- **`folders` (Koleksi Tematik):** Berisi daftar tema besar tanpa kolom `tahun` (misalnya *Thaharah*, *Shalat*, *Puasa Ramadhan*, *Aqidah*, *Brosur Ahad Pagi*).
- **`brosur` (Naskah Edisi):** Setiap edisi brosur memiliki **1 `folder_id`** (mengacu ke tema) dan **1 `tahun`** (tahun terbit edisi tersebut).

```mermaid
erDiagram
    FOLDERS ||--o{ BROSUR : "1 tema punya banyak edisi lintas tahun"
    BROSUR ||--o{ HADIST_BROSUR : "1 edisi punya banyak dalil"

    FOLDERS {
        uuid id PK
        text slug UK
        text name
        text description
    }

    BROSUR {
        text id PK
        uuid folder_id FK "Koleksi Tematik"
        integer tahun "Tahun Terbit (bebas per edisi)"
        text judul
        text slug
        text konten
        text teks_bersih
    }
```

### Apa Artinya Secara Praktis?
1. **Satu Tema Boleh Punya Banyak Tahun Terbit:**  
   Misalnya tema **Thaharah** bisa berisi:
   - *Thaharah (ke-1)* — Tahun **1998**
   - *Thaharah (ke-5)* — Tahun **2010**
   - *Thaharah (ke-13)* — Tahun **2026**
   Semuanya tetap tergabung dalam **1 Koleksi Tematik yang sama (`Thaharah`)**, tidak perlu membuat folder terpisah seperti `"Thaharah 1998"` dan `"Thaharah 2026"`.
2. **Satu Tahun Boleh Punya Banyak Tema Berbeda:**  
   Misalnya di tahun **2026**, bisa ada edisi dari tema **Thaharah**, **Puasa**, **Zakat**, dan **Muamalah**.

---

## 2. Contoh Struktur Data di Database

### Tabel `public.folders` (Master Koleksi Tematik)
| `id` | `slug` | `name` |
| :--- | :--- | :--- |
| `uuid-1` | `thaharah` | Thaharah |
| `uuid-2` | `puasa-ramadhan` | Puasa Ramadhan |
| `uuid-3` | `muamalah` | Muamalah |

### Tabel `public.brosur` (Setiap Edisi Punya Tema + Tahun Sendiri)
| `id` | `folder_id` | `tahun` | `judul` | `slug` |
| :--- | :--- | :---: | :--- | :--- |
| `20020106_THAHARAH_1` | `uuid-1` (Thaharah) | **2002** | Thaharah (ke-1) | `BAP-(Brosur-Ahad-Pagi)-2002-thaharah-ke-1` |
| `20260405_THAHARAH_13` | `uuid-1` (Thaharah) | **2026** | Thaharah (ke-13) | `BAP-(Brosur-Ahad-Pagi)-2026-thaharah-ke-13` |
| `20260301_PUASA_1` | `uuid-2` (Puasa Ramadhan) | **2026** | Keutamaan Puasa | `BAP-(Brosur-Ahad-Pagi)-2026-keutamaan-puasa` |
| `20180909_MUAMALAH_4` | `uuid-3` (Muamalah) | **2018** | Adab Jual Beli | `BAP-(Brosur-Ahad-Pagi)-2018-adab-jual-beli` |

> **Kesimpulan:** Dengan model ini, brosur seri bersambung (misalnya Seri *Thaharah* yang terbit lintas tahun 2002 → 2026) **tidak terpecah** di menu Koleksi Tematik, namun tetap bisa difilter per tahun di menu Tahun Terbit.

---

## 3. Cara Penamaan Slug & ID agar Konsisten Saat Lintas Tahun

Karena satu tema bisa memiliki judul mirip di tahun berbeda (misalnya `"Pendahuluan"` di tahun 2005 dan `"Pendahuluan"` di tahun 2026), pastikan format slug selalu menyertakan **tahun**:

```text
Format Slug Standar:
BAP-(Brosur-Ahad-Pagi)-{tahun}-{slug-judul}

Contoh:
- /bap/2005/BAP-(Brosur-Ahad-Pagi)-2005-pendahuluan
- /bap/2026/BAP-(Brosur-Ahad-Pagi)-2026-pendahuluan
```

Di halaman `/admin/data-brosur/new`, slug sudah otomatis terbentuk dari **Tahun Terbit + Judul Brosur** sehingga aman dari bentrok antartahun.

---

## 4. Pola Query Data (Web Admin, Publik, & Flutter)

### A. Tampilkan Semua Brosur dalam 1 Tema (Lintas Tahun)
```sql
SELECT id, judul, tahun, slug
FROM public.brosur
WHERE folder_id = 'uuid-1'
ORDER BY tahun DESC, created_at DESC;
```
*Hasil:* Menampilkan *Thaharah (ke-13)* [2026] di atas, diikuti *Thaharah (ke-1)* [2002].

### B. Tampilkan Daftar Tahun yang Dimiliki oleh 1 Tema Tertentu
```sql
SELECT tahun, COUNT(*) AS jumlah_brosur
FROM public.brosur
WHERE folder_id = 'uuid-1'
GROUP BY tahun
ORDER BY tahun DESC;
```
*Berguna jika di form `/admin/data-brosur/new` atau halaman pembaca ingin menampilkan ringkasan: `"Koleksi Thaharah sudah memiliki edisi di tahun: 2026 (4), 2012 (8), 2002 (12)"`.*

### C. Tampilkan Semua Brosur pada 1 Tahun (Semua Tema)
```sql
SELECT b.id, b.judul, b.tahun, f.name AS nama_tema
FROM public.brosur b
LEFT JOIN public.folders f ON f.id = b.folder_id
WHERE b.tahun = 2026
ORDER BY b.created_at DESC;
```

### D. Filter Gabungan (Tema + Tahun Spesifik)
```sql
SELECT id, judul, tahun, slug
FROM public.brosur
WHERE folder_id = 'uuid-1'
  AND tahun = 2026
ORDER BY created_at DESC;
```

---

## 5. Alur Input di `/admin/data-brosur/new`

Di [app/admin/data-brosur/new/page.tsx](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/new/page.tsx), urutan pengisian sudah dibuat mengikuti hierarki ini:

1. **Langkah 1 — Pilih Koleksi Tematik (`folder_id`):**  
   Admin menentukan dulu tema besarnya (atau klik **+ Koleksi Baru**).
2. **Langkah 2 — Pilih Tahun Terbit (`tahun`):**  
   Admin memilih tahun terbit aktual edisi brosur tersebut (bebas tahun berapa saja, tidak harus sama dengan edisi lain dalam tema yang sama).
3. **Langkah 3 — Isi Judul Brosur (`judul`):**  
   Judul edisi (misal `Thaharah Ke-13`) yang otomatis menghasilkan `slug` unik dengan format `BAP-(Brosur-Ahad-Pagi)-{tahun}-{judul}`.

---

## 6. Rekomendasi Optimasi Tambahan (Opsional Jika Diperlukan)

Jika nanti jumlah brosur per tema makin banyak dan admin sering menginput seri bersambung lintas tahun, 3 peningkatan kecil berikut sangat mudah ditambahkan:

1. **Info Rekap Tahun Otomatis saat Memilih Koleksi di `/admin/data-brosur/new`:**  
   Begitu admin memilih Koleksi Tematik (misal *Thaharah*), di bawah dropdown langsung muncul info kecil:  
   *"Riwayat tahun koleksi ini: 2026 (5 edisi), 2025 (12 edisi) — Edisi terakhir: Thaharah Ke-12"*.  
   → Membantu admin melihat nomor seri terakhir sebelum mengetik Judul Brosur.
2. **Tambah Kolom Opsional `nomor_edisi` / `urutan_seri` di Tabel `brosur`:**  
   Jika 1 tema punya `Thaharah Ke-1` (2025) sampai `Thaharah Ke-15` (2026), pengurutan berdasarkan `tahun ASC, nomor_edisi ASC` akan selalu rapi meski ada dua edisi terbit di tahun yang sama.
3. **Unique Index `(tahun, slug)` di Database:**  
   Mencegah duplikasi slug dalam tahun yang sama, sementara judul/slug yang sama masih diizinkan jika tahunnya berbeda.
