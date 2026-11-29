# Skema Perbaikan Objek Download Offline di Flutter (Delta Sync & Anti-Download Berulang)

Dokumen ini merancang ulang arsitektur sinkronisasi dan pengunduhan data ke penyimpanan lokal SQLite (`pustaka.db`) pada aplikasi Flutter **Pustaka** agar **tidak mengunduh ulang data yang sudah ada**, cepat, hemat kuota, bisa dilanjutkan (*resumable*), dan **tidak membuat pengguna merasa selalu diminta download berulang-ulang**.

---

## 1. Audit Masalah Saat Ini (Penyebab Terasa Download Berulang)

Dari pemeriksaan kode pada [cache_helper_offline.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/utils/cache_helper_offline.dart), [update_brosur_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/update_brosur_screen_v2.dart), [initial_sync_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/initial_sync_screen_v2.dart), dan [home_screen_v2.dart](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/home_screen_v2.dart), ditemukan 7 penyebab utama:

1. **Hadits API diunduh ulang lewat 45 topik (`syncPopularHadistApiTopics`)**
   - Pengecekan `serverHadistTotal > offlineHadistCount` memicu pengunduhan ulang 45 request topik (`''`, `'bukhari'`, `'muslim'`, ..., `'fitnah'`).
   - Padahal request pertama (`''`) sudah menarik seluruh koleksi, dan 44 topik sisanya mengunduh ulang hadits yang sama berulang kali. Jika jumlah server dan lokal selisih 1 saja (atau ada baris terhapus/diedit), seluruh 45 langkah diulang dari 0%.
2. **`syncAllBrosurs` selalu memulai dari offset `0` tanpa cek slug lokal**
   - Saat sinkronisasi awal atau ulang, seluruh brosur beserta HTML `konten` diunduh dari awal tanpa melewati slug yang sudah tersimpan di SQLite.
3. **Unduhan pembaruan brosur berjalan serial 1-per-1 request & terkena batas 1.000 baris**
   - `update_brosur_screen_v2.dart` melakukan `.limit(1000)` saat cek daftar brosur (berisiko terpotong jika jumlah > 1.000), lalu mengunduh konten brosur satu per satu per `slug` (`for (var u in _updates)`). Bila terputus di tengah jalan atau ada ratusan brosur, terasa sangat lama.
4. **Bug tipe `last_notified_id` (`id is int`) pada kolom `brosur.id` bertipe `TEXT`**
   - Kolom `brosur.id` di Supabase bertipe `TEXT` (mis. `manual_...`). Kondisi `if (id is int && id > maxId)` selalu bernilai `false`, sehingga penanda brosur terakhir tidak pernah tersimpan.
5. **Pengecekan Al-Qur'an memakai 114 query loop terpisah**
   - Setiap cek update di Home / Update Screen melakukan loop `1..114` memanggil `getQuranDetailAsync(i)` satu per satu alih-alih 1 query SQL.
6. **Belum ada pelacakan `updated_at` / versi data yang diedit & dihapus**
   - Aplikasi hanya membandingkan jumlah total atau keberadaan `slug`, sehingga brosur/hadits yang **diedit** tidak ikut ter-update tanpa unduh ulang semua, sedangkan selisih akibat penghapusan di server dapat membuat aplikasi mengira data lokal selalu "kurang".
7. **Popup update muncul terlalu agresif untuk pembaruan kecil**
   - Sekalipun hanya ada 1–3 materi baru, pengguna langsung disuguhi prompt popup sinkronisasi besar seperti proses instalasi awal.

---

## 2. Prinsip Arsitektur Baru: *Once Full, Always Delta*

