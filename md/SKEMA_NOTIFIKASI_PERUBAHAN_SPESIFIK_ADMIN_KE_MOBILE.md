# Skema Notifikasi Perubahan Spesifik (Admin & Super-Admin Web → Mobile Flutter)

Dokumen ini menganalisis kelayakan dan merancang arsitektur agar **setiap kali ada proses editing di Web Admin (`/admin`) maupun Super-Admin (`/dashboard`), sistem otomatis mencatat perubahan tersebut dan mengirimkan notifikasi + pembaruan data ke Mobile Flutter hanya untuk bagian yang diubah saja** (tanpa membanjiri user dan tanpa mengunduh ulang seluruh database lokal).

---

## 1. Kesimpulan Singkat: Apakah Bisa?

**Ya, sangat bisa — dan fondasi utamanya sudah tersedia di kedua aplikasi:**

1. **Infrastruktur Push Notification sudah ada:**
   - Web Next.js sudah memiliki [`utils/fcm.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/utils/fcm.ts) (`sendPushNotification` via FCM HTTP v1 API) dan [`app/api/notifications/send/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/notifications/send/route.ts) yang mendukung `role: 'admin'` maupun `'super-admin'`.
   - Mobile Flutter sudah memakai `firebase_core`, `firebase_messaging`, `flutter_local_notifications` di [`notification_service.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/notification_service.dart) dan sudah otomatis subscribe ke topik:
     - `semua_pengguna`
     - `brosur_baru`
     - `hadits_update`
     - `kajian_info`
2. **Infrastruktur Delta Offline Sync sudah terpasang:**
   - Migrasi `updated_at` & `sync_deletions` ([`20261129000007_offline_delta_sync.sql`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/supabase/migrations/20261129000007_offline_delta_sync.sql)), `/api/sync/manifest`, `/api/sync/delta`, serta [`OfflineSyncManager`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart) di Flutter sudah siap melakukan pembaruan parsial per item/per perubahan.

---

## 2. Kondisi & Celah Saat Ini (Gap Analysis)

| Area | Kondisi Saat Ini | Celah yang Ditemukan |
| :--- | :--- | :--- |
| **Admin Tambah Brosur** | [`app/admin/data-brosur/new/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/new/page.tsx) memanggil `POST /api/notifications/send` saat `sendPushNotif` aktif. | Baru berjalan untuk **buat brosur baru** di Admin; belum untuk mode **edit** dan belum ada di Super-Admin create/edit. |
| **Admin & Super-Admin Edit Brosur** | [`app/admin/data-brosur/edit/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/edit/[id]/page.tsx) dan [`app/dashboard/data/edit/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/data/edit/[id]/page.tsx) langsung melakukan `.from('brosur').update(...)` ke Supabase. | Tidak ada pencatatan ringkasan perubahan (`changed_fields`) dan tidak memicu notifikasi ke mobile. |
| **Edit Hadits, Kelompok, Rawi, Quran** | Edit dilakukan melalui [`app/dashboard/hadist/analisis/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/analisis/[id]/page.tsx), `PUT` [`app/api/hadist/items/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts), `PUT` `/api/hadist/kelompok`, `PUT` `/api/hadist/rawi`, dan `/api/quran/apply`. | Semua mutasi ini belum memancarkan event notifikasi perubahan ke mobile. |
| **Inbox Notifikasi Mobile** | [`notification_service.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/notification_service.dart) baru menarik riwayat remote dari `PengumumanService` (`syncRemoteAnnouncements()`). Notifikasi brosur baru hanya dibuat lokal oleh polling di `home_screen_v2.dart` atau saat FCM foreground/tap. | Jika admin **mengedit** hadits/brosur atau HP sedang offline saat FCM dikirim, notifikasi perubahan tidak masuk ke [`NotificationScreenV2`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/notification_screen_v2.dart) sebagai item perubahan yang terstruktur. |
| **Deep-Link & Refresh Bagian Tertentu** | `_handleNotificationRoute()` baru menavigasi `pengumuman` dan `detail_brosur`. | Belum ada route handler untuk `detail_hadits`, `detail_quran`, `koleksi`, serta belum otomatis men-sync **1 item spesifik itu saja** ke SQLite saat notifikasi diterima/diketuk. |
| **FCM Live Env** | Di [`utils/fcm.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/utils/fcm.ts), jika `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, atau `FIREBASE_PRIVATE_KEY` belum diisi, sistem masuk mode `'simulated'`. | Perlu dipastikan env Firebase production aktif **plus** fallback feed API (`/api/notifications/feed`) agar user tetap menerima tanda perubahan di in-app bell meski tanpa FCM. |

---

## 3. Prinsip Desain: "Hanya Bagian Itu Saja yang Dapat Notifikasi & Update"

Agar pengalaman admin dan jamaah (pengguna mobile) rapi, presisi, dan tidak spam:

1. **Targeted Event per Entitas (`entity_type` + `entity_id`):**
   - Jika Super-Admin mengedit **1 Hadits** (`id = H-102`), notifikasi hanya menunjuk ke Hadits `H-102` (beserta info field yang berubah, misal *Terjemahan & Status Verifikasi*), lalu saat diklik di HP langsung membuka detail Hadits `H-102` dengan isi terbaru.
   - Jika Admin mengedit **1 Brosur** (`BAP-2025-11`), hanya brosur itu yang ditandai *"Diperbarui"* di daftar notifikasi dan di-refresh 1 baris saja di SQLite lokal HP.
   - Jika Admin mengedit **1 Surah Al-Qur'an** lewat `/api/quran/apply`, hanya surah tersebut yang diperbarui di SQLite dan mendapat notifikasi.

2. **Debouncing / Coalescing Saat Editing Beruntun (Anti-Spam):**
   - Admin sering menyimpan perubahan berkali-kali dalam 1–3 menit pada item yang sama (merapikan harakat, spasi HTML, atau typo).
   - Gunakan `coalesce_key = "<entity_type>:<entity_id>"` dengan aturan:
     - **In-App Inbox Feed (`content_change_events`):** Memakai `upsert` / penggabungan per hari atau jendela waktu pada entitas yang sama agar riwayat notifikasi user hanya menampilkan **1 kartu terbaru** untuk item tersebut, bukan 5 duplikat.
     - **Push Notification (FCM):** Beri jeda cooldown/debounce (misalnya **2–5 menit** untuk item yang sama) *atau* sediakan 3 opsi jelas di form edit Admin & Super-Admin:
       1. `Simpan tanpa notifikasi` (untuk typo kecil / draft internal)
       2. `Simpan & Catat di Notifikasi Aplikasi` *(default untuk edit minor — masuk lonceng/tab notifikasi tanpa membunyikan HP semua orang)*
       3. `Simpan & Kirim Push Notification HP` *(untuk revisi isi/dalil penting yang perlu segera diketahui user)*

3. **Perlindungan Operasi Massal (Bulk Guard):**
   - Saat proses generator hadits massal ([`/api/hadist/generate-from-brosur`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/generate-from-brosur/route.ts) atau [`/api/hadist/generate-ai`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/generate-ai/route.ts)) memasukkan puluhan hadits sekaligus, sistem **dilarang** mengirim push satu per satu.
   - Operasi batch harus digabung menjadi **1 ringkasan** (misal *"24 Hadits baru dari Brosur X berhasil ditambahkan"* ke topik `hadits_update`) atau mode `silent_sync` (cukup ditangani oleh `/api/sync/delta`).

---

## 4. Rancangan Teknis End-to-End

### A. Lapisan Database Supabase (`content_change_events`)

Tambahkan tabel baru di migrasi berikutnya untuk mencatat perubahan spesifik lintas modul:

```sql
CREATE TABLE IF NOT EXISTS public.content_change_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('brosur', 'hadist', 'quran', 'koleksi', 'kelompok', 'pengumuman')),
  entity_id TEXT NOT NULL,
  entity_slug TEXT,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  title TEXT NOT NULL,
  change_summary TEXT NOT NULL,
  changed_fields TEXT[] DEFAULT '{}',
  target_screen TEXT NOT NULL, -- 'detail_brosur' | 'detail_hadits' | 'detail_quran' | 'detail_koleksi'
  topic TEXT NOT NULL DEFAULT 'semua_pengguna', -- 'brosur_baru' | 'hadits_update' | 'semua_pengguna'
  notify_mode TEXT NOT NULL DEFAULT 'inbox_only' CHECK (notify_mode IN ('push_and_inbox', 'inbox_only', 'silent')),
  actor_id UUID,
  actor_role TEXT CHECK (actor_role IN ('admin', 'super-admin', 'system')),
  actor_name TEXT,
  coalesce_key TEXT NOT NULL,
  fcm_status TEXT DEFAULT 'pending', -- 'sent' | 'simulated' | 'skipped' | 'failed'
  fcm_message_id TEXT,
  entity_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_events_created_at
  ON public.content_change_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_change_events_coalesce
  ON public.content_change_events (coalesce_key, created_at DESC);
