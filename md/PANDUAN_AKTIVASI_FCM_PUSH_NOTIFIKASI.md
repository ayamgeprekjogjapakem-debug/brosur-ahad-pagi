# Panduan Lengkap Mengaktifkan FCM Push Notifikasi Live (Next.js ↔ Flutter)

Dokumen ini menjelaskan **mengapa push notifikasi FCM saat ini belum masuk ke perangkat** dan langkah-langkah konkret agar pengiriman notifikasi dari Admin / Super Admin Web langsung muncul di HP pengguna dalam mode **`live`**.

---

## 1. Diagnosa Kondisi Saat Ini

### ✅ Yang Sudah Berfungsi di Kode
1. **Aplikasi Flutter Android (`pustaka`):**
   - `android/app/google-services.json` terpasang untuk Firebase project **`pustakamta`** (`package_name: "id.mta.pustaka"`).
   - `android/app/build.gradle.kts` & `android/settings.gradle.kts` sudah mengaktifkan plugin `com.google.gms.google-services`.
   - `android/app/src/main/AndroidManifest.xml` sudah mendeklarasikan `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, serta `default_notification_channel_id = "pustaka_notifications_v3"`.
   - `android/app/src/main/res/raw/tawakkal.wav` dan `pustaka_chime.wav` sudah tersedia.
   - `lib/main.dart` memanggil `NotificationService.initialize(navigatorKey)` yang otomatis:
     - mendaftarkan `_firebaseMessagingBackgroundHandler`,
     - membuat channel Android `pustaka_notifications_v3`,
     - meminta izin notifikasi (Android 13+),
     - subscribe ke 4 topik: **`semua_pengguna`**, **`brosur_baru`**, **`hadits_update`**, dan **`kajian_info`**.
2. **Backend & Panel Admin Next.js (`brosur-ahad-pagi`):**
   - `utils/fcm.ts` sudah memakai **FCM HTTP v1 API** (`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`) dengan OAuth2 JWT + `channel_id: 'pustaka_notifications_v3'`.
   - Penerbitan pengumuman (`PengumumanManager.tsx` → `POST /api/pengumuman`) & pembuatan brosur baru (`app/admin/data-brosur/new/page.tsx`, `app/dashboard/data/create/page.tsx` → `POST /api/notifications/send`) sudah memicu topik `semua_pengguna` dan `brosur_baru`.

### ❌ Penyebab Utama Push Belum Masuk ke HP
Dari pemeriksaan `.env.local` pada backend Next.js:
- `FIREBASE_PROJECT_ID` masih bernilai placeholder **`nama-project-firebase`** *(seharusnya **`pustakamta`** sesuai `google-services.json`)*.
- `FIREBASE_CLIENT_EMAIL` masih berisi nilai placeholder.

Akibatnya, fungsi `resolveFcmEnvConfig()` di `utils/fcm.ts` menilai server belum terkonfigurasi dan otomatis mengembalikan **mode `'simulated'`** (`messageId: "sim_..."`), sehingga backend **belum pernah menghubungi server Google (`fcm.googleapis.com`)**.

---

## 2. Langkah Agar FCM Push Notifikasi Berhasil Live

### Langkah 1 — Unduh Service Account Key Asli dari Firebase Console
1. Buka **[Firebase Console](https://console.firebase.google.com/)** lalu pilih project **`pustakamta`** *(wajib project yang sama dengan `android/app/google-services.json`)*.
2. Klik ikon gir (**Project Settings**) → tab **Service Accounts**.
3. Pastikan **Firebase Admin SDK** terpilih, lalu klik tombol **Generate new private key** → unduh file `.json`.
4. Buka file JSON tersebut dan catat 3 field penting:
   - `"project_id"` → harus bernilai **`pustakamta`**
   - `"client_email"` → contoh: `firebase-adminsdk-xxxx@pustakamta.iam.gserviceaccount.com`
   - `"private_key"` → string dimulai dari `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n`

> [!WARNING]
> **Jangan pernah commit file JSON atau isi `FIREBASE_PRIVATE_KEY` ke Git.** Simpan hanya di `.env.local` lokal dan Environment Variables pada dashboard server produksi.

---

### Langkah 2 — Isi Variabel Environment Server Next.js (`.env.local` & Produksi)
Buka `.env.local` di root repo Next.js (`brosur-ahad-pagi`), lalu ganti baris `FIREBASE_*` dengan nilai asli dari file JSON Langkah 1:

```env
FIREBASE_PROJECT_ID=pustakamta
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxx@pustakamta.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nISI_PRIVATE_KEY_ASLI_DISINI\n-----END PRIVATE KEY-----\n"
```

**Catatan format penting:**
- Jika mengisi di `.env.local` dalam satu baris, bungkus nilai `FIREBASE_PRIVATE_KEY` dengan tanda kutip ganda `"..."` dan pertahankan karakter `\n`.
- Kode di `utils/fcm.ts` baris 55 otomatis mengonversi `\\n` menjadi newline asli (`privateKey.replace(/\\n/g, '\n')`).
- **Jangan lupa pasang 3 variabel yang sama di Environment Variables server produksi** (Vercel / Docker / PM2 / VPS tempat `www.ulilalbab.fun` berjalan), lalu **restart / redeploy** server Next.js.

---

### Langkah 3 — Pastikan API Cloud Messaging Aktif di Google Cloud Project `pustakamta`
Biasanya otomatis aktif, namun pastikan tidak terblokir:
1. Di Firebase Console (`pustakamta`) → **Project Settings → Cloud Messaging**.
2. Pastikan **Firebase Cloud Messaging API (V1)** berstatus **Enabled** (bukan Legacy API yang sudah dimatikan Google).

---

### Langkah 4 — Verifikasi Status Kredensial Backend
Setelah mengisi `.env.local` dan me-restart `npm run dev` (atau deploy produksi), buka endpoint:
- Lokal: `http://localhost:3000/api/notifications/status`
- Produksi: `https://www.ulilalbab.fun/api/notifications/status`

