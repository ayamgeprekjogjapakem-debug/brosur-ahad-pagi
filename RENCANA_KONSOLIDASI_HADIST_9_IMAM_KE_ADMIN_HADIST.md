# Rencana Konsolidasi `/admin/hadist-9-imam` ke `/admin/hadist`

Dokumen ini merangkum alasan penggabungan serta langkah eksekusi untuk menyatukan halaman `/admin/hadist-9-imam` ke dalam ekosistem `/admin/hadist` agar tidak terjadi duplikasi menu dan sumber data.

---

## 1. Mengapa Keduanya Sama?

| Aspek | `/admin/hadist-9-imam` | `/admin/hadist` & `/admin/hadist/kitab` |
|---|---|---|
| **Tabel Sumber Utama** | `hadist_brosur` (hasil ekstraksi brosur) | `hadist_brosur` (hasil ekstraksi brosur) |
| **API Backend** | `/api/hadist/kitab` & `/api/hadist/kitab/[slug]` | `/api/hadist/kitab` & `/api/hadist/kitab/[slug]` |
| **Cakupan Data** | Hanya 9 kitab Kutubut Tis'ah (`13.600` baris dari `hadist_brosur`) | Seluruh `25.432` baris `hadist_brosur` (9 Imam, Al-Qur'an, dan kitab lainnya) |
| **Kondisi `hadist_chm`** | `0` baris (kosong) | Tidak bergantung pada `hadist_chm` |

Karena sumber datanya sama persis (`hadist_brosur`) dan `hadist_chm` kosong (`0` baris), memiliki dua menu terpisah untuk data yang sama di sidebar admin menyebabkan **tumpang tindih navigasi**.

---

## 2. Rencana Eksekusi

### Langkah 1: Rapikan Sidebar Admin (`app/admin/components/AdminSidebar.tsx`)
Hapus item `{ name: 'Hadist 9 Imam', href: '/admin/hadist-9-imam', icon: Library }` dari grup **`HADIST & DALIL`**, sehingga hanya menyisakan 4 menu yang jelas fungsinya:
1. **Hadist Sumber Brosur** (`/admin/hadist`) — daftar & pencarian seluruh dalil dari brosur.
2. **Kitab & Sumber** (`/admin/hadist/kitab`) — direktori kitab (termasuk 9 Imam / Kutubut Tis'ah, Al-Qur'an, dan kitab lainnya).
3. **Kelompok Tema** (`/admin/hadist/kelompok`) — pengelompokan tematik.
4. **Sahabat / Perawi** (`/admin/hadist/sahabat`) — daftar perawi tingkat pertama.

### Langkah 2: Redirect Route Lama `/admin/hadist-9-imam`
Agar tautan lama atau bookmark tidak menghasilkan error `404`:
- Ubah `app/admin/hadist-9-imam/page.tsx` menjadi redirect ke `/admin/hadist/kitab` (atau `/admin/hadist`).
- Ubah `app/admin/hadist-9-imam/[slug]/page.tsx` menjadi redirect ke `/admin/hadist/kitab/[slug]` (dengan pemetaan slug panjang seperti `shahih-bukhari` → `bukhari`).

### Langkah 3: Bersihkan `AdminHeader.tsx`
- Hapus kondisi `if (path.startsWith('/admin/hadist-9-imam')) return 'Hadist 9 Imam';` pada `app/admin/components/AdminHeader.tsx` jika route sudah diarahkan penuh ke `/admin/hadist`.

### Langkah 4: Manfaat yang Tetap Terjaga
- Optimasi **SQL pagination** dan **backfill `no_hadist_num`** yang sudah diterapkan di `GET /api/hadist/kitab/[slug]` tetap aktif dan langsung mempercepat halaman `/admin/hadist/kitab/[slug]`.