```

> [!TIP]
> Selain pencatatan event dari API aplikasi (`changed_fields` & ringkasan human-readable), kolom `entity_updated_at` dapat langsung dicocokkan dengan mesin **Delta Sync** yang sudah dibuat agar Flutter bisa mengecek: *"Apakah SQLite lokal saya untuk item ini sudah punya versi terbaru atau belum?"*

---

### B. Lapisan API Next.js (1 Titik Pusat untuk Admin & Super-Admin)

1. **Endpoint Publish Perubahan: `POST /api/content-changes/notify`**
   - Memverifikasi user login + `profiles.role IN ('admin', 'super-admin')` (pola yang sama seperti `app/api/notifications/send/route.ts`).
   - Menerima payload terstruktur:
     ```json
     {
       "entityType": "brosur",
       "entityId": "manual_1732...",
       "entitySlug": "BAP-2025-11-30",
       "action": "updated",
       "title": "Brosur: Keutamaan Hari Jumat",
       "changedFields": ["konten", "judul"],
       "customNote": "Perbaikan harakat pada dalil ke-2",
       "notifyMode": "push_and_inbox"
     }
     ```
   - **Auto-summary generator** di server: mengubah `changedFields` (`['konten', 'terjemahan', 'status_hadist']`) menjadi kalimat ringkas berbahasa Indonesia agar admin tidak wajib mengetik pesan notifikasi manual setiap kali mengedit.
   - **Coalescing check:** cek apakah ada `content_change_events` dengan `coalesce_key` sama dalam 120 detik terakhir:
     - Jika ada dan belum `push_and_inbox`, gabungkan `changed_fields` dan perbarui record terakhir.
     - Jika `notifyMode === 'push_and_inbox'` dan belum mengirim push dalam jendela cooldown, panggil `sendPushNotification(...)` dari [`utils/fcm.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/utils/fcm.ts) dengan `data` deep-link presisi.