**Respons yang diharapkan (tanda FCM siap `live`):**
```json
{
  "success": true,
  "configured": true,
  "projectId": "pustakamta",
  "expectedProjectId": "pustakamta",
  "reason": null
}
```
Jika `"configured": false`, periksa field `"reason"` pada respons tersebut untuk melihat variabel mana yang masih salah format.

---

### Langkah 5 — Pastikan Tabel Log Notifikasi Tersedia di Supabase
Endpoint `/api/notifications/send`, `/api/pengumuman`, dan `/api/notifications/history` mencatat riwayat pengiriman ke tabel `public.push_notification_logs`.
- Definisi tabel sudah ada di `supabase/init.sql` (baris 406).
- Jika tabel belum pernah dijalankan di Supabase produksi, jalankan blok SQL berikut di **Supabase SQL Editor**:
```sql
CREATE TABLE IF NOT EXISTS public.push_notification_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_type TEXT DEFAULT 'topic',
  target TEXT NOT NULL,
  screen TEXT DEFAULT 'beranda',
  item_id TEXT,
  slug TEXT,
  image_url TEXT,
  sender_id UUID,
  sender_email TEXT,
  sender_name TEXT,
  status TEXT DEFAULT 'sent',
  message_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_created
  ON public.push_notification_logs(created_at DESC);
```

---

### Langkah 6 — Peta Pemicu & Topik yang Harus Konsisten

| Pemicu di Web Admin / Super Admin | Topik Tujuan FCM | Diterima Flutter Saat Ini? | Aksi Saat Banner Diklik di HP |
|---|---|---|---|
| Terbitkan Pengumuman (`PengumumanManager` → `/api/pengumuman`) | `semua_pengguna` | ✅ Sudah subscribe | Membuka detail pengumuman (`screen: 'pengumuman'` + `slug`) |
| Tambah Brosur Baru (`/admin/data-brosur/new` & `/dashboard/data/create`) | `brosur_baru` | ✅ Sudah subscribe | Membuka detail brosur (`screen: 'detail_brosur'` + `slug`) |
| Kirim Manual via `/admin/pengumuman` / `/api/notifications/send` | `semua_pengguna` / `brosur_baru` / `hadits_update` / `kajian_info` | ✅ Semua 4 topik sudah subscribe | Routing sesuai field `screen` & `slug` |

