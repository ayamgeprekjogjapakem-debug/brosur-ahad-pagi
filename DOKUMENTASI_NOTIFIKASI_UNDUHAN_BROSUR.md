# Dokumentasi Notifikasi Unduhan & Pembaruan Brosur (Next.js & Flutter)

Dokumen ini merangkum seluruh mekanisme notifikasi, indikator jumlah unduhan (seperti angka `402`), pesan toast/lokal, serta kode status HTTP yang berkaitan dengan proses **unduhan & pembaruan brosur** antara server Next.js dan aplikasi Flutter (`pustaka`).

---

## 1. Indikator Jumlah Pending (Contoh: `402 brosur baru belum diunduh`)
- **Lokasi:** `lib/screens_v2/components/update_data_card.dart` (baris 292) & `lib/screens_v2/home_screen_v2.dart`
- **Sumber Angka:** Berasal dari `summary.pendingBrosurs.length`, yaitu selisih antara daftar `brosur` di Supabase dengan data brosur yang sudah tersimpan lengkap (`has_full_content = 1` atau `konten_html` terisi) di SQLite lokal perangkat.
- **Perilaku Otomatis:**
  - Jika `pendingBrosurs` berjumlah **`<= 20` item** setelah setup awal selesai, `HomeScreenV2` menjalankan **Silent Background Delta Sync** tanpa memunculkan popup.
  - Jika jumlahnya lebih besar (misal `402`), aplikasi menampilkan kartu/popup **Pembaruan Data Tersedia** beserta estimasi ukuran unduhan dan persentase kelengkapan.

---

## 2. Notifikasi Push (FCM dari Next.js ke Flutter)

Diterima oleh `NotificationService` (`lib/services/notification_service.dart`) melalui 2 topik utama:

| Topik FCM | Screen Target | Pemicu di Next.js | Isi Notifikasi & Aksi saat Diketuk |
|---|---|---|---|
| `brosur_baru` | `detail_brosur` | Tambah brosur baru (`/admin/data-brosur/new`, `/dashboard/data/create`) | **"📖 Brosur Baru: {judul}"** — Membuka langsung `DetailBrosurScreenV2(slug)`. |
| `hadits_update` | `update_brosur` | `sendHadistSyncPushNotification()` (`utils/hadistPushNotif.ts`) | Membuka `UpdateBrosurScreenV2` untuk mengunduh pembaruan offline. |

### Varian Pesan pada Topik `hadits_update` (`change_kind`)
1. **`extract`:**
   - Judul: `📚 Pembaruan Dalil & Hadits Tersedia`
   - Isi: `{itemCount} dalil baru dari {brosurCount} brosur siap diunduh untuk mode offline.`
2. **`adjust`:**
   - Judul: `🔄 Penyesuaian Data Dalil & Kitab`
   - Isi: `{itemCount} data dalil / kitab telah disesuaikan ulang. Ketuk untuk sinkronisasi pembaruan offline.`
3. **`delete`:**
   - Judul: `🗑️ Pembersihan & Pembaruan Dalil`
   - Isi: `{itemCount} data dalil dihapus/dibersihkan di server. Ketuk untuk sinkronkan database offline.`

---

## 3. Notifikasi Sistem Lokal & Toast In-App di Flutter

### A. Notifikasi Sistem Lokal (`HomeScreenV2`)
- **Lokasi:** `lib/screens_v2/home_screen_v2.dart` (baris 380–418)
- Ketika setup awal sudah selesai dan ditemukan brosur baru yang belum pernah dinotifikasikan (`last_notified_slugs` di Hive), aplikasi memunculkan maksimal **3 notifikasi sistem lokal**:
  - `NotificationService.showBrosurNotification(...)` → **"📖 Brosur Baru: {judul}"**

### B. Toast / SnackBar Status di `UpdateBrosurScreenV2`
- **Lokasi:** `lib/screens_v2/update_brosur_screen_v2.dart`
- **Gate Tahap 1 (Al-Qur'an):** `Tahap 1 (Al-Qur'an 114 Surah) harus selesai terlebih dahulu sebelum mengunduh Brosur.`
- **Unduh Satuan Berhasil:** `Brosur "$judul" berhasil disimpan offline.`
- **Unduh Batch Berhasil:** `$count brosur berhasil disimpan ke database offline!`
- **Database Lengkap:** `Alhamdulillah, semua database (Brosur, Hadits, & Al-Qur'an) sudah lengkap & 100% offline.`
- **Error Unduhan:** `Gagal mengunduh "$judul": $e` / `Terjadi kesalahan unduh brosur: $e`

---

## 4. Kode Status HTTP Terkait Notifikasi & Sinkronisasi Server

| Kode / Status | Endpoint | Arti & Penanganan |
|---|---|---|
| `200` (`mode: 'live'`) | `/api/notifications/send` | Push notifikasi FCM berhasil terkirim ke perangkat Flutter. |
| `200` (`mode: 'simulated'`) | `/api/notifications/send` | Endpoint berhasil, tetapi kredensial Firebase Service Account belum disetel. |
| `400` | `/api/notifications/send` | Judul atau isi notifikasi kosong. |
| `401` | `/api/notifications/send` | Pengirim belum login di dashboard/admin. |
| `403` | `/api/notifications/send` | Akun tidak memiliki role `admin` atau `super-admin`. |
| `402` / `422` | `/api/hadist/generate-ai` | Kuota/budget AI provider (SumoPod/OpenRouter) habis (`ExceededBudget`). |
| `500` | `/api/notifications/send` | Kesalahan internal server / gagal memanggil FCM API. |