| Prinsip | Penjelasan |
| :--- | :--- |
| **1. Unduh Penuh 1x Saja** | Paket lengkap (Al-Qur'an, arsip brosur, dalil hadits) hanya diunduh satu kali saat awal memakai fitur offline. |
| **2. Delta Sync (`since`)** | Sinkronisasi berikutnya **hanya** mengambil baris baru atau yang berubah (`updated_at > last_sync_at`) serta daftar ID yang dihapus (`deleted`). |
| **3. Batch & Checkpoint (*Resumable*)** | Unduhan massal dilakukan per batch (50–100 item sekali request) dan langsung di-commit ke SQLite per batch. Jika terputus, proses berikutnya melanjutkan sisa yang belum ada (*zero repeat*). |
| **4. Silent Auto-Sync untuk Delta Kecil** | Jika data baru ≤ 20 item (misal terbitan mingguan), aplikasi mengunduh otomatis di latar belakang tanpa dialog modal yang mengganggu. |
| **5. Manifest Check Ringan dengan Cooldown** | Pengecekan ke server cukup 1 endpoint ringan (`GET /api/sync/manifest`) dengan jeda minimal 6 jam antar pengecekan otomatis (kecuali tombol *Reload* ditekan manual). |

---

## 3. Skema Perbaikan di Backend (Supabase & Next.js)

### A. Penambahan Kolom `updated_at` & Soft-Delete / Deletion Log
Agar sinkronisasi delta akurat untuk **data baru, editan, dan data yang dihapus**:
- Pastikan tabel `brosur`, `hadist_brosur`, `folders`, `kelompok_hadist`, dan `master_rawi` memiliki kolom:
  - `updated_at TIMESTAMPTZ DEFAULT NOW()` (dengan trigger `BEFORE UPDATE` otomatis).
- Tambahkan tabel ringan `public.sync_deletions` (atau kolom `deleted_at TIMESTAMPTZ`):
  - `id BIGSERIAL PRIMARY KEY`
  - `entity TEXT NOT NULL` (`'brosur'` | `'hadist_brosur'`)
  - `record_id TEXT NOT NULL`
  - `record_slug TEXT`
  - `deleted_at TIMESTAMPTZ DEFAULT NOW()`

### B. Dua Endpoint Sync Khusus Mobile

#### 1. `GET /api/sync/manifest` (Sangat Ringan < 1 KB)
Mengembalikan ringkasan status server dalam 1 panggilan HTTP:
```json
{
  "schema_version": 3,
  "brosur": {
    "total": 1542,
    "latest_updated_at": "2026-11-29T02:10:00Z"
  },
  "hadist": {
    "total": 4820,
    "latest_updated_at": "2026-11-29T02:15:00Z"
  },
  "master": {
    "folders_updated_at": "2026-11-25T10:00:00Z",
    "kelompok_updated_at": "2026-11-20T08:00:00Z",
    "rawi_updated_at": "2026-11-20T08:00:00Z"
  }
}
```
*Keuntungan:* Flutter cukup membandingkan `latest_updated_at` dan `total` lokal vs server dalam 1 request kecil — tidak perlu tarik ribuan slug berulang kali jika timestamp belum berubah.

#### 2. `GET /api/sync/delta` (Paginasi Cursor + Filter `since`)
Parameter:
- `type`: `'brosur'` | `'hadist'` | `'master'`
- `since`: ISO timestamp (`last_sync_at` lokal, opsional; kosong = full sync bertahap)
- `cursor`: ID terakhir untuk paginasi stabil (`keyset pagination`, lebih cepat & konsisten daripada `offset`)
- `limit`: default `100` (brosur) / `300` (hadits)

Response mengembalikan:
- `items`: hanya item yang `updated_at > since` (lengkap dengan `konten` untuk brosur atau objek relasi untuk hadits)
- `deleted`: daftar `id`/`slug` yang dihapus sejak `since`
- `next_cursor` & `has_more`
- `server_time`: timestamp server untuk disimpan sebagai cursor baru setelah batch selesai.

---

## 4. Skema Penyimpanan Lokal di Flutter (SQLite `pustaka.db` v3)

### A. Tabel Baru `sync_state`
Menyimpan status per objek download secara terpisah agar jelas progres & kursornya:

```sql
CREATE TABLE IF NOT EXISTS sync_state (
  module TEXT PRIMARY KEY,          -- 'quran' | 'brosur' | 'hadist' | 'master'
  last_synced_at TEXT,              -- ISO timestamp cursor server terakhir
  last_server_total INTEGER DEFAULT 0,
  last_checked_at TEXT,             -- Untuk cooldown cek otomatis (mis. 6 jam)
  is_initial_complete INTEGER DEFAULT 0, -- 1 jika unduh penuh awal sudah tuntas
  pending_cursor TEXT               -- Checkpoint jika unduhan terputus di tengah jalan
);
```

### B. Penambahan Metadata di Tabel Lokal
- **Tabel `brosur`**:
  - Tambah `updated_at_server TEXT` dan `has_full_content INTEGER DEFAULT 0` (membedakan daftar metadata tahun dengan brosur yang isi HTML-nya sudah terunduh penuh).
- **Tabel `hadits`**:
  - Tambah `updated_at_server TEXT` agar hadits yang disunting di `/admin/hadist` ikut diperbarui lokal saat delta sync.

---

## 5. Skema Download Per Objek (Tanpa Unduh Ulang)

### 1. Objek Al-Qur'an (Statis — Sekali Seumur Hidup)
- **Aturan:** Al-Qur'an (114 surah) sifatnya tetap.
- **Cek Kelengkapan (1 query, bukan 114x loop):**
  ```sql
  SELECT nomor_surah FROM ayat GROUP BY nomor_surah;
  ```
- Jika jumlah `DISTINCT nomor_surah == 114` dan daftar `surah` ada → tandai `sync_state('quran').is_initial_complete = 1`.
- **Selanjutnya tidak pernah dicek/diunduh lagi** kecuali pengguna menekan tombol *Perbaiki / Unduh Ulang Al-Qur'an*. Jika sempat terputus di surah ke-60, unduhan berikutnya otomatis mulai dari surah ke-61..114 saja.

### 2. Objek Brosur (Initial Batch + Delta `updated_at`)
- **Initial Sync (jika `is_initial_complete == 0`):**
  - Tarik per batch `100` brosur dari `/api/sync/delta?type=brosur&cursor=...&limit=100` (atau `.inFilter` batch ID yang belum punya `has_full_content = 1`).
  - Simpan batch ke SQLite + perbarui `pending_cursor`. Bila aplikasi ditutup/putus di tengah jalan, unduhan berikutnya membaca `pending_cursor` dan **langsung lanjut dari sisa yang belum masuk**.
- **Delta Sync Berikutnya (setelah `is_initial_complete == 1`):**
  - Panggil `GET /api/sync/delta?type=brosur&since=<last_synced_at>`.
  - Hanya brosur yang baru diterbitkan atau diubah yang dikirim server + hapus lokal bila ada di `deleted`.
  - Perbarui `last_synced_at = server_time` hanya setelah transaksi SQLite sukses.

### 3. Objek Hadits & Dalil Terparsing (`/api/hadist/items`)
- **Hapus pola lama 45 topik berulang (`syncPopularHadistApiTopics`).**
- **Initial Sync:**
  - Tarik seluruh baris `hadist_brosur` terpaginasi batch (`limit=500`, pakai `cursor` ID) dari `/api/sync/delta?type=hadist`, simpan langsung ke `hadits` + `hadits_fts` dalam satu transaksi per batch.
- **Delta Sync Berikutnya:**
  - Panggil `GET /api/sync/delta?type=hadist&since=<last_synced_at>`.
  - Jika server hanya bertambah 10 dalil dari 1 brosur baru Ahad ini, mobile hanya mengunduh **10 baris (~15 KB)** dalam `< 0,5 detik`!

### 4. Objek Master Pendukung (`folders`, `kelompok_hadist`, `master_rawi`)
- Ukurannya sangat kecil; cukup dibandingkan lewat `manifest.master.*_updated_at`. Hanya ditarik jika timestamp server lebih baru dari yang tersimpan di `sync_state` atau saat pull-to-refresh.

---

## 6. Desain UX agar User Tidak Merasa Download Berulang

| Situasi | Jumlah Perubahan | Perilaku UI yang Disarankan |
| :--- | :---: | :--- |
| **Setup Pertama Kali** | Ratusan/ribuan item | Tampilkan halaman/dialog progres 1x dengan persentase akurat, ukuran estimasi, dan fitur **Lanjutkan** bila terputus (*resumable*). |
| **Update Rutin Mingguan** | 1 – 20 brosur/dalil baru | **Silent Background Delta Sync:** langsung sinkron di background tanpa memunculkan popup konfirmasi atau modal blocking. Tampilkan banner/toast halus: *"3 materi terbaru siap dibaca offline"*. |
| **Sudah Lama Tidak Membuka App** | > 20 brosur/dalil baru | Tampilkan kartu info ringkas (non-blocking) dengan tombol **"Unduh 28 Pembaruan"** — dan hanya mengunduh 28 selisih tersebut, bukan ribuan data lama. |
| **Sudah Sinkron** | 0 perubahan | Jangan tampilkan popup/prompt apa pun; indikator di menu Pusat Database cukup menampilkan status hijau **"Semua Data Terkini"** + waktu sinkronisasi terakhir. |
| **Cooldown Otomatis** | - | Pengecekan manifest otomatis di background maksimal 1x setiap **6 jam** agar tidak terasa membebani setiap kali pindah tab/layar (tetap bisa dipaksa lewat tombol **Reload / Tarik ke Bawah**). |

---

## 7. Ringkasan Rencana Implementasi (Urutan Kerja)

1. **Backend Next.js & Supabase:**
   - Pastikan kolom `updated_at` (trigger auto-update) ada di `brosur` & `hadist_brosur` serta tabel `sync_deletions`.
   - Buat endpoint `/api/sync/manifest` dan `/api/sync/delta`.
2. **Database Lokal Flutter (`DatabaseHelper` v3):**
   - Tambah tabel `sync_state` dan kolom `updated_at_server` / `has_full_content`.
   - Ganti loop 114 surah Al-Qur'an menjadi 1 query `GROUP BY nomor_surah`.
   - Perbaiki penyimpanan ID `brosur` berbasis `TEXT` (hapus cek `id is int`).
3. **Engine Sync Baru (`OfflineSyncManager`):**
   - Gantikan `syncAllBrosurs` & `syncPopularHadistApiTopics` dengan delta + checkpoint batch resumable.
   - Pisahkan jalur **Silent Delta Sync** (≤ 20 item) vs **Manual Batch Sync Dialog** (> 20 item / setup awal).
4. **UI (`HomeScreenV2`, `UpdateBrosurScreenV2`, `InitialSyncScreenV2`):**
   - Tambahkan cooldown cek otomatis 6 jam + tampilan status per objek (`Al-Qur'an: Lengkap`, `Brosur: 1.540/1.542`, `Hadits: 4.820 Terkini`).
