# Analisis & Rencana Notifikasi pada Popup AI Generator (`/admin/data-brosur/kategori/tahun`)

Komponen terkait: `app/admin/data-brosur/components/CategoryGeneratePipModal.tsx`

---

## 1. Status Saat Ini
Saat ini, **Popup & PiP AI Generator** di `/admin/data-brosur/kategori/tahun` **belum memiliki notifikasi eksternal**:
- **Di dalam Popup / PiP**: Hanya menampilkan status progress, jumlah brosur & dalil tersimpan, serta banner error bila kuota AI habis.
- **Snackbar UI (`showSnackbar`)**: **Belum ada** notifikasi toast/snackbar saat proses selesai, dihentikan, atau gagal (padahal di `generate/page.tsx` dan design system sudah memakai `@/utils/snackbar`).
- **Push Notifikasi Unduhan Flutter (`sendHadistUpdatePushNotification`)**: **Belum ada** opsi & pemanggilan push notification ke pengguna Flutter setelah dalil baru tersimpan (berbeda dengan halaman Super Admin `/dashboard/hadist/generate` yang memiliki checkbox *Notif Unduhan Flutter* dan memanggil `sendHadistUpdatePushNotification(totalSavedBrosurs, totalSavedDalils)`).

---

## 2. Rencana Penambahan Notifikasi

1. **Snackbar Notifikasi UI (Top-Right via `@/utils/snackbar`)**:
   - **Selesai normal (`savedDalils > 0`)**: tampilkan snackbar sukses: `"Ekstraksi <Kategori> selesai: <savedBrosurs> brosur (<savedDalils> dalil) tersimpan."`
   - **Dihentikan pengguna / kuota habis dengan hasil parsial**: tampilkan snackbar info/warning: `"Proses dihentikan. <savedBrosurs> brosur yang sudah diekstrak tetap tersimpan di database."`
   - **Gagal / error**: tampilkan snackbar error dengan pesan ringkas yang ramah pengguna.

2. **Push Notifikasi Unduhan Flutter (`sendHadistUpdatePushNotification`) — Opsional via Toggle**:
   - Tambahkan checkbox **`Notif Unduhan Flutter`** (default aktif `true`, sama seperti Super Admin) di area opsi Popup sebelum mulai.
   - Setelah proses selesai (atau terhenti dengan `savedDalils > 0`), jika checkbox aktif, panggil `sendHadistUpdatePushNotification(savedBrosurs, savedDalils)` dan tampilkan ringkasan status pengiriman notifikasi (terkirim / simulasi) di dalam Popup.

---

## 3. Checklist Implementasi
- [x] Tambahkan `showSnackbar(...)` di `CategoryGeneratePipModal.tsx` untuk kondisi selesai, dihentikan, dan error.
- [x] Tambahkan toggle **`Notif Unduhan Flutter`** dan panggil `sendHadistSyncPushNotification(...)` saat `savedDalils > 0`.
- [x] Tambahkan **auto-reload tabel** (setiap 5 brosur tersimpan + saat selesai/berhenti) serta **verifikasi langsung ke tabel `hadist_brosur`** di Supabase (`dbVerifiedCount`).
- [x] Verifikasi dengan `npx tsc --noEmit` (exit code `0`).