2. **Endpoint Feed untuk Mobile: `GET /api/notifications/feed?since=<ISO>&limit=50`**
   - Mengembalikan daftar event perubahan (`notify_mode IN ('push_and_inbox', 'inbox_only')`) ditambah pengumuman terbaru.
   - Digunakan oleh `NotificationService.syncRemoteAnnouncements()` / `syncRemoteUpdates()` di Flutter saat membuka app, pull-to-refresh di halaman Notifikasi, atau saat badge lonceng diperiksa.

3. **Komponen UI Bersama untuk Halaman Edit Web:**
   - Buat komponen React reusable, misalnya `ContentChangeNotifyBar` di [`app/admin/components/`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/components) atau `components/admin/`, yang dipasang di:
     - **Admin (`/admin`)**:
       - [`app/admin/data-brosur/new/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/new/page.tsx)
       - [`app/admin/data-brosur/edit/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/edit/[id]/page.tsx)
       - [`app/admin/data-brosur/AdminDataBrosurView.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/data-brosur/AdminDataBrosurView.tsx) (pindah folder / hapus brosur)
       - [`app/admin/hadist/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/admin/hadist/page.tsx) (bila memicu modal edit hadits via API `/api/hadist/items`)
     - **Super-Admin (`/dashboard`)**:
       - [`app/dashboard/data/create/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/data/create/page.tsx)
       - [`app/dashboard/data/edit/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/data/edit/[id]/page.tsx)
       - [`app/dashboard/hadist/analisis/[id]/page.tsx`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/dashboard/hadist/analisis/[id]/page.tsx)
       - API Route mutasi langsung (`PUT` [`app/api/hadist/items/route.ts`](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/app/api/hadist/items/route.ts), `/api/hadist/kelompok`, `/api/hadist/rawi`, `/api/quran/apply`) memanggil helper server-side yang sama (`recordAndNotifyContentChange(...)`).