---

## 3. Cara Pengujian End-to-End di Perangkat Nyata

1. **Install APK/build terbaru pada HP Android** (emulator Play Services atau HP fisik).
   - Cek log debug saat startup: pastikan muncul `🔥 FCM Device Token: ...` dan `✅ FCM Subscribed: brosur_baru` / `semua_pengguna`.
   - Saat popup izin notifikasi Android 13+ muncul, pilih **Allow / Izinkan**.
   - **Catatan penting:** Tunggu 3–5 detik setelah app dibuka pertama kali agar proses `subscribeToTopic` selesai ke server Google sebelum mengirim test pertama.
2. **Kirim Test Pengumuman / Push dari Web Admin:**
   - Login sebagai Admin / Super Admin → buka `/admin/pengumuman` atau buat brosur baru uji coba.
   - Cek tab **Network** / respons API `/api/notifications/send` atau `/api/pengumuman`: pastikan bernilai **`"mode": "live"`** dan `"messageId": "projects/pustakamta/messages/..."` *(bukan `"sim_..."`)*.
3. **Verifikasi 3 Kondisi Aplikasi di HP Android:**
   - **Foreground** (app sedang terbuka): muncul banner heads-up + bunyi `tawakkal` + masuk ke halaman Notifikasi app.
   - **Background** (app diminimize): banner sistem Android muncul; saat diklik langsung membuka layar tujuan (`DetailBrosurScreenV2` / `DetailPengumumanScreenV2`).
   - **Terminated** (app ditutup paksa dari recent apps): banner sistem tetap muncul dari FCM; saat diklik app terbuka dan mengarah ke konten sesuai `slug`.

---

## 4. Troubleshooting Error Umum Saat Uji Live

| Gejala / Error | Penyebab | Solusi |
|---|---|---|
| Response JSON masih `"mode": "simulated"` | Server belum membaca env baru atau `FIREBASE_PROJECT_ID` bukan `pustakamta` | Cek `/api/notifications/status`, pastikan `.env.local` / env hosting benar, lalu restart server. |
| `Gagal autentikasi Google OAuth2` | `FIREBASE_PRIVATE_KEY` terpotong atau `\n` rusak | Pastikan private key lengkap dari `-----BEGIN PRIVATE KEY-----` sampai `-----END PRIVATE KEY-----` dan dibungkus tanda kutip ganda. |
| `FCM API Error (403)` / `401` | Service account bukan milik project `pustakamta` atau role FCM belum ada | Gunakan Service Account JSON dari project **`pustakamta`**, dan pastikan role *Firebase Admin* / *Firebase Cloud Messaging API Admin* aktif di IAM Google Cloud. |
| API sukses `"mode": "live"` tapi HP tidak bunyi | Izin notifikasi di HP ditolak, mode Do Not Disturb, atau testing di emulator tanpa Google Play Services | Aktifkan izin notifikasi APK Pustaka MTA di Pengaturan Android; uji di HP fisik atau emulator berlabel *Google Play*. |
| Target **iPhone / iPad (iOS)** tidak menerima push | File `ios/Runner/GoogleService-Info.plist` belum ada & APNs Key belum dipasang | Unduh `GoogleService-Info.plist` dari project `pustakamta`, letakkan di `ios/Runner/`, lalu unggah `.p8` APNs Key di Firebase Console → Cloud Messaging → Apple app config. |

---

## Checklist Singkat Eksekusi
- [ ] Unduh Service Account JSON dari Firebase Console (`pustakamta`).
- [ ] Isi `FIREBASE_PROJECT_ID=pustakamta`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` di `.env.local` dan hosting produksi.
- [ ] Restart/deploy Next.js dan verifikasi `GET /api/notifications/status` menghasilkan `"configured": true`.
- [ ] Uji kirim dari Admin dan pastikan respons API `"mode": "live"` serta notifikasi muncul di HP Android.