---

### C. Lapisan Mobile Flutter (`NotificationService` + `OfflineSyncManager`)

#### 1. Struktur Payload FCM & Feed Spesifik Per-Bagian
Setiap notifikasi perubahan membawa metadata standar:

```json
{
  "event_id": "uuid-event",
  "entity_type": "hadist",
  "entity_id": "uuid-hadist",
  "slug": "",
  "action": "updated",
  "screen": "detail_hadits",
  "changed_fields": "terjemahan,status_hadist",
  "entity_updated_at": "2026-11-29T04:15:00Z",
  "title": "Pembaruan Dalil Hadits: HR. Bukhari No. 881",
  "body": "Admin memperbarui terjemahan & catatan analisis. Ketuk untuk membuka."
}
```

#### 2. Alur Eksekusi di Flutter Saat Perubahan Datang

```mermaid
flowchart TD
    A["Admin / Super-Admin Edit 1 Item di Web"] --> B["Simpan DB + Catat content_change_events"]
    B --> C{"notifyMode?"}
    C -- "push_and_inbox" --> D["FCM HTTP v1 ke topik spesifik<br/>(brosur_baru / hadits_update / semua_pengguna)"]
    C -- "inbox_only" --> E["Masuk Feed /api/notifications/feed"]
    D --> F["Flutter: onMessage / Background / Tap"]
    E --> G["Flutter: NotificationService.syncRemoteChangeEvents()"]
    F --> H["OfflineSyncManager.syncSingleEntity(entityType, entityId, slug)"]
    G --> H
    H --> I["Update HANYA 1 baris item tsb di SQLite lokal"]
    I --> J["Tampilkan / buka layar target bagian itu saja<br/>(DetailBrosurScreenV2 / DetailHadits / SurahPager)"]
```

#### 3. Perubahan Spesifik pada File Flutter
- **[`app_notification_model.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/models/app_notification_model.dart)** *(atau tambah field opsional yang backward-compatible)*:
  - Tambahkan field opsional: `entityType`, `entityId`, `action`, `changedFields`, `entityUpdatedAt`.
- **[`notification_service.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/notification_service.dart)**:
  - Gunakan kunci Hive stabil per entitas: `'change_${entityType}_${entityId.isNotEmpty ? entityId : slug}'`. Jika item yang sama diedit ulang, item notifikasi di Hive **di-overwrite** dan `isRead` diset `false` hanya jika `entityUpdatedAt` lebih baru daripada yang terakhir dibaca/disimpan.
  - Tambahkan sinkronisasi `/api/notifications/feed?since=...` ke dalam `syncRemoteAnnouncements()` (atau rename ke `syncRemoteNotifications()`), dengan menyimpan cursor `last_notif_feed_since` di `sync_state` agar setiap kali buka aplikasi hanya menarik notifikasi perubahan baru saja.
  - Perbarui `_handleNotificationRoute(...)`:
    - `detail_brosur` -> panggil `OfflineSyncManager.syncSingleBrosur(slug)` sebelum/sesudah membuka `DetailBrosurScreenV2(slug: slug)` agar teks HTML di layar langsung menampilkan hasil editan terbaru.
    - `detail_hadits` -> panggil `OfflineSyncManager.syncSingleHadist(itemId)` lalu buka layar detail kutipan/hadits terkait (`DetailHadits` / sheet detail dari data SQLite terbaru).
    - `detail_quran` -> panggil `OfflineSyncManager.syncSingleQuranSurah(surahNomor)` lalu buka surah tersebut.
    - `detail_koleksi` / `kelompok` -> refresh `master_updated_at` via `/api/sync/delta?type=master` lalu buka daftar koleksi/tema terkait.
- **[`offline_sync_manager.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/services/offline_sync_manager.dart)**:
  - Tambahkan metode **`syncSingleEntity(entityType, {entityId, slug})`** yang:
    - Mengecek `updated_at_server` di SQLite lokal; jika sudah sama/lebih baru, skip request jaringan.
    - Jika lebih lama, hanya query 1 item ke Supabase (`.eq('id', ...)` atau `.eq('slug', ...)`), simpan ke SQLite (`DatabaseHelper`), dan update `sync_state` tanpa menyentuh ribuan item lain.
- **[`notification_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/notification_screen_v2.dart)**:
  - Tambahkan filter chip atau badge kategori untuk **`Hadits`**, **`Pembaruan`** (selain `Semua`, `Brosur`, `Kajian`, `Info`, `Penting`).
  - Saat user mengetuk kartu notifikasi perubahan (`action == 'updated'`), arahkan langsung ke bagian item terkait dan tandai notifikasi terbaca sekaligus memperbarui cache lokal 1 item tersebut.
- **[`settings_screen_v2.dart`](file:///Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka/lib/screens_v2/settings_screen_v2.dart)** *(opsional yang sangat disarankan)*:
  - Toggle subscribe/unsubscribe topik per bagian (`Notifikasi Brosur`, `Notifikasi Pembaruan Hadits`, `Warta & Pengumuman`) via `_messaging.subscribeToTopic` / `unsubscribeFromTopic`.

---

## 5. Penanganan Khusus agar Tidak Mengganggu Pengalaman User

1. **Bedakan Edit Pertama vs Edit Sebelum Aplikasi Pernah Download Item:**
   - Di halaman **Notifikasi (`NotificationScreenV2`)**, user tetap melihat log pembaruan materi (mis. *"Revisi Brosur BAP-..."* atau *"Pembaruan Hadits..."*).
   - Di **Status Update Offline (`HomeScreenV2` & `UpdateBrosurScreenV2`)**, berkat `OfflineSyncManager` yang baru diimplementasikan, HP user hanya mengunduh ulang **1 item** yang berubah itu (sekitar beberapa KB, < 1 detik), bukan ratusan brosur/hadits.
2. **Jangan Ganggu User Saat Edit Massal / Migrasi Database:**
   - Semua skrip migrasi (`/api/migrate-text`, `/api/standardize-arabic`, `/api/hadist/generate-ai`, reset) wajib mengirim `notifyMode: 'silent'` agar HP jamaah tidak kebanjiran ribuan push notification.
3. **Kredensial Firebase Environment:**
   - Agar push muncul di status bar HP saat aplikasi tertutup (bukan hanya di in-app bell saat aplikasi dibuka), pastikan environment variable production memiliki `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, dan `FIREBASE_PRIVATE_KEY` yang valid serta `google-services.json` (Android) / `GoogleService-Info.plist` (iOS) aktif di build Flutter.
   - Meskipun Firebase belum/gagal terkirim ke salah satu HP, jalur `/api/notifications/feed` menjamin tab Notifikasi & badge lonceng di aplikasi tetap menampilkan perubahan spesifik tersebut secara akurat.

---

## 6. Rencana Tahapan Implementasi (Jika Disetujui)

| Tahap | Pekerjaan | Estimasi Dampak |
| :--- | :--- | :--- |
| **Fase 1** | Buat migrasi SQL `content_change_events`, helper `recordAndNotifyContentChange()`, `POST /api/content-changes/notify`, dan `GET /api/notifications/feed`. | Backend terpusat siap menerima event dari Admin & Super-Admin. |
| **Fase 2** | Pasang komponen `ContentChangeNotifyBar` + kirim diff `changedFields` pada form edit/create di `/admin/data-brosur/*`, `/dashboard/data/*`, `/dashboard/hadist/analisis/[id]`, serta mutasi `/api/hadist/items` & `/api/quran/apply`. | Semua aksi editing Admin & Super-Admin menghasilkan notifikasi perubahan terstruktur & anti-spam. |
| **Fase 3** | Tambahkan `syncSingleEntity()` di `OfflineSyncManager`, integrasi `/api/notifications/feed` + deep-link `detail_hadits`/`detail_quran`/`detail_brosur` di `NotificationService` & `NotificationScreenV2`. | Mobile menerima notifikasi hanya untuk bagian yang berubah dan me-refresh hanya item tersebut ke SQLite lokal. |
